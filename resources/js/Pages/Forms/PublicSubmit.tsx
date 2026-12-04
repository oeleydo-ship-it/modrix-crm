import React, { useState } from 'react';
import { Head, useForm, usePage } from '@inertiajs/react';
import { CheckCircle2, Send, Sparkles } from 'lucide-react';
import type { PublicLeadForm } from '@/types/forms';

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

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        post(`/f/${form.slug}`, {
            preserveScroll: true,
            onSuccess: () => {
                setSubmitted(true);
                reset();
            },
        });
    };

    const showThankYou = submitted || Boolean(flash?.success);

    return (
        <div className="flex min-h-screen flex-col items-center justify-center bg-[#F1F1F1] px-4 py-12 text-[#303030]">
            <Head title={`${form.headline} — ${orgName}`} />

            <div className="w-full max-w-lg">
                {/* Brand Header */}
                <div className="mb-6 flex items-center justify-center gap-2.5">
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#008060] text-white shadow-xs">
                        <Sparkles className="h-4 w-4" />
                    </div>
                    <div className="text-left">
                        <div className="text-sm font-semibold tracking-tight text-[#303030]">
                            {orgName}
                        </div>
                        <div className="text-[11px] text-[#616161]">
                            Powered by ModrixCRM
                        </div>
                    </div>
                </div>

                {/* Card */}
                <div className="rounded-xl border border-[#E3E3E3] bg-white p-6 shadow-[0_1px_0_rgba(0,0,0,0.04)] sm:p-8">
                    {showThankYou ? (
                        <div className="py-6 text-center">
                            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-[#A7F3C9] bg-[#CDFEE1] text-[#0C5132]">
                                <CheckCircle2 className="h-7 w-7" />
                            </div>
                            <h1 className="text-xl font-semibold text-[#303030]">
                                Thank You!
                            </h1>
                            <p className="mt-2 text-sm text-[#616161]">
                                {flash?.success ||
                                    'Your submission has been received. Our team will follow up shortly.'}
                            </p>
                            <button
                                type="button"
                                onClick={() => setSubmitted(false)}
                                className="mt-6 inline-flex items-center gap-2 rounded-lg border border-[#CCCCCC] bg-white px-4 py-2 text-xs font-medium text-[#303030] transition hover:bg-[#F7F7F7]"
                            >
                                Submit another response
                            </button>
                        </div>
                    ) : (
                        <>
                            <div className="mb-6">
                                <h1 className="text-xl font-semibold tracking-tight text-[#303030] sm:text-2xl">
                                    {form.headline}
                                </h1>
                                {form.description && (
                                    <p className="mt-1.5 text-sm leading-relaxed text-[#616161]">
                                        {form.description}
                                    </p>
                                )}
                            </div>

                            <form onSubmit={handleSubmit} className="space-y-4">
                                {(form.fields ?? []).map((field) => {
                                    const fieldId = `public-field-${field.key}`;
                                    const value = data[field.key] ?? '';
                                    const error = errors[field.key];

                                    return (
                                        <div key={field.key}>
                                            <label
                                                htmlFor={fieldId}
                                                className="mb-1.5 block text-[13px] font-medium text-[#303030]"
                                            >
                                                {field.label}
                                                {field.required && (
                                                    <span className="ml-1 text-[#8E1F0B]">
                                                        *
                                                    </span>
                                                )}
                                            </label>

                                            {field.type === 'textarea' ? (
                                                <textarea
                                                    id={fieldId}
                                                    rows={3}
                                                    required={field.required}
                                                    value={value}
                                                    onChange={(e) =>
                                                        setData(
                                                            field.key,
                                                            e.target.value,
                                                        )
                                                    }
                                                    placeholder={
                                                        field.placeholder || ''
                                                    }
                                                    className="w-full rounded-lg border border-[#CCCCCC] bg-white px-3.5 py-2.5 text-sm text-[#303030] placeholder-[#8C9196] focus:border-[#008060] focus:outline-none focus:ring-1 focus:ring-[#008060]"
                                                />
                                            ) : field.type === 'select' ? (
                                                <select
                                                    id={fieldId}
                                                    required={field.required}
                                                    value={value}
                                                    onChange={(e) =>
                                                        setData(
                                                            field.key,
                                                            e.target.value,
                                                        )
                                                    }
                                                    className="w-full rounded-lg border border-[#CCCCCC] bg-white px-3.5 py-2.5 text-sm text-[#303030] focus:border-[#008060] focus:outline-none focus:ring-1 focus:ring-[#008060]"
                                                >
                                                    <option value="">
                                                        {field.placeholder ||
                                                            'Select an option...'}
                                                    </option>
                                                    {(field.options ?? []).map(
                                                        (opt) => (
                                                            <option
                                                                key={opt}
                                                                value={opt}
                                                            >
                                                                {opt}
                                                            </option>
                                                        ),
                                                    )}
                                                </select>
                                            ) : (
                                                <input
                                                    id={fieldId}
                                                    type={
                                                        field.type === 'email'
                                                            ? 'email'
                                                            : field.type ===
                                                                'number'
                                                              ? 'number'
                                                              : field.type ===
                                                                  'phone'
                                                                ? 'tel'
                                                                : 'text'
                                                    }
                                                    step={
                                                        field.type === 'number'
                                                            ? 'any'
                                                            : undefined
                                                    }
                                                    required={field.required}
                                                    value={value}
                                                    onChange={(e) =>
                                                        setData(
                                                            field.key,
                                                            e.target.value,
                                                        )
                                                    }
                                                    placeholder={
                                                        field.placeholder || ''
                                                    }
                                                    className="w-full rounded-lg border border-[#CCCCCC] bg-white px-3.5 py-2.5 text-sm text-[#303030] placeholder-[#8C9196] focus:border-[#008060] focus:outline-none focus:ring-1 focus:ring-[#008060]"
                                                />
                                            )}

                                            {error && (
                                                <p className="mt-1 text-xs text-[#8E1F0B]">
                                                    {error}
                                                </p>
                                            )}
                                        </div>
                                    );
                                })}

                                <button
                                    type="submit"
                                    disabled={processing}
                                    className="mt-2 flex w-full items-center justify-center gap-2 rounded-lg bg-[#303030] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#1A1A1A] disabled:opacity-50"
                                >
                                    <Send className="h-4 w-4" />
                                    {processing
                                        ? 'Submitting...'
                                        : 'Submit Inquiry'}
                                </button>
                            </form>
                        </>
                    )}
                </div>
            </div>
        </div>
    );
}
