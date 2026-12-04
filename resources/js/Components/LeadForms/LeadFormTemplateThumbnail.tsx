import React, { useState } from 'react';
import { Lock } from 'lucide-react';
import {
    LEAD_FORM_STARTER_TEMPLATES,
    STARTER_TEMPLATE_CATEGORIES,
    type LeadFormStarterTemplate,
    type StarterTemplateCategory,
} from '@/Components/LeadForms/designTemplates';
import type {
    LeadForm,
    LeadFormDesignTemplate,
    LeadFormField,
    LeadFormStarterTemplateKey,
} from '@/types/forms';

/**
 * High-fidelity miniature visual thumbnail of each Lead Form template & design layout,
 * modeled directly after the reference gallery screenshot.
 */
export function LeadFormTemplateThumbnail({
    templateKey,
    designTemplate,
    themeColor = '#F06A3E',
    headline,
    submitLabel,
    compact = false,
}: {
    templateKey?: LeadFormStarterTemplateKey | string;
    designTemplate?: LeadFormDesignTemplate;
    themeColor?: string;
    headline?: string;
    submitLabel?: string;
    compact?: boolean;
}) {
    const resolvedKey =
        templateKey ||
        (designTemplate === 'split_photo_left'
            ? 'talk_to_expert'
            : designTemplate === 'dark_meeting'
              ? 'book_meeting'
              : designTemplate === 'split_photo_right'
                ? 'gated_content'
                : designTemplate === 'dark_modern'
                  ? 'dark_modern'
                  : designTemplate === 'split_hero'
                    ? 'split_hero'
                    : designTemplate === 'gradient_glass'
                      ? 'gradient_glass'
                      : 'blank');

    // 6. Talk to an expert — Left portrait photo + Right form with soft pill inputs & navy Next button
    if (resolvedKey === 'talk_to_expert') {
        const accent = themeColor || '#1E2B58';
        return (
            <div
                className={`grid w-full grid-cols-12 overflow-hidden rounded-xl border border-slate-200/90 bg-white text-left shadow-2xs select-none ${
                    compact ? 'h-32' : 'h-56'
                }`}
            >
                {/* Left Portrait Visual */}
                <div className="relative col-span-4 overflow-hidden bg-gradient-to-b from-[#3B261D] via-[#5A3A29] to-[#231710]">
                    {/* Stylized window/office backdrop */}
                    <div className="absolute inset-0 opacity-30 bg-[radial-gradient(circle_at_25%_20%,#FDE68A,transparent_55%)]" />
                    {/* Professional consultant silhouette & laptop */}
                    <svg
                        viewBox="0 0 120 200"
                        className="h-full w-full object-cover"
                        preserveAspectRatio="xMidYMid slice"
                    >
                        <defs>
                            <linearGradient id="bgWall" x1="0" y1="0" x2="1" y2="1">
                                <stop offset="0%" stopColor="#6D4C3D" />
                                <stop offset="100%" stopColor="#2A1B15" />
                            </linearGradient>
                            <linearGradient id="deskTone" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="0%" stopColor="#D6B598" />
                                <stop offset="100%" stopColor="#A98467" />
                            </linearGradient>
                        </defs>
                        <rect width="120" height="200" fill="url(#bgWall)" />
                        {/* Afro hair & warm portrait */}
                        <circle cx="62" cy="54" r="26" fill="#181210" />
                        <circle cx="46" cy="48" r="14" fill="#181210" />
                        <circle cx="78" cy="48" r="14" fill="#181210" />
                        <circle cx="62" cy="36" r="15" fill="#181210" />
                        {/* Face & neck */}
                        <ellipse cx="62" cy="59" rx="13" ry="16" fill="#8D5538" />
                        <rect x="57" y="72" width="10" height="12" fill="#8D5538" />
                        {/* Dark blazer */}
                        <path
                            d="M26 155 C28 100 44 84 62 84 C80 84 96 100 98 155 Z"
                            fill="#161920"
                        />
                        {/* Phone at ear */}
                        <rect
                            x="72"
                            y="55"
                            width="6"
                            height="14"
                            rx="2"
                            transform="rotate(-15 72 55)"
                            fill="#0F172A"
                        />
                        {/* Laptop in foreground */}
                        <rect x="30" y="122" width="66" height="44" rx="4" fill="url(#deskTone)" />
                        <rect x="18" y="164" width="90" height="36" fill="#1E293B" />
                    </svg>
                </div>

                {/* Right Form Panel */}
                <div className="col-span-8 flex flex-col justify-between p-3.5">
                    <div>
                        <div className="text-[10.5px] font-extrabold leading-snug text-slate-900">
                            {headline || 'Get Started with [Your Product/Service] Today!'}
                        </div>
                        <p className="mt-1 line-clamp-2 text-[7px] leading-tight text-slate-500">
                            Let us know how we can help you achieve your goals. Fill out the form
                            below and one of our experts will get in touch with you soon!
                        </p>

                        <div className="mt-2.5 grid grid-cols-2 gap-1.5">
                            <div>
                                <div className="mb-0.5 text-[6.5px] font-semibold text-slate-700">
                                    First Name
                                </div>
                                <div className="h-4 w-full rounded-full bg-[#E8EEF7]" />
                            </div>
                            <div>
                                <div className="mb-0.5 text-[6.5px] font-semibold text-slate-700">
                                    Last Name
                                </div>
                                <div className="h-4 w-full rounded-full bg-[#E8EEF7]" />
                            </div>
                            <div>
                                <div className="mb-0.5 text-[6.5px] font-semibold text-slate-700">
                                    Email<span className="text-rose-500">*</span>
                                </div>
                                <div className="h-4 w-full rounded-full bg-[#E8EEF7]" />
                            </div>
                            <div>
                                <div className="mb-0.5 text-[6.5px] font-semibold text-slate-700">
                                    Phone Number
                                </div>
                                <div className="flex h-4 w-full items-center rounded-full bg-[#E8EEF7] px-1.5 text-[6px] text-slate-500">
                                    ▾
                                </div>
                            </div>
                        </div>

                        {/* Progress Bar */}
                        <div className="mt-2.5">
                            <div className="text-[6px] font-semibold text-slate-500">1/2</div>
                            <div className="mt-0.5 h-1 w-full overflow-hidden rounded-full bg-slate-200">
                                <div
                                    className="h-full w-1/2 rounded-full"
                                    style={{ backgroundColor: accent }}
                                />
                            </div>
                        </div>
                    </div>

                    <div className="flex justify-end pt-1.5">
                        <span
                            className="inline-flex items-center rounded-full px-3 py-1 text-[7px] font-bold text-white shadow-2xs"
                            style={{ backgroundColor: accent }}
                        >
                            {submitLabel || 'Next'}
                        </span>
                    </div>
                </div>
            </div>
        );
    }

    // 7. Book a Meeting — Dark charcoal top card + sage desk lamp footer banner
    if (resolvedKey === 'book_meeting') {
        return (
            <div
                className={`flex w-full flex-col overflow-hidden rounded-xl border border-slate-300 bg-[#222523] text-left shadow-2xs select-none ${
                    compact ? 'h-32' : 'h-56'
                }`}
            >
                <div className="flex flex-1 flex-col justify-between px-4 pt-3.5 pb-2.5 text-white">
                    <div>
                        <div className="text-center text-[10px] font-bold tracking-tight text-white">
                            {headline || 'Book a Meeting with [company name]'}
                        </div>
                        <p className="mt-0.5 text-center text-[6.5px] text-slate-300">
                            Let&apos;s connect! Enter your details to schedule a meeting that works
                            best for you.
                        </p>

                        <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2">
                            <div>
                                <div className="text-[6.5px] text-slate-300">First Name</div>
                                <div className="mt-1.5 border-b border-slate-500" />
                            </div>
                            <div>
                                <div className="text-[6.5px] text-slate-300">Last Name</div>
                                <div className="mt-1.5 border-b border-slate-500" />
                            </div>
                            <div>
                                <div className="text-[6.5px] text-slate-300">
                                    Email<span className="text-rose-400">*</span>
                                </div>
                                <div className="mt-1.5 border-b border-slate-500" />
                            </div>
                            <div>
                                <div className="text-[6.5px] text-slate-300">Phone Number</div>
                                <div className="mt-1 flex items-center border-b border-slate-500 pb-0.5 text-[6px] text-slate-400">
                                    +1 ▾
                                </div>
                            </div>
                        </div>

                        <div className="mt-2.5">
                            <div className="text-[6px] text-slate-400">1/2</div>
                            <div className="mt-0.5 h-0.5 w-full bg-slate-600">
                                <div className="h-full w-1/2 bg-white" />
                            </div>
                        </div>
                    </div>

                    <div className="flex justify-end pt-1">
                        <span className="inline-flex items-center rounded bg-white px-2.5 py-0.5 text-[7px] font-bold text-slate-900">
                            {submitLabel || 'Next'}
                        </span>
                    </div>
                </div>

                {/* Sage studio lamp bottom strip */}
                <div className="relative h-11 shrink-0 overflow-hidden bg-gradient-to-r from-[#9EB2A6] via-[#B4C6BC] to-[#8FA497]">
                    <svg
                        viewBox="0 0 240 50"
                        className="h-full w-full"
                        preserveAspectRatio="xMidYMid slice"
                    >
                        {/* Minimalist black studio lamp on right */}
                        <path d="M192 50 L202 18 L212 50 Z" fill="#181A18" />
                        <path
                            d="M175 22 C178 10 198 10 202 22 Z"
                            fill="#1F2421"
                        />
                        <circle cx="188" cy="23" r="3" fill="#FDE68A" />
                    </svg>
                </div>
            </div>
        );
    }

    // 8. Gated Content — Left blue-accent form + Right workspace laptop photograph
    if (resolvedKey === 'gated_content') {
        const accent = themeColor || '#0B4F8A';
        return (
            <div
                className={`grid w-full grid-cols-12 overflow-hidden rounded-xl border border-slate-200 bg-white text-left shadow-2xs select-none ${
                    compact ? 'h-32' : 'h-56'
                }`}
            >
                {/* Left Form */}
                <div className="col-span-6 flex flex-col justify-between p-3">
                    <div>
                        <div
                            className="text-[10px] font-extrabold leading-tight"
                            style={{ color: accent }}
                        >
                            {headline || 'Access Our Exclusive Content'}
                        </div>
                        <p className="mt-0.5 line-clamp-2 text-[6.5px] leading-tight text-slate-500">
                            Fill out the form below to unlock our exclusive content and industry
                            resources!
                        </p>

                        <div className="mt-2 space-y-1.5">
                            <div>
                                <div
                                    className="mb-0.5 text-[6px] font-semibold"
                                    style={{ color: accent }}
                                >
                                    First Name
                                </div>
                                <div className="h-3.5 w-full rounded border border-slate-300 bg-white" />
                            </div>
                            <div>
                                <div
                                    className="mb-0.5 text-[6px] font-semibold"
                                    style={{ color: accent }}
                                >
                                    Last Name
                                </div>
                                <div className="h-3.5 w-full rounded border border-slate-300 bg-white" />
                            </div>
                            <div>
                                <div
                                    className="mb-0.5 text-[6px] font-semibold"
                                    style={{ color: accent }}
                                >
                                    Email<span className="text-rose-500">*</span>
                                </div>
                                <div className="h-3.5 w-full rounded border border-slate-300 bg-white" />
                            </div>
                        </div>

                        <div className="mt-2">
                            <div className="text-[6px] font-semibold text-slate-500">1/2</div>
                            <div className="mt-0.5 h-1 w-full overflow-hidden rounded-full bg-slate-200">
                                <div
                                    className="h-full w-1/2"
                                    style={{ backgroundColor: accent }}
                                />
                            </div>
                        </div>
                    </div>

                    <div className="flex justify-end pt-1">
                        <span
                            className="inline-flex items-center rounded px-2.5 py-0.5 text-[7px] font-bold text-white"
                            style={{ backgroundColor: accent }}
                        >
                            {submitLabel || 'Next'}
                        </span>
                    </div>
                </div>

                {/* Right Overhead Desk & Laptop Visual */}
                <div className="relative col-span-6 overflow-hidden bg-[#E5DDD3]">
                    <svg
                        viewBox="0 0 140 200"
                        className="h-full w-full object-cover"
                        preserveAspectRatio="xMidYMid slice"
                    >
                        <rect width="140" height="200" fill="#ECE6DF" />
                        {/* Warm oak desk angled */}
                        <polygon points="0,70 140,115 140,200 0,200" fill="#D59B5A" />
                        {/* Laptop on desk */}
                        <g transform="translate(22, 110) rotate(-18)">
                            <rect
                                x="0"
                                y="0"
                                width="56"
                                height="38"
                                rx="3"
                                fill="#E2E8F0"
                                stroke="#94A3B8"
                                strokeWidth="1.5"
                            />
                            <rect x="6" y="6" width="44" height="26" rx="1.5" fill="#475569" />
                        </g>
                        {/* Person working from above */}
                        <circle cx="88" cy="78" r="16" fill="#8C583A" />
                        <path
                            d="M58 118 C62 86 112 86 122 122 L114 148 L52 132 Z"
                            fill="#C87D65"
                        />
                        <circle cx="88" cy="74" r="14" fill="#B58963" />
                    </svg>
                </div>
            </div>
        );
    }

    // 5. Event Registration — Compact multi-field webinar form
    if (resolvedKey === 'event_registration') {
        const accent = themeColor || '#F06A3E';
        return (
            <div
                className={`flex w-full flex-col items-center justify-between overflow-hidden rounded-xl border border-slate-200 bg-white px-6 py-3 text-left shadow-2xs select-none ${
                    compact ? 'h-32' : 'h-56'
                }`}
            >
                <div className="w-full max-w-[165px]">
                    <div className="text-[7.5px] font-bold text-slate-800">
                        {headline || 'Register for Our Upcoming Webinar'}
                    </div>
                    <div className="mt-0.5 text-[5.5px] leading-tight text-slate-400">
                        Reserve your spot for our upcoming live webinar session.
                    </div>

                    <div className="mt-2 space-y-1">
                        {['First Name', 'Last Name', 'Email*', 'Phone Number', 'Company Name', 'Number of Employees'].map(
                            (lbl) => (
                                <div key={lbl}>
                                    <div className="text-[5px] font-medium text-slate-600">
                                        {lbl}
                                    </div>
                                    <div className="mt-0.5 h-2.5 w-full rounded-[2px] border border-slate-200 bg-[#F4F6F8]" />
                                </div>
                            ),
                        )}
                        <div>
                            <div className="text-[5px] font-medium text-slate-600">Message</div>
                            <div className="mt-0.5 h-4 w-full rounded-[2px] border border-slate-200 bg-[#F4F6F8]" />
                        </div>
                    </div>
                </div>

                <div className="flex w-full max-w-[165px] justify-end pt-1">
                    <span
                        className="inline-flex items-center rounded-[3px] px-2 py-0.5 text-[6px] font-bold text-white"
                        style={{ backgroundColor: accent }}
                    >
                        {submitLabel || 'Submit'}
                    </span>
                </div>
            </div>
        );
    }

    // 4. Contact Us — Title, subtitle, 2-col name, Email, Phone, Message textarea, orange Submit
    if (resolvedKey === 'contact_us') {
        const accent = themeColor || '#F06A3E';
        return (
            <div
                className={`flex w-full flex-col justify-between overflow-hidden rounded-xl border border-slate-200 bg-white p-4 text-left shadow-2xs select-none ${
                    compact ? 'h-32' : 'h-56'
                }`}
            >
                <div>
                    <div className="text-[10px] font-bold text-slate-800">
                        {headline || 'Contact Us'}
                    </div>
                    <p className="mt-0.5 text-[6.5px] leading-tight text-slate-500">
                        We&apos;d love to hear from you! Please fill out this form and we&apos;ll
                        get back to you as soon as possible.
                    </p>

                    <div className="mt-2.5 grid grid-cols-2 gap-2">
                        <div>
                            <div className="mb-0.5 text-[6px] font-medium text-slate-600">
                                First Name
                            </div>
                            <div className="h-3.5 w-full rounded-[3px] border border-slate-200 bg-[#F4F6F8]" />
                        </div>
                        <div>
                            <div className="mb-0.5 text-[6px] font-medium text-slate-600">
                                Last Name
                            </div>
                            <div className="h-3.5 w-full rounded-[3px] border border-slate-200 bg-[#F4F6F8]" />
                        </div>
                    </div>

                    <div className="mt-1.5 space-y-1.5">
                        <div>
                            <div className="mb-0.5 text-[6px] font-medium text-slate-600">
                                Email<span className="text-rose-500">*</span>
                            </div>
                            <div className="h-3.5 w-full rounded-[3px] border border-slate-200 bg-[#F4F6F8]" />
                        </div>
                        <div>
                            <div className="mb-0.5 text-[6px] font-medium text-slate-600">
                                Phone Number
                            </div>
                            <div className="flex h-3.5 w-full items-center rounded-[3px] border border-slate-200 bg-[#F4F6F8] px-1 text-[5.5px] text-slate-400">
                                🇺🇸 ▾
                            </div>
                        </div>
                        <div>
                            <div className="mb-0.5 text-[6px] font-medium text-slate-600">
                                Message
                            </div>
                            <div className="h-7 w-full rounded-[3px] border border-slate-200 bg-[#F4F6F8]" />
                        </div>
                    </div>
                </div>

                <div className="flex justify-end pt-1">
                    <span
                        className="inline-flex items-center rounded-[3px] px-2.5 py-0.5 text-[7px] font-bold text-white"
                        style={{ backgroundColor: accent }}
                    >
                        {submitLabel || 'Submit'}
                    </span>
                </div>
            </div>
        );
    }

    // 2. Payment — "Register for our event", 4 stacked inputs, "Purchase Ticket" button
    if (resolvedKey === 'payment') {
        const accent = themeColor || '#F06A3E';
        return (
            <div
                className={`flex w-full flex-col justify-between overflow-hidden rounded-xl border border-slate-200 bg-white p-4 text-left shadow-2xs select-none ${
                    compact ? 'h-32' : 'h-56'
                }`}
            >
                <div>
                    <div className="text-[10.5px] font-bold text-slate-800">
                        {headline || 'Register for our event'}
                    </div>
                    <div className="mt-2.5 space-y-2">
                        {['First Name', 'Last Name', 'Email*', 'Company Name'].map((lbl) => (
                            <div key={lbl}>
                                <div className="mb-0.5 text-[6px] font-medium text-slate-600">
                                    {lbl}
                                </div>
                                <div className="h-4 w-full rounded-[3px] border border-slate-200 bg-[#F4F6F8]" />
                            </div>
                        ))}
                    </div>
                </div>

                <div className="flex justify-end pt-1.5">
                    <span
                        className="inline-flex items-center rounded-[3px] px-2.5 py-1 text-[7px] font-bold text-white"
                        style={{ backgroundColor: accent }}
                    >
                        {submitLabel || 'Purchase Ticket'}
                    </span>
                </div>
            </div>
        );
    }

    // 3. Newsletter — "Sign Up for Our Newsletter", subtitle, 3 stacked inputs, orange Submit
    if (resolvedKey === 'newsletter') {
        const accent = themeColor || '#F06A3E';
        return (
            <div
                className={`flex w-full flex-col justify-between overflow-hidden rounded-xl border border-slate-200 bg-white p-4 text-left shadow-2xs select-none ${
                    compact ? 'h-32' : 'h-56'
                }`}
            >
                <div>
                    <div className="text-[10.5px] font-bold text-slate-800">
                        {headline || 'Sign Up for Our Newsletter'}
                    </div>
                    <p className="mt-1 text-[6.5px] leading-tight text-slate-500">
                        Stay updated with the latest news, updates, and special offers. Join our
                        community by signing up for our newsletter today!
                    </p>
                    <div className="mt-3 space-y-2">
                        {['First Name', 'Last Name', 'Email*'].map((lbl) => (
                            <div key={lbl}>
                                <div className="mb-0.5 text-[6px] font-medium text-slate-600">
                                    {lbl}
                                </div>
                                <div className="h-4 w-full rounded-[3px] border border-slate-200 bg-[#F4F6F8]" />
                            </div>
                        ))}
                    </div>
                </div>

                <div className="flex justify-end pt-1.5">
                    <span
                        className="inline-flex items-center rounded-[3px] px-2.5 py-1 text-[7px] font-bold text-white"
                        style={{ backgroundColor: accent }}
                    >
                        {submitLabel || 'Submit'}
                    </span>
                </div>
            </div>
        );
    }

    // Additional Design Template variants (dark_modern, split_hero, gradient_glass)
    if (resolvedKey === 'dark_modern') {
        const accent = themeColor || '#102D84';
        return (
            <div
                className={`flex w-full flex-col justify-between overflow-hidden rounded-xl border border-slate-800 bg-slate-900 p-4 text-left text-white shadow-2xs select-none ${
                    compact ? 'h-32' : 'h-56'
                }`}
            >
                <div>
                    <div className="text-[10px] font-bold text-white">
                        {headline || 'Modern Dark Intake Form'}
                    </div>
                    <div className="mt-2.5 space-y-2">
                        <div className="h-4 w-full rounded border border-slate-700 bg-slate-800" />
                        <div className="h-4 w-full rounded border border-slate-700 bg-slate-800" />
                        <div className="h-6 w-full rounded border border-slate-700 bg-slate-800" />
                    </div>
                </div>
                <div className="flex justify-end">
                    <span
                        className="inline-flex items-center rounded px-2.5 py-1 text-[7px] font-bold text-white"
                        style={{ backgroundColor: accent }}
                    >
                        {submitLabel || 'Submit'}
                    </span>
                </div>
            </div>
        );
    }

    // 1. Default / Start from blank — Intro text, 2-col First/Last name, Email*, right-aligned orange Submit
    const accent = themeColor || '#F06A3E';
    return (
        <div
            className={`flex w-full flex-col justify-center overflow-hidden rounded-xl border border-slate-200 bg-white p-4 text-left shadow-2xs select-none ${
                compact ? 'h-32' : 'h-56'
            }`}
        >
            <p className="text-[6.8px] leading-snug text-slate-600">
                {headline && headline !== "We'd love to hear from you!"
                    ? headline
                    : "We'd love to hear from you! Please fill out this form and we'll get back to you as soon as possible."}
            </p>

            <div className="mt-3 grid grid-cols-2 gap-2">
                <div>
                    <div className="mb-0.5 text-[6px] font-medium text-slate-600">First Name</div>
                    <div className="h-4 w-full rounded-[3px] border border-slate-200 bg-[#F4F6F8]" />
                </div>
                <div>
                    <div className="mb-0.5 text-[6px] font-medium text-slate-600">Last Name</div>
                    <div className="h-4 w-full rounded-[3px] border border-slate-200 bg-[#F4F6F8]" />
                </div>
            </div>

            <div className="mt-2.5">
                <div className="mb-0.5 text-[6px] font-medium text-slate-600">
                    Email<span className="text-rose-500">*</span>
                </div>
                <div className="h-4 w-full rounded-[3px] border border-slate-200 bg-[#F4F6F8]" />
            </div>

            <div className="mt-3 flex justify-end">
                <span
                    className="inline-flex items-center rounded-[3px] px-2.5 py-1 text-[7px] font-bold text-white"
                    style={{ backgroundColor: accent }}
                >
                    {submitLabel || 'Submit'}
                </span>
            </div>
        </div>
    );
}

/**
 * Renders a visual thumbnail preview for an existing saved LeadForm record,
 * using the form's actual live fields, headline, description, button text, and template design.
 */
export function LeadFormCardThumbnail({
    form,
    compact = false,
}: {
    form: LeadForm;
    compact?: boolean;
}) {
    const tplKey =
        form.settings?.template_key ||
        (form.name.toLowerCase().includes('payment') || form.name.toLowerCase().includes('ticket')
            ? 'payment'
            : form.name.toLowerCase().includes('newsletter')
              ? 'newsletter'
              : form.name.toLowerCase().includes('webinar') ||
                  form.name.toLowerCase().includes('event')
                ? 'event_registration'
                : form.name.toLowerCase().includes('expert')
                  ? 'talk_to_expert'
                  : form.name.toLowerCase().includes('meeting')
                    ? 'book_meeting'
                    : form.name.toLowerCase().includes('gated') ||
                        form.name.toLowerCase().includes('content')
                      ? 'gated_content'
                      : form.name.toLowerCase().includes('contact')
                        ? 'contact_us'
                        : undefined);

    if (compact) {
        return (
            <LeadFormTemplateThumbnail
                templateKey={tplKey}
                designTemplate={form.settings?.design_template || 'classic'}
                themeColor={form.settings?.theme_color || '#102D84'}
                headline={form.headline || form.name}
                submitLabel={form.settings?.submit_button_text || 'Submit'}
                compact
            />
        );
    }

    return (
        <div className="max-h-64 overflow-hidden rounded-xl border border-slate-200/90">
            <LeadFormLiveTemplatePreview
                name={form.name}
                headline={form.headline || form.name}
                description={form.description || ''}
                fields={form.fields ?? []}
                designTemplate={form.settings?.design_template || 'classic'}
                templateKey={tplKey}
                themeColor={form.settings?.theme_color || '#102D84'}
                heroBadge={form.settings?.hero_badge || ''}
                submitButtonText={form.settings?.submit_button_text || 'Submit Request'}
                showPoweredBy={form.settings?.show_powered_by !== false}
                scale="thumbnail"
            />
        </div>
    );
}

/**
 * Full-fidelity Live Public Preview renderer that renders the form's actual fields,
 * headline, description, button text, and theme color inside the active template design.
 */
export function LeadFormLiveTemplatePreview({
    name,
    headline,
    description,
    fields,
    designTemplate = 'classic',
    templateKey,
    themeColor = '#102D84',
    heroBadge,
    submitButtonText = 'Submit Request',
    showPoweredBy = true,
    previewDevice = 'desktop',
    scale = 'full',
}: {
    name: string;
    headline: string;
    description?: string;
    fields: LeadFormField[];
    designTemplate?: LeadFormDesignTemplate;
    templateKey?: string;
    themeColor?: string;
    heroBadge?: string;
    submitButtonText?: string;
    showPoweredBy?: boolean;
    previewDevice?: 'desktop' | 'mobile';
    scale?: 'full' | 'thumbnail';
}) {
    const isThumb = scale === 'thumbnail';
    const isMobile = previewDevice === 'mobile';
    const effectiveDesign: LeadFormDesignTemplate =
        designTemplate === 'classic' && templateKey === 'talk_to_expert'
            ? 'split_photo_left'
            : designTemplate === 'classic' && templateKey === 'book_meeting'
              ? 'dark_meeting'
              : designTemplate === 'classic' && templateKey === 'gated_content'
                ? 'split_photo_right'
                : designTemplate;

    const displayFields = isThumb ? fields.slice(0, 4) : fields;

    // 1. Talk to an Expert (Split Left Photo + Pill Inputs + Progress Bar)
    if (effectiveDesign === 'split_photo_left') {
        const accent = themeColor || '#1E2B58';
        return (
            <div
                className={`w-full overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-lg ${
                    isMobile ? 'max-w-[320px]' : ' grid grid-cols-12'
                }`}
            >
                {!isMobile && (
                    <div className="relative col-span-4 overflow-hidden bg-gradient-to-b from-[#3B261D] via-[#5A3A29] to-[#231710]">
                        <svg
                            viewBox="0 0 120 220"
                            className="h-full w-full object-cover"
                            preserveAspectRatio="xMidYMid slice"
                        >
                            <defs>
                                <linearGradient id="liveBgWall" x1="0" y1="0" x2="1" y2="1">
                                    <stop offset="0%" stopColor="#6D4C3D" />
                                    <stop offset="100%" stopColor="#2A1B15" />
                                </linearGradient>
                                <linearGradient id="liveDeskTone" x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="0%" stopColor="#D6B598" />
                                    <stop offset="100%" stopColor="#A98467" />
                                </linearGradient>
                            </defs>
                            <rect width="120" height="220" fill="url(#liveBgWall)" />
                            <circle cx="62" cy="54" r="26" fill="#181210" />
                            <circle cx="46" cy="48" r="14" fill="#181210" />
                            <circle cx="78" cy="48" r="14" fill="#181210" />
                            <circle cx="62" cy="36" r="15" fill="#181210" />
                            <ellipse cx="62" cy="59" rx="13" ry="16" fill="#8D5538" />
                            <rect x="57" y="72" width="10" height="12" fill="#8D5538" />
                            <path
                                d="M26 165 C28 104 44 86 62 86 C80 86 96 104 98 165 Z"
                                fill="#161920"
                            />
                            <rect
                                x="72"
                                y="55"
                                width="6"
                                height="14"
                                rx="2"
                                transform="rotate(-15 72 55)"
                                fill="#0F172A"
                            />
                            <rect
                                x="28"
                                y="128"
                                width="68"
                                height="46"
                                rx="4"
                                fill="url(#liveDeskTone)"
                            />
                            <rect x="16" y="172" width="94" height="48" fill="#1E293B" />
                        </svg>
                    </div>
                )}

                <div
                    className={`flex flex-col justify-between ${
                        isMobile ? 'p-4' : 'col-span-8'
                    } ${isThumb ? 'p-3.5' : 'p-5'}`}
                >
                    <div>
                        {heroBadge && (
                            <span
                                className="mb-1.5 inline-block rounded-full px-2.5 py-0.5 text-[10px] font-semibold text-white"
                                style={{ backgroundColor: accent }}
                            >
                                {heroBadge}
                            </span>
                        )}
                        <h3
                            className={`font-extrabold leading-snug text-slate-900 ${
                                isThumb ? 'text-xs' : 'text-base'
                            }`}
                        >
                            {headline || name || 'Get Started Today!'}
                        </h3>
                        {description && (
                            <p
                                className={`mt-1 leading-relaxed text-slate-500 ${
                                    isThumb ? 'line-clamp-2 text-[10px]' : 'text-xs'
                                }`}
                            >
                                {description}
                            </p>
                        )}

                        <div
                            className={`mt-3 grid gap-2.5 ${
                                isMobile ? 'grid-cols-1' : 'grid-cols-2'
                            }`}
                        >
                            {displayFields.map((f, idx) => (
                                <div
                                    key={`exp-${idx}-${f.key}`}
                                    className={
                                        f.type === 'textarea' && !isMobile ? 'col-span-2' : ''
                                    }
                                >
                                    <label
                                        className={`mb-1 block font-semibold text-slate-700 ${
                                            isThumb ? 'text-[10px]' : 'text-[11.5px]'
                                        }`}
                                    >
                                        {f.label}
                                        {f.required && (
                                            <span className="ml-0.5 text-rose-500">*</span>
                                        )}
                                    </label>
                                    <div
                                        className={`flex w-full items-center bg-[#E8EEF7] px-3 text-slate-500 ${
                                            f.type === 'textarea'
                                                ? 'h-12 rounded-xl py-1.5 items-start'
                                                : isThumb
                                                  ? 'h-6 rounded-full text-[10px]'
                                                  : 'h-8 rounded-full text-xs'
                                        }`}
                                    >
                                        <span className="truncate">
                                            {f.placeholder ||
                                                (f.type === 'select'
                                                    ? (f.options ?? [])[0] || 'Select...'
                                                    : '')}
                                        </span>
                                    </div>
                                </div>
                            ))}
                        </div>

                        <div className="mt-3">
                            <div className="text-[10px] font-semibold text-slate-500">1/2</div>
                            <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                                <div
                                    className="h-full w-1/2 rounded-full"
                                    style={{ backgroundColor: accent }}
                                />
                            </div>
                        </div>
                    </div>

                    <div className="mt-4 flex items-center justify-between">
                        {showPoweredBy ? (
                            <span className="text-[10px] text-slate-400">
                                Powered by ModrixCRM
                            </span>
                        ) : (
                            <span />
                        )}
                        <button
                            type="button"
                            className="rounded-full px-5 py-1.5 text-xs font-bold text-white shadow-sm"
                            style={{ backgroundColor: accent }}
                        >
                            {submitButtonText || 'Next'}
                        </button>
                    </div>
                </div>
            </div>
        );
    }

    // 2. Book a Meeting (Dark Charcoal Card + Underlined Inputs + Sage Studio Lamp Footer)
    if (effectiveDesign === 'dark_meeting') {
        return (
            <div
                className={`w-full overflow-hidden rounded-2xl border border-slate-700 bg-[#222523] text-white shadow-xl ${
                    isMobile ? 'max-w-[320px]' : ''
                }`}
            >
                <div className={isThumb ? 'p-4' : 'p-6'}>
                    <div className="text-center">
                        {heroBadge && (
                            <span className="mb-1.5 inline-block rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] font-semibold text-white">
                                {heroBadge}
                            </span>
                        )}
                        <h3
                            className={`font-bold tracking-tight text-white ${
                                isThumb ? 'text-xs' : 'text-base'
                            }`}
                        >
                            {headline || name || 'Book a Meeting'}
                        </h3>
                        {description && (
                            <p
                                className={`mt-1 text-slate-300 ${
                                    isThumb ? 'line-clamp-1 text-[10px]' : 'text-xs'
                                }`}
                            >
                                {description}
                            </p>
                        )}
                    </div>

                    <div
                        className={`mt-4 grid gap-x-4 gap-y-3 ${
                            isMobile ? 'grid-cols-1' : 'grid-cols-2'
                        }`}
                    >
                        {displayFields.map((f, idx) => (
                            <div
                                key={`meet-${idx}-${f.key}`}
                                className={
                                    f.type === 'textarea' && !isMobile ? 'col-span-2' : ''
                                }
                            >
                                <label className="block text-[11px] font-medium text-slate-300">
                                    {f.label}
                                    {f.required && (
                                        <span className="ml-0.5 text-rose-400">*</span>
                                    )}
                                </label>
                                <div className="mt-1 border-b border-slate-500 pb-1 text-xs text-slate-400">
                                    {f.placeholder || '\u00A0'}
                                </div>
                            </div>
                        ))}
                    </div>

                    <div className="mt-4">
                        <div className="text-[10px] text-slate-400">1/2</div>
                        <div className="mt-1 h-1 w-full bg-slate-700">
                            <div className="h-full w-1/2 bg-white" />
                        </div>
                    </div>

                    <div className="mt-4 flex items-center justify-between">
                        {showPoweredBy ? (
                            <span className="text-[10px] text-slate-400">
                                Powered by ModrixCRM
                            </span>
                        ) : (
                            <span />
                        )}
                        <button
                            type="button"
                            className="rounded bg-white px-4 py-1.5 text-xs font-bold text-slate-900"
                        >
                            {submitButtonText || 'Next'}
                        </button>
                    </div>
                </div>

                <div className="relative h-12 w-full overflow-hidden bg-gradient-to-r from-[#9EB2A6] via-[#B4C6BC] to-[#8FA497]">
                    <svg
                        viewBox="0 0 240 50"
                        className="h-full w-full"
                        preserveAspectRatio="xMidYMid slice"
                    >
                        <path d="M192 50 L202 18 L212 50 Z" fill="#181A18" />
                        <path d="M175 22 C178 10 198 10 202 22 Z" fill="#1F2421" />
                        <circle cx="188" cy="23" r="3" fill="#FDE68A" />
                    </svg>
                </div>
            </div>
        );
    }

    // 3. Gated Content (Split Left Blue Editorial Form + Right Overhead Laptop Workspace Photo)
    if (effectiveDesign === 'split_photo_right') {
        const accent = themeColor || '#0B4F8A';
        return (
            <div
                className={`w-full overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-lg ${
                    isMobile ? 'max-w-[320px]' : 'grid grid-cols-12'
                }`}
            >
                <div
                    className={`flex flex-col justify-between ${
                        isMobile ? 'p-4' : 'col-span-7'
                    } ${isThumb ? 'p-3.5' : 'p-5'}`}
                >
                    <div>
                        {heroBadge && (
                            <span
                                className="mb-1.5 inline-block rounded-full px-2.5 py-0.5 text-[10px] font-semibold text-white"
                                style={{ backgroundColor: accent }}
                            >
                                {heroBadge}
                            </span>
                        )}
                        <h3
                            className={`font-extrabold leading-tight ${
                                isThumb ? 'text-xs' : 'text-base'
                            }`}
                            style={{ color: accent }}
                        >
                            {headline || name || 'Access Our Exclusive Content'}
                        </h3>
                        {description && (
                            <p
                                className={`mt-1 leading-relaxed text-slate-500 ${
                                    isThumb ? 'line-clamp-2 text-[10px]' : 'text-xs'
                                }`}
                            >
                                {description}
                            </p>
                        )}

                        <div className="mt-3 space-y-2.5">
                            {displayFields.map((f, idx) => (
                                <div key={`gate-${idx}-${f.key}`}>
                                    <label
                                        className="mb-1 block text-[11px] font-semibold"
                                        style={{ color: accent }}
                                    >
                                        {f.label}
                                        {f.required && (
                                            <span className="ml-0.5 text-rose-500">*</span>
                                        )}
                                    </label>
                                    <div
                                        className={`flex w-full items-center rounded border border-slate-300 bg-white px-2.5 text-xs text-slate-400 ${
                                            f.type === 'textarea' ? 'h-12 items-start py-1' : 'h-8'
                                        }`}
                                    >
                                        <span className="truncate">{f.placeholder || ''}</span>
                                    </div>
                                </div>
                            ))}
                        </div>

                        <div className="mt-3">
                            <div className="text-[10px] font-semibold text-slate-500">1/2</div>
                            <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                                <div
                                    className="h-full w-1/2"
                                    style={{ backgroundColor: accent }}
                                />
                            </div>
                        </div>
                    </div>

                    <div className="mt-4 flex items-center justify-between">
                        {showPoweredBy ? (
                            <span className="text-[10px] text-slate-400">
                                Powered by ModrixCRM
                            </span>
                        ) : (
                            <span />
                        )}
                        <button
                            type="button"
                            className="rounded px-4 py-1.5 text-xs font-bold text-white"
                            style={{ backgroundColor: accent }}
                        >
                            {submitButtonText || 'Next'}
                        </button>
                    </div>
                </div>

                {!isMobile && (
                    <div className="relative col-span-5 overflow-hidden bg-[#E5DDD3]">
                        <svg
                            viewBox="0 0 140 220"
                            className="h-full w-full object-cover"
                            preserveAspectRatio="xMidYMid slice"
                        >
                            <rect width="140" height="220" fill="#ECE6DF" />
                            <polygon points="0,70 140,115 140,220 0,220" fill="#D59B5A" />
                            <g transform="translate(22, 115) rotate(-18)">
                                <rect
                                    x="0"
                                    y="0"
                                    width="56"
                                    height="38"
                                    rx="3"
                                    fill="#E2E8F0"
                                    stroke="#94A3B8"
                                    strokeWidth="1.5"
                                />
                                <rect x="6" y="6" width="44" height="26" rx="1.5" fill="#475569" />
                            </g>
                            <circle cx="88" cy="78" r="16" fill="#8C583A" />
                            <path
                                d="M58 118 C62 86 112 86 122 122 L114 148 L52 132 Z"
                                fill="#C87D65"
                            />
                            <circle cx="88" cy="74" r="14" fill="#B58963" />
                        </svg>
                    </div>
                )}
            </div>
        );
    }

    // 4. Split Brand Hero
    if (effectiveDesign === 'split_hero') {
        const accent = themeColor || '#102D84';
        return (
            <div
                className={`w-full overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-lg ${
                    isMobile ? 'max-w-[320px]' : 'grid grid-cols-12'
                }`}
            >
                <div
                    className={`flex flex-col justify-between p-5 text-white ${
                        isMobile ? '' : 'col-span-5'
                    }`}
                    style={{ backgroundColor: accent }}
                >
                    <div>
                        <div className="text-xs font-semibold opacity-90">
                            {name || 'Lead Capture Form'}
                        </div>
                        {heroBadge && (
                            <span className="mt-2 inline-block rounded-full bg-white/20 px-2.5 py-0.5 text-[10px] font-semibold">
                                {heroBadge}
                            </span>
                        )}
                        <h3 className="mt-2.5 text-base font-bold leading-snug">
                            {headline || name || 'Your Form Headline'}
                        </h3>
                        {description && (
                            <p className="mt-1.5 text-xs leading-relaxed text-white/85">
                                {description}
                            </p>
                        )}
                    </div>
                    {showPoweredBy && (
                        <div className="mt-4 border-t border-white/20 pt-2 text-[10px] text-white/75">
                            Powered by ModrixCRM
                        </div>
                    )}
                </div>

                <div className={`space-y-3 p-5 ${isMobile ? '' : 'col-span-7'}`}>
                    {displayFields.map((f, idx) => (
                        <div key={`sh-${idx}-${f.key}`}>
                            <label className="mb-1 block text-xs font-medium text-slate-800">
                                {f.label}
                                {f.required && <span className="ml-0.5 text-rose-500">*</span>}
                            </label>
                            <div
                                className={`flex w-full items-center rounded-lg border border-slate-200 bg-[#F4F6F8] px-2.5 text-xs text-slate-400 ${
                                    f.type === 'textarea' ? 'h-14 items-start py-1.5' : 'h-8'
                                }`}
                            >
                                <span className="truncate">{f.placeholder || ''}</span>
                            </div>
                        </div>
                    ))}
                    <button
                        type="button"
                        className="mt-2 w-full rounded-lg py-2 text-xs font-semibold text-white"
                        style={{ backgroundColor: accent }}
                    >
                        {submitButtonText || 'Submit Request'}
                    </button>
                </div>
            </div>
        );
    }

    // 5. Classic / Minimal Clean / Dark Modern / Gradient Glass (including Start from Blank, Payment, Newsletter, Contact Us, Event Registration)
    const isDark = effectiveDesign === 'dark_modern';
    const accent = themeColor || '#F06A3E';

    // Pair First Name + Last Name side-by-side when present
    const hasPairedFirstLast =
        displayFields.length >= 2 &&
        displayFields[0].key === 'first_name' &&
        displayFields[1].key === 'last_name' &&
        !isMobile;

    return (
        <div
            className={`w-full overflow-hidden rounded-2xl border transition-all ${
                isDark
                    ? 'border-slate-800 bg-slate-900 text-slate-100 shadow-xl'
                    : 'border-slate-200 bg-white text-slate-900 shadow-md'
            } ${isMobile ? 'max-w-[320px]' : ''}`}
        >
            {effectiveDesign === 'minimal_clean' && (
                <div className="h-1.5 w-full" style={{ backgroundColor: accent }} />
            )}

            <div className={isThumb ? 'p-4' : 'p-6'}>
                {heroBadge && (
                    <span
                        className="mb-2 inline-block rounded-full px-2.5 py-0.5 text-[10px] font-semibold text-white"
                        style={{ backgroundColor: accent }}
                    >
                        {heroBadge}
                    </span>
                )}

                {templateKey !== 'blank' && (
                    <h3
                        className={`font-bold tracking-tight ${
                            isDark ? 'text-white' : 'text-slate-900'
                        } ${isThumb ? 'text-sm' : 'text-lg'}`}
                    >
                        {headline || name || 'Your Form Headline'}
                    </h3>
                )}

                {(description || templateKey === 'blank') && (
                    <p
                        className={`${templateKey !== 'blank' ? 'mt-1' : ''} leading-relaxed ${
                            isDark ? 'text-slate-400' : 'text-slate-600'
                        } ${isThumb ? 'line-clamp-2 text-[11px]' : 'text-xs'}`}
                    >
                        {description ||
                            headline ||
                            "We'd love to hear from you! Please fill out this form and we'll get back to you as soon as possible."}
                    </p>
                )}

                <div className="mt-4 space-y-3">
                    {hasPairedFirstLast && (
                        <div className="grid grid-cols-2 gap-3">
                            {[displayFields[0], displayFields[1]].map((f) => (
                                <div key={`pair-${f.key}`}>
                                    <label
                                        className={`mb-1 block text-xs font-medium ${
                                            isDark ? 'text-slate-300' : 'text-slate-700'
                                        }`}
                                    >
                                        {f.label}
                                        {f.required && (
                                            <span className="ml-0.5 text-rose-500">*</span>
                                        )}
                                    </label>
                                    <div
                                        className={`flex h-8 w-full items-center rounded border px-2.5 text-xs ${
                                            isDark
                                                ? 'border-slate-700 bg-slate-800 text-slate-400'
                                                : 'border-slate-200 bg-[#F4F6F8] text-slate-400'
                                        }`}
                                    >
                                        <span className="truncate">{f.placeholder || ''}</span>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}

                    {(hasPairedFirstLast ? displayFields.slice(2) : displayFields).map(
                        (f, idx) => (
                            <div key={`fld-${idx}-${f.key}`}>
                                <label
                                    className={`mb-1 block text-xs font-medium ${
                                        isDark ? 'text-slate-300' : 'text-slate-700'
                                    }`}
                                >
                                    {f.label}
                                    {f.required && (
                                        <span className="ml-0.5 text-rose-500">*</span>
                                    )}
                                </label>
                                {f.type === 'textarea' ? (
                                    <div
                                        className={`h-14 w-full rounded border px-2.5 py-1.5 text-xs ${
                                            isDark
                                                ? 'border-slate-700 bg-slate-800 text-slate-400'
                                                : 'border-slate-200 bg-[#F4F6F8] text-slate-400'
                                        }`}
                                    >
                                        {f.placeholder || ''}
                                    </div>
                                ) : f.type === 'select' ? (
                                    <div
                                        className={`flex h-8 w-full items-center justify-between rounded border px-2.5 text-xs ${
                                            isDark
                                                ? 'border-slate-700 bg-slate-800 text-slate-400'
                                                : 'border-slate-200 bg-[#F4F6F8] text-slate-400'
                                        }`}
                                    >
                                        <span>
                                            {(f.options ?? [])[0] ||
                                                f.placeholder ||
                                                'Select option...'}
                                        </span>
                                        <span>▾</span>
                                    </div>
                                ) : (
                                    <div
                                        className={`flex h-8 w-full items-center rounded border px-2.5 text-xs ${
                                            isDark
                                                ? 'border-slate-700 bg-slate-800 text-slate-400'
                                                : 'border-slate-200 bg-[#F4F6F8] text-slate-400'
                                        }`}
                                    >
                                        <span className="truncate">{f.placeholder || ''}</span>
                                    </div>
                                )}
                            </div>
                        ),
                    )}
                </div>

                <div className="mt-4 flex items-center justify-between pt-1">
                    {showPoweredBy ? (
                        <span
                            className={`text-[10.5px] ${
                                isDark ? 'text-slate-500' : 'text-slate-400'
                            }`}
                        >
                            Powered by ModrixCRM
                        </span>
                    ) : (
                        <span />
                    )}
                    <button
                        type="button"
                        className="rounded px-4 py-1.5 text-xs font-bold text-white shadow-2xs"
                        style={{ backgroundColor: accent }}
                    >
                        {submitButtonText || 'Submit'}
                    </button>
                </div>
            </div>
        </div>
    );
}

/**
 * Full "All templates" gallery matching the reference screenshot:
 * Left category selector rail + 3-column template card grid with visual form thumbnails & "Use template" buttons.
 */
export function LeadFormTemplateGallery({
    onSelectTemplate,
    activeTemplateKey,
}: {
    onSelectTemplate: (template: LeadFormStarterTemplate) => void;
    activeTemplateKey?: string | null;
}) {
    const [selectedCategory, setSelectedCategory] =
        useState<StarterTemplateCategory>('all');

    const filteredTemplates =
        selectedCategory === 'all'
            ? LEAD_FORM_STARTER_TEMPLATES
            : LEAD_FORM_STARTER_TEMPLATES.filter((t) => t.category === selectedCategory);

    const activeCategoryLabel =
        STARTER_TEMPLATE_CATEGORIES.find((c) => c.id === selectedCategory)?.label ||
        'All templates';

    return (
        <div className="polaris-card p-6">
            <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
                {/* Left Category Filter Sidebar */}
                <div className="space-y-1.5 lg:col-span-3">
                    {STARTER_TEMPLATE_CATEGORIES.map((cat) => {
                        const isSelected = selectedCategory === cat.id;
                        return (
                            <button
                                key={cat.id}
                                type="button"
                                onClick={() => setSelectedCategory(cat.id)}
                                className={`flex w-full items-center rounded-lg px-3.5 py-2.5 text-left text-[13.5px] transition ${
                                    isSelected
                                        ? 'border-l-4 border-l-slate-900 bg-slate-100/90 font-semibold text-slate-900 dark:border-l-white dark:bg-slate-800 dark:text-white'
                                        : 'text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]'
                                }`}
                            >
                                {cat.label}
                            </button>
                        );
                    })}
                </div>

                {/* Right Templates Grid */}
                <div className="lg:col-span-9">
                    <h2 className="mb-5 text-[22px] font-semibold tracking-tight text-[var(--crm-text)]">
                        {activeCategoryLabel}
                    </h2>

                    <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-3">
                        {filteredTemplates.map((tpl) => {
                            const isCurrent = activeTemplateKey === tpl.key;
                            return (
                                <div
                                    key={tpl.key}
                                    className={`group flex flex-col justify-between rounded-2xl border bg-[var(--crm-surface)] p-4 transition hover:-translate-y-0.5 hover:shadow-lg ${
                                        isCurrent
                                            ? 'border-[#102D84] ring-2 ring-[#102D84]/20'
                                            : 'border-[var(--crm-border)] hover:border-[var(--crm-border-strong)]'
                                    }`}
                                >
                                    <div>
                                        {/* Thumbnail Preview Container */}
                                        <div
                                            onClick={() => onSelectTemplate(tpl)}
                                            className="cursor-pointer transition group-hover:opacity-95"
                                        >
                                            <LeadFormTemplateThumbnail
                                                templateKey={tpl.key}
                                                designTemplate={tpl.designTemplate}
                                                themeColor={tpl.themeColor}
                                                headline={tpl.headline}
                                                submitLabel={tpl.submitButtonText}
                                            />
                                        </div>

                                        {/* Template Name */}
                                        <div className="mt-4 flex items-center justify-between gap-2">
                                            <h3 className="text-[14.5px] font-bold text-[var(--crm-text)]">
                                                {tpl.name}
                                            </h3>
                                            {tpl.badge && (
                                                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                                                    {tpl.badge}
                                                </span>
                                            )}
                                        </div>
                                    </div>

                                    {/* "Use template" Pill Button */}
                                    <div className="mt-3.5">
                                        <button
                                            type="button"
                                            onClick={() => onSelectTemplate(tpl)}
                                            className="inline-flex items-center gap-1.5 rounded-full bg-[#2D3339] px-5 py-2 text-[12.5px] font-semibold text-white transition hover:bg-[#181B1F]"
                                        >
                                            {tpl.key === 'talk_to_expert' && (
                                                <Lock className="h-3 w-3 opacity-80" />
                                            )}
                                            <span>Use template</span>
                                        </button>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>
            </div>
        </div>
    );
}
