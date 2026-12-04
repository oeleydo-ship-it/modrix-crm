import React, { useState } from 'react';
import { Head, useForm, usePage } from '@inertiajs/react';
import { CheckCircle2, Send, ShieldCheck, Sparkles } from 'lucide-react';
import type { LeadFormDesignTemplate, PublicLeadForm } from '@/types/forms';

interface PublicSubmitProps {
    form: PublicLeadForm;
    orgName: string;
}

export default function PublicSubmit({ form, orgName }: PublicSubmitProps) {
    const { flash } = usePage<{ flash?: { success?: string | null } }>().props;
    const [submitted, setSubmitted] = useState(false);

    const initialValues: Record<string, string> = {};
    for (const field of form.fields ?? []) {
        initialValues[field.key] = '';
    }

    const { data, setData, post, processing, errors, reset } =
        useForm<Record<string, string>>(initialValues);

    const themeColor = form.settings?.theme_color || '#102D84';
    const designTemplate: LeadFormDesignTemplate =
        form.settings?.design_template || 'classic';
    const heroBadge = form.settings?.hero_badge || '';
    const submitLabel = form.settings?.submit_button_text || 'Submit Request';
    const showPoweredBy = form.settings?.show_powered_by !== false;

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        post(`/f/${form.slug}`, {
            preserveScroll: true,
            onSuccess: () => {
                setSubmitted(true);
                reset();
                if (form.settings?.redirect_url && typeof window !== 'undefined') {
                    window.location.href = form.settings.redirect_url;
                }
            },
        });
    };

    const showThankYou = submitted || Boolean(flash?.success);
    const isDark =
        designTemplate === 'dark_modern' || designTemplate === 'dark_meeting';

    const inputCls =
        designTemplate === 'dark_meeting'
            ? 'w-full border-0 border-b border-slate-500 bg-transparent px-1 py-2 text-sm text-white placeholder-slate-400 focus:border-white focus:outline-none'
            : designTemplate === 'split_photo_left'
              ? 'w-full rounded-full border border-transparent bg-[#E8EEF7] px-4 py-2.5 text-sm text-slate-900 placeholder-slate-500 focus:border-[#1E2B58] focus:bg-white focus:outline-none'
              : isDark
                ? 'w-full rounded-lg border border-slate-700 bg-slate-800/90 px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-400 focus:border-indigo-400 focus:outline-none focus:ring-1 focus:ring-indigo-400'
                : 'w-full rounded-lg border border-[#CCCCCC] bg-white px-3.5 py-2.5 text-sm text-[#303030] placeholder-[#8C9196] focus:border-[#008060] focus:outline-none focus:ring-1 focus:ring-[#008060]';

    const renderThankYou = () => (
        <div className="py-6 text-center">
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-[#A7F3C9] bg-[#CDFEE1] text-[#0C5132]">
                <CheckCircle2 className="h-7 w-7" />
            </div>
            <h1
                className={`text-xl font-semibold ${
                    isDark ? 'text-white' : 'text-[#303030]'
                }`}
            >
                Thank You!
            </h1>
            <p className={`mt-2 text-sm ${isDark ? 'text-slate-300' : 'text-[#616161]'}`}>
                {flash?.success ||
                    form.settings?.success_message ||
                    'Your submission has been received. Our team will follow up shortly.'}
            </p>
            <button
                type="button"
                onClick={() => setSubmitted(false)}
                className={`mt-6 inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-xs font-medium transition ${
                    isDark
                        ? 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
                        : 'border-[#CCCCCC] bg-white text-[#303030] hover:bg-[#F7F7F7]'
                }`}
            >
                Submit another response
            </button>
        </div>
    );

    const renderFormBody = (hideHeading = false) => (
        <>
            {!hideHeading && (
                <div className="mb-6">
                    {heroBadge && (
                        <span
                            className="mb-2.5 inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-white"
                            style={{ backgroundColor: themeColor }}
                        >
                            {heroBadge}
                        </span>
                    )}
                    <h1
                        className={`text-xl font-semibold tracking-tight sm:text-2xl ${
                            isDark ? 'text-white' : 'text-[#303030]'
                        }`}
                    >
                        {form.headline}
                    </h1>
                    {form.description && (
                        <p
                            className={`mt-1.5 text-sm leading-relaxed ${
                                isDark ? 'text-slate-400' : 'text-[#616161]'
                            }`}
                        >
                            {form.description}
                        </p>
                    )}
                </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
                {(form.fields ?? []).map((field) => {
                    const fieldId = `public-field-${field.key}`;
                    const value = data[field.key] ?? '';
                    const error = errors[field.key];

                    return (
                        <div key={field.key}>
                            <label
                                htmlFor={fieldId}
                                className={`mb-1.5 block text-[13px] font-medium ${
                                    isDark ? 'text-slate-200' : 'text-[#303030]'
                                }`}
                            >
                                {field.label}
                                {field.required && (
                                    <span className="ml-1 text-rose-500">*</span>
                                )}
                            </label>

                            {field.type === 'textarea' ? (
                                <textarea
                                    id={fieldId}
                                    rows={3}
                                    required={field.required}
                                    value={value}
                                    onChange={(e) => setData(field.key, e.target.value)}
                                    placeholder={field.placeholder || ''}
                                    className={inputCls}
                                />
                            ) : field.type === 'select' ? (
                                <select
                                    id={fieldId}
                                    required={field.required}
                                    value={value}
                                    onChange={(e) => setData(field.key, e.target.value)}
                                    className={inputCls}
                                >
                                    <option value="">
                                        {field.placeholder || 'Select an option...'}
                                    </option>
                                    {(field.options ?? []).map((opt) => (
                                        <option key={opt} value={opt}>
                                            {opt}
                                        </option>
                                    ))}
                                </select>
                            ) : (
                                <input
                                    id={fieldId}
                                    type={
                                        field.type === 'email'
                                            ? 'email'
                                            : field.type === 'number'
                                              ? 'number'
                                              : field.type === 'phone'
                                                ? 'tel'
                                                : 'text'
                                    }
                                    step={field.type === 'number' ? 'any' : undefined}
                                    required={field.required}
                                    value={value}
                                    onChange={(e) => setData(field.key, e.target.value)}
                                    placeholder={field.placeholder || ''}
                                    className={inputCls}
                                />
                            )}

                            {error && (
                                <p className="mt-1 text-xs text-rose-500">{error}</p>
                            )}
                        </div>
                    );
                })}

                <button
                    type="submit"
                    disabled={processing}
                    style={{ backgroundColor: themeColor }}
                    className="mt-2 flex w-full items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold text-white transition hover:opacity-90 disabled:opacity-50"
                >
                    <Send className="h-4 w-4" />
                    {processing ? 'Submitting...' : submitLabel}
                </button>
            </form>
        </>
    );

    const wrapperCls =
        designTemplate === 'dark_modern'
            ? 'bg-[#0B1120] text-slate-100'
            : designTemplate === 'minimal_clean'
              ? 'bg-white text-[#303030]'
              : 'bg-[#F1F1F1] text-[#303030]';

    const wrapperStyle =
        designTemplate === 'gradient_glass'
            ? {
                  background: `linear-gradient(135deg, ${themeColor} 0%, #0F172A 100%)`,
              }
            : undefined;

    return (
        <div
            className={`flex min-h-screen flex-col items-center justify-center px-4 py-12 ${wrapperCls}`}
            style={wrapperStyle}
        >
            <Head title={`${form.headline} — ${orgName}`} />

            {designTemplate === 'split_photo_left' ? (
                <div className="w-full max-w-4xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl md:grid md:grid-cols-12">
                    <div className="relative hidden min-h-[420px] overflow-hidden bg-gradient-to-b from-[#3B261D] via-[#5A3A29] to-[#231710] md:col-span-5 md:flex md:flex-col md:justify-end md:p-8 text-white">
                        <div className="relative z-10">
                            <span className="inline-flex items-center rounded-full bg-white/20 px-3 py-1 text-xs font-semibold backdrop-blur-xs">
                                {heroBadge || orgName}
                            </span>
                            <h2 className="mt-3 text-xl font-bold leading-snug">
                                Speak Directly With Our Specialists
                            </h2>
                            <p className="mt-1.5 text-xs text-white/80">
                                Tailored guidance, product walkthroughs, and implementation planning.
                            </p>
                        </div>
                    </div>
                    <div className="p-6 sm:p-10 md:col-span-7">
                        {showThankYou ? renderThankYou() : renderFormBody(false)}
                    </div>
                </div>
            ) : designTemplate === 'split_photo_right' ? (
                <div className="w-full max-w-4xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl md:grid md:grid-cols-12">
                    <div className="p-6 sm:p-10 md:col-span-7">
                        {showThankYou ? renderThankYou() : renderFormBody(false)}
                    </div>
                    <div
                        className="hidden min-h-[420px] flex-col justify-between p-8 text-white md:col-span-5 md:flex"
                        style={{
                            background: `linear-gradient(145deg, ${themeColor}, #0F172A)`,
                        }}
                    >
                        <div className="flex items-center gap-2">
                            <Sparkles className="h-5 w-5" />
                            <span className="text-sm font-semibold">{orgName}</span>
                        </div>
                        <div>
                            <span className="rounded-full bg-white/20 px-3 py-1 text-xs font-semibold">
                                {heroBadge || 'Exclusive Resource'}
                            </span>
                            <h2 className="mt-3 text-2xl font-bold leading-tight">
                                Unlock Executive Insights &amp; Playbooks
                            </h2>
                        </div>
                    </div>
                </div>
            ) : designTemplate === 'dark_meeting' ? (
                <div className="w-full max-w-2xl overflow-hidden rounded-2xl border border-slate-700 bg-[#222523] text-white shadow-2xl">
                    <div className="p-8 sm:p-10">
                        {showThankYou ? renderThankYou() : renderFormBody(false)}
                    </div>
                    <div className="h-14 w-full bg-gradient-to-r from-[#9EB2A6] via-[#B4C6BC] to-[#8FA497]" />
                </div>
            ) : designTemplate === 'split_hero' ? (
                <div className="w-full max-w-4xl overflow-hidden rounded-2xl border border-[#E3E3E3] bg-white shadow-xl md:grid md:grid-cols-12">
                    <div
                        className="flex flex-col justify-between p-8 text-white md:col-span-5"
                        style={{ backgroundColor: themeColor }}
                    >
                        <div>
                            <div className="flex items-center gap-2.5">
                                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/20 text-white">
                                    <Sparkles className="h-4 w-4" />
                                </div>
                                <span className="text-sm font-semibold tracking-tight">
                                    {orgName}
                                </span>
                            </div>

                            {heroBadge && (
                                <span className="mt-6 inline-flex items-center rounded-full bg-white/20 px-3 py-1 text-xs font-semibold">
                                    {heroBadge}
                                </span>
                            )}

                            <h1 className="mt-4 text-2xl font-bold leading-tight tracking-tight sm:text-3xl">
                                {form.headline}
                            </h1>
                            {form.description && (
                                <p className="mt-3 text-sm leading-relaxed text-white/85">
                                    {form.description}
                                </p>
                            )}
                        </div>

                        <div className="mt-8 space-y-2 border-t border-white/20 pt-5 text-xs text-white/80">
                            <div className="flex items-center gap-2">
                                <ShieldCheck className="h-4 w-4 shrink-0" />
                                <span>Fast response from our team</span>
                            </div>
                            {showPoweredBy && (
                                <div className="text-[11px] text-white/65">
                                    Powered by ModrixCRM
                                </div>
                            )}
                        </div>
                    </div>

                    <div className="p-6 sm:p-8 md:col-span-7">
                        {showThankYou ? renderThankYou() : renderFormBody(true)}
                    </div>
                </div>
            ) : (
                <div className="w-full max-w-lg">
                    {/* Brand Header */}
                    <div className="mb-6 flex items-center justify-center gap-2.5">
                        <div
                            className="flex h-9 w-9 items-center justify-center rounded-xl text-white shadow-xs"
                            style={{ backgroundColor: themeColor }}
                        >
                            <Sparkles className="h-4 w-4" />
                        </div>
                        <div className="text-left">
                            <div
                                className={`text-sm font-semibold tracking-tight ${
                                    designTemplate === 'dark_modern' ||
                                    designTemplate === 'gradient_glass'
                                        ? 'text-white'
                                        : 'text-[#303030]'
                                }`}
                            >
                                {orgName}
                            </div>
                            {showPoweredBy && (
                                <div
                                    className={`text-[11px] ${
                                        designTemplate === 'dark_modern' ||
                                        designTemplate === 'gradient_glass'
                                            ? 'text-slate-300'
                                            : 'text-[#616161]'
                                    }`}
                                >
                                    Powered by ModrixCRM
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Card */}
                    <div
                        className={`overflow-hidden rounded-xl border ${
                            designTemplate === 'dark_modern'
                                ? 'border-slate-800 bg-slate-900/95 shadow-2xl'
                                : designTemplate === 'minimal_clean'
                                  ? 'border-slate-200 bg-white shadow-none'
                                  : designTemplate === 'gradient_glass'
                                    ? 'border-white/20 bg-white/95 shadow-2xl backdrop-blur'
                                    : 'border-[#E3E3E3] bg-white shadow-[0_1px_0_rgba(0,0,0,0.04)]'
                        }`}
                    >
                        {designTemplate === 'minimal_clean' && (
                            <div
                                className="h-1.5 w-full"
                                style={{ backgroundColor: themeColor }}
                            />
                        )}
                        <div className="p-6 sm:p-8">
                            {showThankYou ? renderThankYou() : renderFormBody(false)}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
