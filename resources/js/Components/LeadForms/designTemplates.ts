import type { DealStage, LeadStatus } from '@/types';
import type {
    LeadFormDesignTemplate,
    LeadFormField,
    LeadFormStarterTemplateKey,
} from '@/types/forms';

export interface DesignTemplateOption {
    id: LeadFormDesignTemplate;
    name: string;
    description: string;
}

export const LEAD_FORM_DESIGN_TEMPLATES: DesignTemplateOption[] = [
    {
        id: 'classic',
        name: 'Classic White Card',
        description: 'Clean white form card with sharp fields & right-aligned CTA',
    },
    {
        id: 'split_photo_left',
        name: 'Talk to an Expert (Split Left Photo)',
        description: 'Portrait photo banner on the left with rounded pill fields & progress bar',
    },
    {
        id: 'dark_meeting',
        name: 'Book a Meeting (Dark + Studio Footer)',
        description: 'Charcoal form card with underlined fields and architectural bottom banner',
    },
    {
        id: 'split_photo_right',
        name: 'Gated Content (Split Right Photo)',
        description: 'Editorial blue form on the left with workspace photography on the right',
    },
    {
        id: 'split_hero',
        name: 'Split Brand Hero',
        description: 'Two-column layout with branded accent sidebar panel',
    },
    {
        id: 'dark_modern',
        name: 'Modern Dark',
        description: 'Sleek dark slate surface with accent glow',
    },
    {
        id: 'minimal_clean',
        name: 'Minimal Editorial',
        description: 'Airy white layout with top brand accent bar',
    },
    {
        id: 'gradient_glass',
        name: 'Gradient Showcase',
        description: 'Vibrant gradient backdrop with elevated glass card',
    },
];

export type StarterTemplateCategory =
    | 'all'
    | 'contact_sales'
    | 'events_webinars'
    | 'marketing_content'
    | 'payments_bookings';

export interface LeadFormStarterTemplate {
    key: LeadFormStarterTemplateKey;
    name: string;
    category: StarterTemplateCategory;
    categoryLabel: string;
    badge?: string;
    formName: string;
    headline: string;
    description: string;
    submitButtonText: string;
    themeColor: string;
    designTemplate: LeadFormDesignTemplate;
    heroBadge?: string;
    defaultLeadStatus: LeadStatus;
    createDeal: boolean;
    defaultDealStage: DealStage;
    autoTags: string[];
    fields: LeadFormField[];
}

export const STARTER_TEMPLATE_CATEGORIES: Array<{
    id: StarterTemplateCategory;
    label: string;
}> = [
    { id: 'all', label: 'All templates' },
    { id: 'contact_sales', label: 'Contact & Sales' },
    { id: 'events_webinars', label: 'Events & Webinars' },
    { id: 'marketing_content', label: 'Marketing & Content' },
    { id: 'payments_bookings', label: 'Payments & Bookings' },
];

export const LEAD_FORM_STARTER_TEMPLATES: LeadFormStarterTemplate[] = [
    {
        key: 'blank',
        name: 'Start from blank',
        category: 'contact_sales',
        categoryLabel: 'Starter',
        formName: 'General Inquiry Form',
        headline: "We'd love to hear from you!",
        description:
            "We'd love to hear from you! Please fill out this form and we'll get back to you as soon as possible.",
        submitButtonText: 'Submit',
        themeColor: '#F06A3E',
        designTemplate: 'classic',
        defaultLeadStatus: 'new',
        createDeal: false,
        defaultDealStage: 'lead',
        autoTags: ['general-inquiry'],
        fields: [
            {
                key: 'first_name',
                label: 'First Name',
                type: 'text',
                required: false,
                placeholder: 'First Name',
            },
            {
                key: 'last_name',
                label: 'Last Name',
                type: 'text',
                required: false,
                placeholder: 'Last Name',
            },
            {
                key: 'email',
                label: 'Email',
                type: 'email',
                required: true,
                placeholder: 'you@company.com',
            },
        ],
    },
    {
        key: 'payment',
        name: 'Payment',
        category: 'payments_bookings',
        categoryLabel: 'Payments & Bookings',
        formName: 'Event Ticket & Payment Form',
        headline: 'Register for our event',
        description: 'Reserve your seat and complete your ticket registration below.',
        submitButtonText: 'Purchase Ticket',
        themeColor: '#F06A3E',
        designTemplate: 'classic',
        heroBadge: 'Ticket Registration',
        defaultLeadStatus: 'qualified',
        createDeal: true,
        defaultDealStage: 'proposal',
        autoTags: ['event-ticket', 'payment'],
        fields: [
            {
                key: 'first_name',
                label: 'First Name',
                type: 'text',
                required: true,
                placeholder: 'First Name',
            },
            {
                key: 'last_name',
                label: 'Last Name',
                type: 'text',
                required: true,
                placeholder: 'Last Name',
            },
            {
                key: 'email',
                label: 'Email',
                type: 'email',
                required: true,
                placeholder: 'you@company.com',
            },
            {
                key: 'company',
                label: 'Company Name',
                type: 'text',
                required: false,
                placeholder: 'Acme Inc.',
            },
        ],
    },
    {
        key: 'newsletter',
        name: 'Newsletter',
        category: 'marketing_content',
        categoryLabel: 'Marketing & Content',
        formName: 'Newsletter Signup',
        headline: 'Sign Up for Our Newsletter',
        description:
            'Stay updated with the latest news, updates, and special offers. Join our community by signing up for our newsletter today!',
        submitButtonText: 'Submit',
        themeColor: '#F06A3E',
        designTemplate: 'classic',
        defaultLeadStatus: 'new',
        createDeal: false,
        defaultDealStage: 'lead',
        autoTags: ['newsletter', 'subscriber'],
        fields: [
            {
                key: 'first_name',
                label: 'First Name',
                type: 'text',
                required: false,
                placeholder: 'First Name',
            },
            {
                key: 'last_name',
                label: 'Last Name',
                type: 'text',
                required: false,
                placeholder: 'Last Name',
            },
            {
                key: 'email',
                label: 'Email',
                type: 'email',
                required: true,
                placeholder: 'you@company.com',
            },
        ],
    },
    {
        key: 'contact_us',
        name: 'Contact Us',
        category: 'contact_sales',
        categoryLabel: 'Contact & Sales',
        formName: 'Contact Us',
        headline: 'Contact Us',
        description:
            "We'd love to hear from you! Please fill out this form and we'll get back to you as soon as possible.",
        submitButtonText: 'Submit',
        themeColor: '#F06A3E',
        designTemplate: 'classic',
        defaultLeadStatus: 'new',
        createDeal: false,
        defaultDealStage: 'lead',
        autoTags: ['contact-us', 'inbound'],
        fields: [
            {
                key: 'first_name',
                label: 'First Name',
                type: 'text',
                required: true,
                placeholder: 'First Name',
            },
            {
                key: 'last_name',
                label: 'Last Name',
                type: 'text',
                required: true,
                placeholder: 'Last Name',
            },
            {
                key: 'email',
                label: 'Email',
                type: 'email',
                required: true,
                placeholder: 'you@company.com',
            },
            {
                key: 'phone',
                label: 'Phone Number',
                type: 'phone',
                required: false,
                placeholder: '+1 (555) 000-0000',
            },
            {
                key: 'message',
                label: 'Message',
                type: 'textarea',
                required: true,
                placeholder: 'How can our team help you?',
            },
        ],
    },
    {
        key: 'event_registration',
        name: 'Event Registration',
        category: 'events_webinars',
        categoryLabel: 'Events & Webinars',
        formName: 'Upcoming Webinar Registration',
        headline: 'Register for Our Upcoming Webinar',
        description:
            'Save your spot for our live session and Q&A. Fill in your details below to receive your calendar invite.',
        submitButtonText: 'Submit',
        themeColor: '#F06A3E',
        designTemplate: 'classic',
        heroBadge: 'Live Webinar',
        defaultLeadStatus: 'contacted',
        createDeal: false,
        defaultDealStage: 'lead',
        autoTags: ['webinar', 'event-registration'],
        fields: [
            {
                key: 'first_name',
                label: 'First Name',
                type: 'text',
                required: true,
                placeholder: 'First Name',
            },
            {
                key: 'last_name',
                label: 'Last Name',
                type: 'text',
                required: true,
                placeholder: 'Last Name',
            },
            {
                key: 'email',
                label: 'Email',
                type: 'email',
                required: true,
                placeholder: 'you@company.com',
            },
            {
                key: 'phone',
                label: 'Phone Number',
                type: 'phone',
                required: false,
                placeholder: '+1 (555) 000-0000',
            },
            {
                key: 'company',
                label: 'Company Name',
                type: 'text',
                required: false,
                placeholder: 'Company Name',
            },
            {
                key: 'employees',
                label: 'Number of Employees',
                type: 'select',
                required: false,
                options: ['1-10', '11-50', '51-200', '201-500', '500+'],
            },
            {
                key: 'message',
                label: 'Message',
                type: 'textarea',
                required: false,
                placeholder: 'Any questions you want covered during the session?',
            },
        ],
    },
    {
        key: 'talk_to_expert',
        name: 'Talk to an expert',
        category: 'contact_sales',
        categoryLabel: 'Contact & Sales',
        badge: 'High Converting',
        formName: 'Talk to an Expert',
        headline: 'Get Started with Our Platform Today!',
        description:
            "Let us know how we can help you achieve your goals. Fill out the form below and one of our experts will get in touch with you soon!",
        submitButtonText: 'Next',
        themeColor: '#1E2B58',
        designTemplate: 'split_photo_left',
        heroBadge: 'Talk to an Expert',
        defaultLeadStatus: 'qualified',
        createDeal: true,
        defaultDealStage: 'qualified',
        autoTags: ['expert-consultation', 'sales-qualified'],
        fields: [
            {
                key: 'first_name',
                label: 'First Name',
                type: 'text',
                required: true,
                placeholder: 'First Name',
            },
            {
                key: 'last_name',
                label: 'Last Name',
                type: 'text',
                required: true,
                placeholder: 'Last Name',
            },
            {
                key: 'email',
                label: 'Email',
                type: 'email',
                required: true,
                placeholder: 'Work Email',
            },
            {
                key: 'phone',
                label: 'Phone Number',
                type: 'phone',
                required: false,
                placeholder: '+1 (555) 000-0000',
            },
            {
                key: 'company',
                label: 'Company Name',
                type: 'text',
                required: false,
                placeholder: 'Company Name',
            },
        ],
    },
    {
        key: 'book_meeting',
        name: 'Book a Meeting',
        category: 'payments_bookings',
        categoryLabel: 'Payments & Bookings',
        formName: 'Book a Meeting',
        headline: 'Book a Meeting with Our Team',
        description:
            'Schedule a tailored 1-on-1 strategy session with our specialists at a time that works best for you.',
        submitButtonText: 'Next',
        themeColor: '#1F2421',
        designTemplate: 'dark_meeting',
        heroBadge: '1-on-1 Strategy Session',
        defaultLeadStatus: 'qualified',
        createDeal: true,
        defaultDealStage: 'qualified',
        autoTags: ['meeting-booked', 'demo'],
        fields: [
            {
                key: 'first_name',
                label: 'First Name',
                type: 'text',
                required: true,
                placeholder: 'First Name',
            },
            {
                key: 'last_name',
                label: 'Last Name',
                type: 'text',
                required: true,
                placeholder: 'Last Name',
            },
            {
                key: 'email',
                label: 'Email',
                type: 'email',
                required: true,
                placeholder: 'Work Email',
            },
            {
                key: 'phone',
                label: 'Phone Number',
                type: 'phone',
                required: false,
                placeholder: '+1 (555) 000-0000',
            },
        ],
    },
    {
        key: 'gated_content',
        name: 'Gated Content',
        category: 'marketing_content',
        categoryLabel: 'Marketing & Content',
        formName: 'Exclusive Content Download',
        headline: 'Access Our Exclusive Content',
        description:
            'Fill out the form below to unlock instant access to our executive whitepaper, industry report, and templates.',
        submitButtonText: 'Next',
        themeColor: '#0B4F8A',
        designTemplate: 'split_photo_right',
        heroBadge: 'Exclusive Resource',
        defaultLeadStatus: 'new',
        createDeal: false,
        defaultDealStage: 'lead',
        autoTags: ['gated-content', 'ebook-download'],
        fields: [
            {
                key: 'first_name',
                label: 'First Name',
                type: 'text',
                required: true,
                placeholder: 'First Name',
            },
            {
                key: 'last_name',
                label: 'Last Name',
                type: 'text',
                required: true,
                placeholder: 'Last Name',
            },
            {
                key: 'email',
                label: 'Email',
                type: 'email',
                required: true,
                placeholder: 'Work Email',
            },
        ],
    },
];
