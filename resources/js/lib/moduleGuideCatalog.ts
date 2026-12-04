import type React from 'react';
import {
    BarChart3,
    BookOpen,
    Briefcase,
    Building2,
    CalendarDays,
    CheckSquare,
    ClipboardList,
    FileMinus,
    FileSignature,
    Filter,
    FolderKanban,
    FolderOpen,
    Globe,
    Home,
    LayoutTemplate,
    LifeBuoy,
    Mail,
    Megaphone,
    MessageSquare,
    MousePointerClick,
    Package,
    Receipt,
    Repeat,
    Send,
    SlidersHorizontal,
    Sparkles,
    Target,
    Upload,
    Users,
    Wallet,
    Zap,
} from 'lucide-react';

export type ModuleKey =
    | 'contacts'
    | 'companies'
    | 'deals'
    | 'properties'
    | 'products'
    | 'quotes'
    | 'invoices'
    | 'credit_notes'
    | 'expenses'
    | 'subscriptions'
    | 'contracts'
    | 'goals'
    | 'projects'
    | 'tasks'
    | 'media'
    | 'calendar'
    | 'tickets'
    | 'client_portals'
    | 'collaboration'
    | 'automations'
    | 'lead_forms'
    | 'landing_pages'
    | 'page_builder'
    | 'custom_fields'
    | 'reports'
    | 'email_templates'
    | 'email_marketing'
    | 'ads'
    | 'sequences'
    | 'segments'
    | 'import'
    | 'playbooks'
    | 'ai_insights';

export type ModuleSuiteId =
    | 'crm'
    | 'sales'
    | 'delivery'
    | 'websites_marketing'
    | 'automation_ai';

export interface ModuleGuideStep {
    title: string;
    detail: string;
}

export interface ModuleCatalogItem {
    key: ModuleKey;
    name: string;
    suite: ModuleSuiteId;
    suiteLabel: string;
    icon: React.ComponentType<{ className?: string }>;
    accentClass: string;
    href: string;
    planGateKey?: string;
    coreEssential?: boolean;
    tagline: string;
    overview: string;
    bestFor: string[];
    keyFeatures: string[];
    howItWorks: ModuleGuideStep[];
    proTip: string;
    connectedModules: ModuleKey[];
}

export interface OnboardingFocusBundle {
    id: string;
    title: string;
    subtitle: string;
    badge: string;
    icon: React.ComponentType<{ className?: string }>;
    accentClass: string;
    recommendedIndustry?: string;
    modules: ModuleKey[];
    highlights: string[];
}

export const MODULE_SUITES: Array<{
    id: ModuleSuiteId;
    label: string;
    description: string;
    icon: React.ComponentType<{ className?: string }>;
}> = [
    {
        id: 'crm',
        label: 'CRM, Accounts & Real Estate',
        description: 'Manage leads, contacts, B2B organizations, sales pipelines, and property portfolios.',
        icon: Users,
    },
    {
        id: 'sales',
        label: 'Sales, Quotes & Billing',
        description: 'Catalog items, branded A4 quotes & invoices, recurring subscriptions, contracts, expenses, and targets.',
        icon: Receipt,
    },
    {
        id: 'delivery',
        label: 'Projects, Support & Collaboration',
        description: 'PMO projects, Kanban tasks, client portals, SLA helpdesk tickets, live chat, team chat, and calendar.',
        icon: FolderKanban,
    },
    {
        id: 'websites_marketing',
        label: 'Websites, Funnels & Marketing',
        description: 'Visual page builder, landing pages, web-to-lead forms, email campaigns, templates, segments, and ads.',
        icon: LayoutTemplate,
    },
    {
        id: 'automation_ai',
        label: 'Automation, AI & Operations',
        description: 'Workflow rules, multi-step sequences, AI Copilot insights, playbooks, custom fields, reports, and CSV import.',
        icon: Sparkles,
    },
];

export const ONBOARDING_FOCUS_BUNDLES: OnboardingFocusBundle[] = [
    {
        id: 'crm_sales',
        title: 'CRM & Sales Pipeline',
        subtitle: 'Track leads, accounts, Kanban deals, sales activities, forecasts, and rep goals.',
        badge: 'Most Popular',
        icon: Briefcase,
        accentClass: 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/25',
        recommendedIndustry: 'B2B Sales & Consulting',
        modules: [
            'contacts',
            'companies',
            'deals',
            'tasks',
            'calendar',
            'reports',
            'ai_insights',
            'goals',
            'playbooks',
            'import',
        ],
        highlights: [
            'Lead qualification & duplicate protection',
            'Kanban deal stages with AI win scoring',
            'Calendar sync, sales playbooks & revenue goals',
        ],
    },
    {
        id: 'billing_finance',
        title: 'Quotes, Invoicing & Contracts',
        subtitle: 'Send branded proposals, collect online payments, manage retainers, and track expenses.',
        badge: 'Quote-to-Cash',
        icon: Receipt,
        accentClass: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/25',
        recommendedIndustry: 'Professional Services',
        modules: [
            'contacts',
            'companies',
            'deals',
            'products',
            'quotes',
            'invoices',
            'credit_notes',
            'expenses',
            'subscriptions',
            'contracts',
            'reports',
        ],
        highlights: [
            '1-click Accepted Quote → Invoice conversion',
            'Recurring subscriptions, credit notes & expenses',
            'Digital contracts & A4 PDF branding',
        ],
    },
    {
        id: 'projects_delivery',
        title: 'Projects, Tasks & Client Portals',
        subtitle: 'Deliver client work on time with milestones, Gantt/Kanban boards, timesheets, and client portals.',
        badge: 'Agencies & PMO',
        icon: FolderKanban,
        accentClass: 'bg-violet-500/10 text-violet-600 dark:text-violet-400 border-violet-500/25',
        recommendedIndustry: 'Agency & Professional Services',
        modules: [
            'contacts',
            'companies',
            'projects',
            'tasks',
            'client_portals',
            'media',
            'calendar',
            'collaboration',
            'invoices',
            'quotes',
        ],
        highlights: [
            'Project health engine, milestones & billable hours',
            'Branded client portal for tasks, files & approvals',
            'Shared media library & internal team channels',
        ],
    },
    {
        id: 'real_estate',
        title: 'Real Estate & Property Management',
        subtitle: 'Manage property listings for sale or lease, viewings, offers, tenancy renewals, and maintenance.',
        badge: 'Real Estate',
        icon: Home,
        accentClass: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/25',
        recommendedIndustry: 'Real Estate & Property',
        modules: [
            'properties',
            'contacts',
            'companies',
            'deals',
            'contracts',
            'invoices',
            'calendar',
            'media',
            'lead_forms',
            'tasks',
        ],
        highlights: [
            'For-Sale, For-Rent & Leasing inventory views',
            '1-click Property → Deal & commission calculation',
            'Viewing schedules, lease renewals & maintenance logs',
        ],
    },
    {
        id: 'websites_funnels',
        title: 'Websites, Page Builder & Lead Capture',
        subtitle: 'Design live marketing pages, connect custom domains, and capture inbound leads directly into CRM.',
        badge: 'No-Code Studio',
        icon: LayoutTemplate,
        accentClass: 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/25',
        recommendedIndustry: 'SaaS & Digital Business',
        modules: [
            'page_builder',
            'landing_pages',
            'lead_forms',
            'contacts',
            'deals',
            'media',
            'ai_insights',
        ],
        highlights: [
            'Interactive WYSIWYG block Page Builder & SEO',
            'High-converting Landing Pages & custom domains',
            'Embeddable Web-to-Lead forms with instant routing',
        ],
    },
    {
        id: 'marketing_growth',
        title: 'Marketing, Email, Sequences & Ads',
        subtitle: 'Segment audiences, run email broadcasts, automate multi-step follow-ups, and track ad ROI.',
        badge: 'Growth Engine',
        icon: Megaphone,
        accentClass: 'bg-pink-500/10 text-pink-600 dark:text-pink-400 border-pink-500/25',
        recommendedIndustry: 'E-Commerce & Growth Teams',
        modules: [
            'contacts',
            'segments',
            'email_marketing',
            'email_templates',
            'sequences',
            'ads',
            'lead_forms',
            'landing_pages',
            'automations',
            'reports',
        ],
        highlights: [
            'Dynamic audience segments & reusable email templates',
            'Automated outbound email sequences & drip workflows',
            'Ads attribution & campaign conversion analytics',
        ],
    },
    {
        id: 'support_chat',
        title: 'Helpdesk Tickets, Live Chat & WhatsApp',
        subtitle: 'Resolve customer issues fast with SLA ticket queues, website live chat, knowledge base, and team chat.',
        badge: 'Service & CX',
        icon: LifeBuoy,
        accentClass: 'bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 border-cyan-500/25',
        recommendedIndustry: 'Customer Support & Operations',
        modules: [
            'contacts',
            'companies',
            'tickets',
            'collaboration',
            'client_portals',
            'automations',
            'email_templates',
            'reports',
        ],
        highlights: [
            'Priority SLA timers, departments & canned replies',
            'Live website visitor chat, chatbots & WhatsApp hub',
            'Self-service client portal ticket submission',
        ],
    },
];

export const MODULE_GUIDE_CATALOG: ModuleCatalogItem[] = [
    // ==================== 1. CRM & PIPELINE ====================
    {
        key: 'contacts',
        name: 'Contacts & Leads',
        suite: 'crm',
        suiteLabel: 'CRM, Accounts & Real Estate',
        icon: Users,
        accentClass: 'bg-blue-500/10 text-blue-600 dark:text-blue-400',
        href: '/contacts',
        planGateKey: 'contacts',
        coreEssential: true,
        tagline: 'Unified people directory, lead qualification statuses, activity timeline, and lead scoring.',
        overview:
            'Contacts & Leads is the heart of your customer database. Capture inbound prospects, score their engagement, log calls/emails/notes on a chronological timeline, and promote qualified leads into active revenue opportunities.',
        bestFor: ['Every Workspace', 'Inbound Leads', 'Relationship Tracking'],
        keyFeatures: [
            'Dedicated Contacts & Leads views with lead status stages (New → Qualified → Customer)',
            '360° timeline of calls, synced emails, meetings, deals, tasks, and tickets',
            'Duplicate email protection and customizable lead source attribution',
            'Optional automatic Deal creation as soon as a lead reaches Qualified',
        ],
        howItWorks: [
            {
                title: 'Add or capture leads',
                detail: 'Create a contact manually, import a CSV list, or embed a Lead Form on your site so new inquiries appear automatically.',
            },
            {
                title: 'Engage & log touchpoints',
                detail: 'Open any contact profile to send emails, log phone notes, schedule meetings, or ask AI Copilot for a summary.',
            },
            {
                title: 'Qualify & convert to Deal',
                detail: 'Move promising leads to "Qualified" to trigger a Deal in your sales pipeline while preserving full history.',
            },
        ],
        proTip: 'Turn on "Auto-create Deal when Qualified" in Step 3 so reps never forget to open an opportunity.',
        connectedModules: ['companies', 'deals', 'lead_forms', 'sequences', 'segments'],
    },
    {
        key: 'companies',
        name: 'Companies & Accounts',
        suite: 'crm',
        suiteLabel: 'CRM, Accounts & Real Estate',
        icon: Building2,
        accentClass: 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400',
        href: '/companies',
        planGateKey: 'companies',
        coreEssential: true,
        tagline: 'B2B organization profiles rolling up stakeholders, deals, quotes, invoices, and projects.',
        overview:
            'Group multiple decision-makers, deals, contracts, invoices, and delivery projects under a single company account so your entire team sees total account value and health at a glance.',
        bestFor: ['B2B Sales', 'Enterprise Accounts', 'Client Retainers'],
        keyFeatures: [
            'Account hierarchy linking all contacts, active deals, invoices, and projects',
            'Customer groups (VIP, Enterprise, SMB, Partner) & industry categorization',
            'Domain tracking, billing details, VAT/tax IDs, and account-level notes',
            'Direct launchpad for Client Portals and Master Service Contracts',
        ],
        howItWorks: [
            {
                title: 'Create client or prospect accounts',
                detail: 'Add companies with their website domain, industry, size tier, and customer group.',
            },
            {
                title: 'Link contacts & stakeholders',
                detail: 'Associate buyers, champions, and billing contacts under the same organization record.',
            },
            {
                title: 'Track lifetime revenue',
                detail: 'View every quote, invoice, contract, ticket, and project tied to the account in one place.',
            },
        ],
        proTip: 'Use Customer Groups (like VIP or Partner) to filter reports and prioritize high-value accounts.',
        connectedModules: ['contacts', 'deals', 'quotes', 'invoices', 'client_portals'],
    },
    {
        key: 'deals',
        name: 'Deals & Pipeline',
        suite: 'crm',
        suiteLabel: 'CRM, Accounts & Real Estate',
        icon: Briefcase,
        accentClass: 'bg-sky-500/10 text-sky-600 dark:text-sky-400',
        href: '/deals',
        planGateKey: 'deals',
        coreEssential: true,
        tagline: 'Visual Kanban pipeline with weighted revenue forecasting, stale alerts, and AI scoring.',
        overview:
            'Move opportunities from initial Lead through Qualification, Proposal, and Negotiation to Closed Won. ModrixCRM calculates weighted forecast revenue automatically and flags deals that go quiet.',
        bestFor: ['Sales Teams', 'Founders', 'Revenue Forecasting'],
        keyFeatures: [
            'Drag-and-drop Kanban board & sortable table view with stage probabilities',
            'AI Deal Scoring & automated stale-deal rotting indicators',
            '1-click Quote, Contract, or Project creation directly from a deal',
            'Expected close date tracking & win/loss conversion analytics',
        ],
        howItWorks: [
            {
                title: 'Open a deal with value & close date',
                detail: 'Attach a contact/company, set expected deal value, and place it in the right stage.',
            },
            {
                title: 'Advance stages & attach quotes',
                detail: 'Drag cards across Kanban columns as discovery and proposals progress.',
            },
            {
                title: 'Close Won & hand off to delivery',
                detail: 'Mark as Won to update dashboard win-rate KPIs and spin up an invoice or project.',
            },
        ],
        proTip: 'Set your stale-deal threshold (e.g., 14 days) so deals without recent activity stand out immediately.',
        connectedModules: ['contacts', 'companies', 'quotes', 'projects', 'ai_insights'],
    },
    {
        key: 'properties',
        name: 'Real Estate Properties',
        suite: 'crm',
        suiteLabel: 'CRM, Accounts & Real Estate',
        icon: Home,
        accentClass: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
        href: '/properties',
        planGateKey: 'properties',
        tagline: 'End-to-end property listings for sale, rent, and lease with viewings, offers, and maintenance.',
        overview:
            'Purpose-built for brokerages, developers, and property managers. Manage residential or commercial units, photo galleries, owner records, buyer offers, tenancy agreements, lease renewals, and maintenance requests.',
        bestFor: ['Real Estate Brokerages', 'Property Managers', 'Leasing Teams'],
        keyFeatures: [
            'Dedicated views for Sale, Rent, Lease, Occupied, and Available units',
            'Owner records, buyer/tenant offers, commission rates, and permit numbers',
            'Lease agreement tracking with automated renewal reminder windows',
            'Property viewings scheduler, photo gallery, and maintenance work orders',
        ],
        howItWorks: [
            {
                title: 'List units & upload media',
                detail: 'Add property specs, pricing, listing type (Sale/Rent/Lease), amenities, and gallery photos.',
            },
            {
                title: 'Book viewings & log offers',
                detail: 'Schedule prospect tours and capture purchase or rental offers directly on the listing.',
            },
            {
                title: 'Convert to Deal or Lease Agreement',
                detail: 'Generate a CRM Deal in one click or track active tenancy payments, renewals, and maintenance.',
            },
        ],
        proTip: 'If you are not in real estate, you can disable Properties to keep your left sidebar ultra-clean!',
        connectedModules: ['contacts', 'deals', 'contracts', 'invoices', 'calendar'],
    },

    // ==================== 2. SALES & BILLING ====================
    {
        key: 'products',
        name: 'Products & Services Catalog',
        suite: 'sales',
        suiteLabel: 'Sales, Quotes & Billing',
        icon: Package,
        accentClass: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
        href: '/products',
        tagline: 'Reusable SKU & service catalog for fast, accurate line items on quotes and invoices.',
        overview:
            'Standardize your pricing, SKUs, service packages, hourly rates, and descriptions so anyone on your team can assemble accurate quotes and invoices in seconds without manual typing.',
        bestFor: ['Standardized Pricing', 'SaaS Tiers', 'Service Packages'],
        keyFeatures: [
            'Products & service items with SKU, category, unit type, and default price',
            'Instant picker inside Quotes, Invoices, and Subscriptions',
            'Multi-currency unit pricing and tax-ready descriptions',
            'Consistent naming across sales proposals and financial reports',
        ],
        howItWorks: [
            {
                title: 'Add your core offerings',
                detail: 'Enter your products, retainers, or hourly services with default prices and units.',
            },
            {
                title: 'Insert into Quotes & Invoices',
                detail: 'Select catalog items from the dropdown when drafting a quote or invoice.',
            },
            {
                title: 'Adjust quantities & discounts',
                detail: 'Override quantity, discount, or tax per client without altering the master catalog.',
            },
        ],
        proTip: 'Add your top 5 services right after onboarding to cut quote creation time by 80%.',
        connectedModules: ['quotes', 'invoices', 'subscriptions', 'deals'],
    },
    {
        key: 'quotes',
        name: 'Quotes & Proposals',
        suite: 'sales',
        suiteLabel: 'Sales, Quotes & Billing',
        icon: ClipboardList,
        accentClass: 'bg-teal-500/10 text-teal-600 dark:text-teal-400',
        href: '/quotes',
        planGateKey: 'quotes',
        tagline: 'Executive A4 proposals with client approval links and 1-click invoice conversion.',
        overview:
            'Create polished, print-ready A4 quotations linked to deals and companies. Share them via Client Portal or PDF, track expiry dates, and automatically convert accepted quotes into invoices.',
        bestFor: ['B2B Proposals', 'Custom Estimates', 'Agency Scopes'],
        keyFeatures: [
            '14+ executive A4 document themes with logo, QR code, and signature blocks',
            'Line-item taxes, discounts, validity windows, and custom terms',
            'Client Portal online review & 1-click Quote Acceptance',
            'Automatic or manual conversion of Accepted Quotes into Invoices',
        ],
        howItWorks: [
            {
                title: 'Draft quote from a Deal or Contact',
                detail: 'Pull line items from your Product Catalog and set validity days (e.g., 30 days).',
            },
            {
                title: 'Send branded PDF or portal link',
                detail: 'Preview the A4 layout, download PDF, or share with your customer for approval.',
            },
            {
                title: 'Convert to Invoice on acceptance',
                detail: 'Once accepted, ModrixCRM generates the matching invoice with zero re-entry.',
            },
        ],
        proTip: 'Customize your A4 template style and accent color in Module Setup → Sales & Documents.',
        connectedModules: ['deals', 'products', 'invoices', 'client_portals'],
    },
    {
        key: 'invoices',
        name: 'Invoices & Payments',
        suite: 'sales',
        suiteLabel: 'Sales, Quotes & Billing',
        icon: Receipt,
        accentClass: 'bg-green-500/10 text-green-600 dark:text-green-400',
        href: '/invoices',
        planGateKey: 'invoices',
        tagline: 'Professional A4 invoicing, online payment gateways, partial payments, and aging tracking.',
        overview:
            'Bill clients with tax-compliant A4 invoices, track Paid/Partial/Overdue statuses, record bank transfers or online gateway payments, and maintain clean accounts receivable.',
        bestFor: ['Client Billing', 'Tax/VAT Compliance', 'Cashflow Tracking'],
        keyFeatures: [
            'Customizable invoice numbering (INV-), payment terms, and VAT/tax presets',
            'Partial payment logging, payment receipts, and overdue reminders',
            'Optional Paid Invoice Locking for strict accounting governance',
            'Bank IBAN/SWIFT details, QR codes, and online payment integration',
        ],
        howItWorks: [
            {
                title: 'Create or convert an invoice',
                detail: 'Generate from an accepted quote, billable project, subscription, or from scratch.',
            },
            {
                title: 'Share & collect payment',
                detail: 'Send the A4 invoice or let clients view and pay via their Client Portal.',
            },
            {
                title: 'Record full or partial payments',
                detail: 'Log payments as they arrive and monitor collected revenue on your Dashboard.',
            },
        ],
        proTip: 'Configure your default currency, tax rate, and payment terms in Step 3 so every invoice starts pre-filled.',
        connectedModules: ['quotes', 'products', 'credit_notes', 'subscriptions', 'projects'],
    },
    {
        key: 'credit_notes',
        name: 'Credit Notes',
        suite: 'sales',
        suiteLabel: 'Sales, Quotes & Billing',
        icon: FileMinus,
        accentClass: 'bg-rose-500/10 text-rose-600 dark:text-rose-400',
        href: '/credit-notes',
        tagline: 'Compliant invoice adjustments, refunds, and customer balance credits.',
        overview:
            'Issue numbered credit notes (CN-) against existing invoices whenever scope changes, returns occur, or billing adjustments are needed—without deleting audited invoice history.',
        bestFor: ['Accounting Compliance', 'Refunds & Adjustments'],
        keyFeatures: [
            'Numbered credit memos linked directly to customer accounts and invoices',
            'Matching A4 document formatting with tax reversal calculations',
            'Tracks open vs. applied credit balances cleanly',
            'Preserves full audit trail on issued invoices',
        ],
        howItWorks: [
            {
                title: 'Select customer & reference invoice',
                detail: 'Create a credit note referencing the original invoice and reason for adjustment.',
            },
            {
                title: 'Specify credited line items',
                detail: 'Enter the credited amount and applicable tax rate.',
            },
            {
                title: 'Apply to balance or refund',
                detail: 'Offset future/open invoices or mark refunded for clean financial reporting.',
            },
        ],
        proTip: 'Enable "Lock Paid Invoices" + Credit Notes together for audit-grade bookkeeping.',
        connectedModules: ['invoices', 'companies', 'reports'],
    },
    {
        key: 'expenses',
        name: 'Expenses & Outflows',
        suite: 'sales',
        suiteLabel: 'Sales, Quotes & Billing',
        icon: Wallet,
        accentClass: 'bg-orange-500/10 text-orange-600 dark:text-orange-400',
        href: '/expenses',
        tagline: 'Track company costs, vendor spend, and billable project expenses.',
        overview:
            'Record operational and project-related expenses across customizable categories (Software, Cloud, Travel, Contractors, Ads) so you know true net margin alongside top-line revenue.',
        bestFor: ['Margin Visibility', 'Rebillable Client Costs', 'Spend Control'],
        keyFeatures: [
            'Customizable expense categories and vendor/receipt notes',
            'Link expenses to specific client accounts or delivery projects',
            'Track billable vs. internal overhead costs',
            'Feeds profit & spend visibility inside Reports and Project Finance',
        ],
        howItWorks: [
            {
                title: 'Log an expense',
                detail: 'Enter amount, date, category, and optional client/project association.',
            },
            {
                title: 'Flag billable client costs',
                detail: 'Attach project-related spend so project profitability stays accurate in real time.',
            },
            {
                title: 'Analyze spend by category',
                detail: 'Review monthly expense breakdowns alongside invoice collections.',
            },
        ],
        proTip: 'Link contractor or ad spend directly to a Project to monitor real-time profit margin in the Project Command Center.',
        connectedModules: ['projects', 'invoices', 'reports'],
    },
    {
        key: 'subscriptions',
        name: 'Recurring Subscriptions',
        suite: 'sales',
        suiteLabel: 'Sales, Quotes & Billing',
        icon: Repeat,
        accentClass: 'bg-purple-500/10 text-purple-600 dark:text-purple-400',
        href: '/subscriptions',
        planGateKey: 'subscriptions',
        tagline: 'Manage monthly/annual retainers, SaaS plans, MRR/ARR, and recurring billing cycles.',
        overview:
            'Automate predictable recurring revenue. Track active, paused, and cancelled client subscriptions, next billing dates, billing intervals, and Monthly Recurring Revenue (MRR).',
        bestFor: ['SaaS Businesses', 'Monthly Agency Retainers', 'Maintenance Plans'],
        keyFeatures: [
            'Monthly, quarterly, and yearly billing cycle tracking',
            'Live MRR / ARR metrics and upcoming renewal schedules',
            'Generate recurring invoices directly from active subscriptions',
            'Linked to Companies, Contacts, and Product Catalog plans',
        ],
        howItWorks: [
            {
                title: 'Create a recurring plan',
                detail: 'Choose the client, billing interval, start date, and recurring amount.',
            },
            {
                title: 'Monitor renewals & MRR',
                detail: 'Track active retainers and upcoming billing dates in one dashboard.',
            },
            {
                title: 'Issue cycle invoices',
                detail: 'Generate cycle invoices seamlessly and keep retention metrics up to date.',
            },
        ],
        proTip: 'Great for agency retainers, hosting plans, and annual support contracts.',
        connectedModules: ['invoices', 'products', 'companies', 'contracts'],
    },
    {
        key: 'contracts',
        name: 'Contracts & Agreements',
        suite: 'sales',
        suiteLabel: 'Sales, Quotes & Billing',
        icon: FileSignature,
        accentClass: 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400',
        href: '/contracts',
        planGateKey: 'contracts',
        tagline: 'MSAs, Statements of Work, NDAs, renewal tracking, and digital client sign-off.',
        overview:
            'Draft, send, and manage formal client agreements—from Master Services Agreements and SOWs to NDAs and retainers—with contract values, start/end dates, and auto-renewal flags.',
        bestFor: ['Legal & SOW Sign-off', 'Annual Retainers', 'Enterprise Deals'],
        keyFeatures: [
            'Configurable contract types (MSA, SOW, NDA, Retainer, Order Form)',
            'Start/expiration dates, contract value, and auto-renewal tracking',
            'Client Portal visibility and digital signature workflow',
            'Direct linkage to Companies, Deals, and Projects',
        ],
        howItWorks: [
            {
                title: 'Draft agreement from template type',
                detail: 'Set contract title, client, term length (e.g., 12 months), value, and clauses.',
            },
            {
                title: 'Send for client review & signature',
                detail: 'Share with the client stakeholder and track Draft → Sent → Active status.',
            },
            {
                title: 'Stay ahead of expirations',
                detail: 'Monitor upcoming renewals before agreements lapse.',
            },
        ],
        proTip: 'Link every signed SOW to its Delivery Project so scope governance is always one click away.',
        connectedModules: ['companies', 'deals', 'projects', 'client_portals'],
    },
    {
        key: 'goals',
        name: 'Goals & Quotas',
        suite: 'sales',
        suiteLabel: 'Sales, Quotes & Billing',
        icon: Target,
        accentClass: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
        href: '/goals',
        tagline: 'Revenue quotas, deal-won targets, and team KPI progress bars.',
        overview:
            'Set measurable monthly, quarterly, or annual targets for revenue, closed deals, new leads, or completed tasks—and watch live attainment percentages update automatically.',
        bestFor: ['Sales Quotas', 'OKRs & Team Alignment'],
        keyFeatures: [
            'Workspace-wide or individual rep targets across key CRM metrics',
            'Real-time attainment progress bars and pacing indicators',
            'Monthly, quarterly, and custom date-range goal windows',
            'Motivates reps alongside Sales Playbooks and Reports',
        ],
        howItWorks: [
            {
                title: 'Define target metric & period',
                detail: 'Choose revenue, deals won, or lead creation goals and set the target number.',
            },
            {
                title: 'Assign to team or individual',
                detail: 'Track company-wide OKRs or per-owner quotas.',
            },
            {
                title: 'Review attainment live',
                detail: 'As deals close and invoices are paid, goal progress updates automatically.',
            },
        ],
        proTip: 'Start by creating one quarterly Revenue Goal so your whole team shares a clear north star.',
        connectedModules: ['deals', 'invoices', 'playbooks', 'reports'],
    },

    // ==================== 3. DELIVERY, SUPPORT & COLLABORATION ====================
    {
        key: 'projects',
        name: 'Projects & PMO',
        suite: 'delivery',
        suiteLabel: 'Projects, Support & Collaboration',
        icon: FolderKanban,
        accentClass: 'bg-violet-500/10 text-violet-600 dark:text-violet-400',
        href: '/projects',
        planGateKey: 'projects',
        tagline: 'Full PMO workspace with Health Engine, Gantt, milestones, timesheets, risks, and finance.',
        overview:
            'Turn won deals into structured client or internal projects. Track composite project health, milestones, Gantt timelines, logged hours, budgets, risks, issues, change requests, and meetings.',
        bestFor: ['Client Onboarding', 'Agencies', 'Implementation Teams'],
        keyFeatures: [
            'Collapsible Project Health Engine with budget, margin, hours, and CSAT KPIs',
            'Overview, Tasks, Gantt, Calendar, Milestones, Time Tracking, Risks, Issues & Meetings tabs',
            'Flexible billing modes (Project Hours, Fixed Cost, Task Hours) & hourly rates',
            'Optional auto-created kickoff milestones on every new project',
        ],
        howItWorks: [
            {
                title: 'Launch project with milestones',
                detail: 'Create a project linked to a client/deal, set budget & billing mode, and add phases.',
            },
            {
                title: 'Assign tasks & log billable hours',
                detail: 'Collaborate across Kanban/Gantt views, log time entries, and track risks/meetings.',
            },
            {
                title: 'Share progress & bill client',
                detail: 'Expose selected milestones/tasks in the Client Portal and invoice billable work.',
            },
        ],
        proTip: 'Enable "Auto-create Default Milestones" in Step 3 to standardize Discovery → Implementation → Go-Live.',
        connectedModules: ['tasks', 'client_portals', 'invoices', 'deals', 'media'],
    },
    {
        key: 'tasks',
        name: 'Tasks & To-Dos',
        suite: 'delivery',
        suiteLabel: 'Projects, Support & Collaboration',
        icon: CheckSquare,
        accentClass: 'bg-blue-500/10 text-blue-600 dark:text-blue-400',
        href: '/tasks',
        planGateKey: 'tasks',
        coreEssential: true,
        tagline: 'Kanban & list task management with subtasks, priorities, due dates, and time logs.',
        overview:
            'Keep every follow-up and deliverable on track. Tasks can belong to a Project, Deal, or Contact—or act as personal reminders accessible from the persistent bottom To-Do bar.',
        bestFor: ['Every Workspace', 'Follow-ups', 'Sprint Execution'],
        keyFeatures: [
            'Backlog → To Do → In Progress → Review → Done workflow boards',
            'Subtasks, priority badges (Low to Urgent), assignees, and due-date alerts',
            'Estimated vs. logged hours tracking for accurate utilization',
            'Quick-access To-Do drawer across the entire workspace',
        ],
        howItWorks: [
            {
                title: 'Create tasks anywhere',
                detail: 'Add follow-up tasks from Contacts, Deals, Projects, or the My Tasks hub.',
            },
            {
                title: 'Prioritize & break into subtasks',
                detail: 'Set Urgent/High priority, due dates, and checklist subtasks.',
            },
            {
                title: 'Complete & auto-advance milestones',
                detail: 'Check off tasks to update project completion percentages automatically.',
            },
        ],
        proTip: 'Link sales follow-up tasks to Deals so nothing slips through the cracks between calls.',
        connectedModules: ['projects', 'deals', 'contacts', 'calendar'],
    },
    {
        key: 'media',
        name: 'Media Library & Files',
        suite: 'delivery',
        suiteLabel: 'Projects, Support & Collaboration',
        icon: FolderOpen,
        accentClass: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
        href: '/media',
        tagline: 'Centralized workspace asset manager for images, brand kits, PDFs, and deliverables.',
        overview:
            'Store, organize, preview, and reuse brand assets, marketing images, proposal attachments, and project deliverables in one secure workspace repository.',
        bestFor: ['Brand Assets', 'Page Builder Images', 'Project Files'],
        keyFeatures: [
            'Drag-and-drop multi-file uploads with instant image previews',
            'Folder/tag organization and fast filename search',
            'Reusable across Website Page Builder, Landing Pages, and Email Templates',
            'Shareable deliverables for Projects and Client Portals',
        ],
        howItWorks: [
            {
                title: 'Upload logos, photos & PDFs',
                detail: 'Drop your brand assets and documents into the Media Library.',
            },
            {
                title: 'Organize & copy asset URLs',
                detail: 'Preview dimensions, file sizes, and copy clean links in one click.',
            },
            {
                title: 'Reuse in Page Builder & Projects',
                detail: 'Insert hosted visuals into marketing pages, emails, and client deliverables.',
            },
        ],
        proTip: 'Upload your company logo and hero visuals first so Page Builder and PDF templates look sharp.',
        connectedModules: ['page_builder', 'landing_pages', 'projects', 'email_marketing'],
    },
    {
        key: 'calendar',
        name: 'Calendar & Meetings',
        suite: 'delivery',
        suiteLabel: 'Projects, Support & Collaboration',
        icon: CalendarDays,
        accentClass: 'bg-sky-500/10 text-sky-600 dark:text-sky-400',
        href: '/calendar',
        coreEssential: true,
        tagline: 'Unified schedule for meetings, calls, task deadlines, Google/Outlook sync, and Zoom/Meet/Teams.',
        overview:
            'See all customer meetings, property viewings, task deadlines, and synced external calendar events in one place—with built-in Zoom, Google Meet, and Microsoft Teams video link generation.',
        bestFor: ['Every Workspace', 'Demo Scheduling', 'Deadline Visibility'],
        keyFeatures: [
            'Month, week, and agenda views combining events and CRM deadlines',
            'Two-way Google Calendar & Microsoft Outlook sync support',
            'Online video meeting links (Zoom, Google Meet, Microsoft Teams)',
            'Link events directly to Contacts, Deals, and Projects',
        ],
        howItWorks: [
            {
                title: 'Schedule meetings & calls',
                detail: 'Click any date/time to book an event and attach relevant CRM contacts or deals.',
            },
            {
                title: 'Connect Google/Outlook & video',
                detail: 'Link your external calendar in Setup → Integrations for automatic sync.',
            },
            {
                title: 'Get reminders before calls',
                detail: 'Receive workspace notifications ahead of upcoming client meetings.',
            },
        ],
        proTip: 'Connect Google or Outlook Calendar in Setup → Integrations so external meetings appear automatically.',
        connectedModules: ['contacts', 'deals', 'tasks', 'projects'],
    },
    {
        key: 'tickets',
        name: 'Helpdesk & Support Tickets',
        suite: 'delivery',
        suiteLabel: 'Projects, Support & Collaboration',
        icon: LifeBuoy,
        accentClass: 'bg-cyan-500/10 text-cyan-600 dark:text-cyan-400',
        href: '/tickets',
        tagline: 'Customer support desk with departments, priority SLA timers, and predefined replies.',
        overview:
            'Deliver fast, accountable customer support. Route tickets by department, track response/resolution SLA deadlines by priority, use 1-click canned responses, and let customers submit tickets from their Client Portal.',
        bestFor: ['Customer Support', 'IT/Technical Helpdesk', 'Post-Sale Success'],
        keyFeatures: [
            'Numbered tickets (TKT-) with Low/Medium/High/Urgent SLA hour targets',
            'Support departments, internal agent notes, and predefined reply templates',
            'Resolution summaries & automatic closure of resolved tickets after X days',
            'Linked directly to Contacts, Companies, and Client Portals',
        ],
        howItWorks: [
            {
                title: 'Receive or log a ticket',
                detail: 'Tickets arrive via Client Portal, support workflows, or manual agent creation.',
            },
            {
                title: 'Triage, assign & reply fast',
                detail: 'Assign an owner, monitor SLA countdowns, and insert predefined replies.',
            },
            {
                title: 'Resolve & capture summary',
                detail: 'Mark Resolved with a clear resolution note and auto-close after confirmation.',
            },
        ],
        proTip: 'Turn on "Auto-assign SLA targets" in Step 3 if you want strict Urgent (4h) and High (8h) countdowns.',
        connectedModules: ['contacts', 'companies', 'client_portals', 'collaboration'],
    },
    {
        key: 'client_portals',
        name: 'Client Portals',
        suite: 'delivery',
        suiteLabel: 'Projects, Support & Collaboration',
        icon: Globe,
        accentClass: 'bg-teal-500/10 text-teal-600 dark:text-teal-400',
        href: '/client_portals' === '/client_portals' ? '/client-portals' : '/client-portals',
        planGateKey: 'client_portal',
        tagline: 'Branded self-service hub where clients view projects, approve quotes, pay invoices, and open tickets.',
        overview:
            'Give every client a secure, branded portal experience without adding paid internal seats. Clients can check project milestones, download shared files, accept quotes, view invoices, and request support.',
        bestFor: ['Agencies', 'B2B Service Providers', 'Client Transparency'],
        keyFeatures: [
            'Secure token/magic-link portal per Company account',
            'Granular visibility switches for tasks, milestones, files, quotes, and tickets',
            'Online quote acceptance and invoice status transparency',
            'Reduces "status update" emails for account managers',
        ],
        howItWorks: [
            {
                title: 'Enable portal for a Company',
                detail: 'Open Client Portals and activate access for a client organization.',
            },
            {
                title: 'Choose what clients can see',
                detail: 'Control whether tasks, milestones, files, quote approvals, and tickets are visible.',
            },
            {
                title: 'Share the branded portal URL',
                detail: 'Send the portal link to your client for 24/7 self-service visibility.',
            },
        ],
        proTip: 'You can fine-tune exactly which tabs clients see (tasks, milestones, files, tickets) in Step 3.',
        connectedModules: ['companies', 'projects', 'quotes', 'invoices', 'tickets'],
    },
    {
        key: 'collaboration',
        name: 'Live Chat, WhatsApp & Team Chat',
        suite: 'delivery',
        suiteLabel: 'Projects, Support & Collaboration',
        icon: MessageSquare,
        accentClass: 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400',
        href: '/livechat',
        tagline: 'Omnichannel website Live Chat, AI/rule chatbots, knowledge base, WhatsApp client chat, and Team Channels.',
        overview:
            'Consolidate internal and external real-time messaging in one suite: engage live website visitors, run automated chatbots, maintain a searchable Knowledge Base, message clients on WhatsApp, and collaborate in Slack-style Team Channels & DMs.',
        bestFor: ['Live Website Support', 'WhatsApp Sales', 'Remote Team Chat'],
        keyFeatures: [
            'Embeddable Website Live Chat widget with real-time visitor tracking',
            'Team Public/Private Channels, Direct Messages, reactions, pins & file sharing',
            'WhatsApp Client Chat mode linked to CRM contacts',
            'Knowledge Base scanner, canned responses, and chatbot automations',
        ],
        howItWorks: [
            {
                title: 'Set up Team Channels & Live Chat',
                detail: 'Create channels for #sales or #delivery and configure your website chat widget.',
            },
            {
                title: 'Reply to visitors & WhatsApp leads',
                detail: 'Handle incoming customer chats using canned responses and CRM context.',
            },
            {
                title: 'Automate FAQs with Knowledge Base',
                detail: 'Publish help articles and chatbot flows to deflect repetitive questions 24/7.',
            },
        ],
        proTip: 'Use Team Channels alongside @mentions to discuss deals and tickets without leaving ModrixCRM.',
        connectedModules: ['contacts', 'tickets', 'projects', 'automations'],
    },

    // ==================== 4. WEBSITES, FUNNELS & MARKETING ====================
    {
        key: 'page_builder',
        name: 'Website Page Builder',
        suite: 'websites_marketing',
        suiteLabel: 'Websites, Funnels & Marketing',
        icon: LayoutTemplate,
        accentClass: 'bg-violet-500/10 text-violet-600 dark:text-violet-400',
        href: '/page-builder',
        planGateKey: 'page_builder',
        tagline: 'Interactive WYSIWYG multi-block studio with AI page generation, theme tokens, SEO, and custom domains.',
        overview:
            'Design full marketing websites, SaaS product pages, pricing pages, and portfolios visually. Click any heading, paragraph, or button right on the live canvas to edit text, customize colors/fonts/spacing in the right inspector, or generate pages with AI.',
        bestFor: ['Company Websites', 'Product Launch Pages', 'Custom Domains'],
        keyFeatures: [
            '30+ ready-made responsive blocks (Heroes, Bento Grids, Pricing, Testimonials, FAQs, Forms)',
            'True 1:1 live WYSIWYG canvas editing with desktop/tablet/mobile viewport preview',
            'AI Page Generator, global brand typography/palette tokens, and SEO meta controls',
            'Publish to workspace URLs or connect your own custom domain',
        ],
        howItWorks: [
            {
                title: 'Pick a template or generate with AI',
                detail: 'Start from a curated page template, blank canvas, or describe your page to AI.',
            },
            {
                title: 'Customize blocks & brand colors live',
                detail: 'Drag blocks from the left library, click text on canvas to edit, and style surfaces on the right.',
            },
            {
                title: 'Publish live & capture leads',
                detail: 'Hit Publish Live to launch instantly and route embedded form submissions into CRM.',
            },
        ],
        proTip: 'Both the left Ready Blocks panel and right Inspector can collapse whenever you want a full-width design canvas!',
        connectedModules: ['landing_pages', 'lead_forms', 'media', 'contacts'],
    },
    {
        key: 'landing_pages',
        name: 'Landing Pages',
        suite: 'websites_marketing',
        suiteLabel: 'Websites, Funnels & Marketing',
        icon: Globe,
        accentClass: 'bg-blue-500/10 text-blue-600 dark:text-blue-400',
        href: '/landing-pages',
        planGateKey: 'landing_pages',
        tagline: 'Fast campaign landing pages with conversion tracking and embedded lead capture.',
        overview:
            'Spin up focused campaign landing pages for webinars, paid ads, product offers, or lead magnets—complete with view counts, conversion rates, and direct CRM lead form integration.',
        bestFor: ['Ad Campaigns', 'Webinars & Offers', 'Lead Magnets'],
        keyFeatures: [
            'Fast campaign-ready landing page templates and custom slugs',
            'Built-in lead form embedding for zero-code lead capture',
            'Page visit & conversion tracking metrics',
            'Seamless handoff to Page Builder Studio for deep block customization',
        ],
        howItWorks: [
            {
                title: 'Create a campaign page',
                detail: 'Set your headline, offer copy, call-to-action, and linked Lead Form.',
            },
            {
                title: 'Publish & share campaign URL',
                detail: 'Use the public URL in your email broadcasts, social posts, or paid ads.',
            },
            {
                title: 'Track views & conversions',
                detail: 'Measure visitor-to-lead conversion rates directly inside ModrixCRM.',
            },
        ],
        proTip: 'Pair every Google/Meta Ad campaign with a dedicated Landing Page for higher conversion rates.',
        connectedModules: ['page_builder', 'lead_forms', 'ads', 'contacts'],
    },
    {
        key: 'lead_forms',
        name: 'Web-to-Lead Forms',
        suite: 'websites_marketing',
        suiteLabel: 'Websites, Funnels & Marketing',
        icon: ClipboardList,
        accentClass: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
        href: '/lead-forms',
        tagline: 'Customizable public & embeddable forms that create Contacts and Deals automatically.',
        overview:
            'Build branded inquiry, demo request, or quote forms with custom fields, 5 modern design templates, automatic rep assignment, instant notifications, and optional Deal creation.',
        bestFor: ['Inbound Inquiries', 'Demo Requests', 'Website Embeds'],
        keyFeatures: [
            '5 hosted design themes (Classic, Split Hero, Dark Modern, Minimal, Gradient Glass)',
            'Shareable standalone link, iframe embed snippet, and Page Builder integration',
            'Auto-assign owner, set default lead status, and optionally open a Deal',
            'Tracks form impressions, submissions, and conversion rate',
        ],
        howItWorks: [
            {
                title: 'Configure fields & design theme',
                detail: 'Choose which fields to collect (Name, Email, Phone, Company, Message) and pick a visual style.',
            },
            {
                title: 'Set routing & Deal rules',
                detail: 'Assign an owner to notify and choose whether submissions open a pipeline Deal.',
            },
            {
                title: 'Share link or embed on your site',
                detail: 'Drop into Page Builder or any external website via iframe/link.',
            },
        ],
        proTip: 'Enable "Auto-create Deal on submission" for high-intent "Book a Demo" or "Request Quote" forms.',
        connectedModules: ['contacts', 'deals', 'page_builder', 'landing_pages', 'automations'],
    },
    {
        key: 'email_marketing',
        name: 'Email Campaigns',
        suite: 'websites_marketing',
        suiteLabel: 'Websites, Funnels & Marketing',
        icon: Megaphone,
        accentClass: 'bg-pink-500/10 text-pink-600 dark:text-pink-400',
        href: '/email-marketing',
        tagline: 'Targeted newsletters, product announcements, and segment broadcasts with engagement metrics.',
        overview:
            'Design and send targeted email broadcasts to specific CRM segments or contact lists, schedule delivery windows, and monitor sent, open, and click performance.',
        bestFor: ['Newsletters', 'Product Releases', 'Promotional Broadcasts'],
        keyFeatures: [
            'Send to all contacts or precision-filtered Audience Segments',
            'Personalization merge variables and reusable HTML/rich templates',
            'Draft, schedule, or send immediately with delivery metrics',
            'Keeps marketing engagement connected to CRM contact records',
        ],
        howItWorks: [
            {
                title: 'Select your target segment',
                detail: 'Pick an existing Segment (e.g., Qualified Prospects or VIP Customers).',
            },
            {
                title: 'Compose or load a template',
                detail: 'Write compelling subject & body copy or load from Email Templates.',
            },
            {
                title: 'Schedule & review engagement',
                detail: 'Send now or schedule for peak hours, then monitor open and click rates.',
            },
        ],
        proTip: 'Segment your list first instead of blasting everyone—targeted campaigns get 2–3x higher engagement.',
        connectedModules: ['email_templates', 'segments', 'contacts', 'landing_pages'],
    },
    {
        key: 'email_templates',
        name: 'Email Templates',
        suite: 'websites_marketing',
        suiteLabel: 'Websites, Funnels & Marketing',
        icon: Mail,
        accentClass: 'bg-rose-500/10 text-rose-600 dark:text-rose-400',
        href: '/email-templates',
        tagline: 'Reusable personalized email layouts with dynamic merge tags for sales, support, and campaigns.',
        overview:
            'Build a shared library of high-performing email templates with dynamic variables (like contact name, company, or deal title) for 1:1 outreach, automated sequences, and broadcasts.',
        bestFor: ['Sales Outreach', 'Onboarding Emails', 'Brand Consistency'],
        keyFeatures: [
            'Dynamic merge fields ({{contact_name}}, {{company_name}}, etc.)',
            'Categorized templates for Sales, Follow-Up, Support, and Billing',
            'Reusable inside Sequences, Automations, and Email Campaigns',
            'Consistent voice and formatting across your whole team',
        ],
        howItWorks: [
            {
                title: 'Create reusable templates',
                detail: 'Draft subject lines and body copy with dynamic personalization placeholders.',
            },
            {
                title: 'Organize by category',
                detail: 'Tag templates for outbound prospecting, demo follow-up, or onboarding.',
            },
            {
                title: 'Insert in 1 click',
                detail: 'Load into Sequences, Campaigns, or contact outreach without rewriting.',
            },
        ],
        proTip: 'Create 3 core templates first: Intro Follow-Up, Proposal Sent, and Welcome Onboarding.',
        connectedModules: ['email_marketing', 'sequences', 'contacts', 'automations'],
    },
    {
        key: 'segments',
        name: 'Audience Segments',
        suite: 'websites_marketing',
        suiteLabel: 'Websites, Funnels & Marketing',
        icon: Filter,
        accentClass: 'bg-fuchsia-500/10 text-fuchsia-600 dark:text-fuchsia-400',
        href: '/segments',
        tagline: 'Dynamic rule-based contact lists filtered by lead status, score, source, tags, or company.',
        overview:
            'Build smart, self-updating audience lists based on CRM criteria (e.g., "Lead Score > 70 & Source = Website" or "Active Enterprise Customers") to power laser-focused campaigns and outreach.',
        bestFor: ['Targeted Marketing', 'Lead Prioritization', 'VIP Lists'],
        keyFeatures: [
            'Multi-condition filter rules across Contact and Company attributes',
            'Dynamic membership that updates automatically as records change',
            'Instant live preview of matching contacts and audience count',
            'Direct audience source for Email Campaigns and Sequences',
        ],
        howItWorks: [
            {
                title: 'Define filter conditions',
                detail: 'Filter by lead status, lead score, source, industry, or location.',
            },
            {
                title: 'Preview matching contacts',
                detail: 'Verify the live count and sample contacts matched by your rules.',
            },
            {
                title: 'Target in campaigns',
                detail: 'Select the saved segment when launching Email Campaigns or outbound plays.',
            },
        ],
        proTip: 'Create a "High-Intent Uncontacted Leads" segment so reps always know who to call first.',
        connectedModules: ['contacts', 'email_marketing', 'sequences', 'companies'],
    },
    {
        key: 'ads',
        name: 'Ads Manager & ROI',
        suite: 'websites_marketing',
        suiteLabel: 'Websites, Funnels & Marketing',
        icon: MousePointerClick,
        accentClass: 'bg-orange-500/10 text-orange-600 dark:text-orange-400',
        href: '/ads',
        tagline: 'Track paid campaigns across Google, Meta, LinkedIn, and TikTok with CPL & ROAS metrics.',
        overview:
            'Monitor paid acquisition budgets, impressions, clicks, captured leads, Cost Per Lead (CPL), and Return on Ad Spend (ROAS) right alongside the CRM pipeline those ads generate.',
        bestFor: ['Paid Acquisition', 'Performance Marketing', 'Agency Reporting'],
        keyFeatures: [
            'Multi-channel campaign tracking (Google Ads, Meta, LinkedIn, TikTok, X)',
            'Automatic CTR, CPC, Cost-per-Lead (CPL), and ROI calculations',
            'Budget vs. actual spend pacing across active and paused campaigns',
            'Connects top-of-funnel ad spend to downstream CRM conversions',
        ],
        howItWorks: [
            {
                title: 'Log or connect ad campaigns',
                detail: 'Add campaigns with platform, budget, target URL, and spend metrics.',
            },
            {
                title: 'Pair with Landing Pages & Forms',
                detail: 'Route ad traffic to ModrixCRM Landing Pages to capture attributed leads.',
            },
            {
                title: 'Optimize CPL & pipeline ROI',
                detail: 'Compare channels side-by-side to double down on profitable campaigns.',
            },
        ],
        proTip: 'Disable Ads Manager if you rely purely on referrals/outbound—re-enable it anytime when launching paid ads.',
        connectedModules: ['landing_pages', 'lead_forms', 'contacts', 'reports'],
    },

    // ==================== 5. AUTOMATION, AI & OPERATIONS ====================
    {
        key: 'automations',
        name: 'Workflow Automations',
        suite: 'automation_ai',
        suiteLabel: 'Automation, AI & Operations',
        icon: Zap,
        accentClass: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
        href: '/automations',
        planGateKey: 'automations',
        tagline: 'Trigger-and-action rules that assign owners, create tasks, send notifications, and fire webhooks.',
        overview:
            'Eliminate repetitive manual admin work. Build event-driven workflows (e.g., When Lead Created or Deal Stage Changed → Create Follow-Up Task, Update Field, Notify Rep, or Call Webhook).',
        bestFor: ['Zero-Touch Operations', 'SLA Follow-Ups', 'System Webhooks'],
        keyFeatures: [
            'CRM event triggers across Contacts, Leads, Deals, Tasks, Invoices, and Tickets',
            'Condition filters so rules only fire when specific criteria match',
            'Automated task creation, field updates, notifications, and webhooks',
            'Execution counters and active/paused toggle per workflow',
        ],
        howItWorks: [
            {
                title: 'Choose a trigger event',
                detail: 'Pick an event such as "Deal Moved to Proposal" or "New Lead Created".',
            },
            {
                title: 'Add optional filter conditions',
                detail: 'Narrow down by deal value > $10k, lead source, or priority.',
            },
            {
                title: 'Define automated actions',
                detail: 'Automatically create a follow-up task, notify the owner, or trigger an integration.',
            },
        ],
        proTip: 'Start with one simple rule: "When Deal reaches Proposal → Create follow-up task due in 3 days".',
        connectedModules: ['contacts', 'deals', 'tasks', 'tickets', 'sequences'],
    },
    {
        key: 'sequences',
        name: 'Outbound Sequences',
        suite: 'automation_ai',
        suiteLabel: 'Automation, AI & Operations',
        icon: Send,
        accentClass: 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400',
        href: '/sequences',
        tagline: 'Multi-step sales cadences mixing timed emails, call tasks, and LinkedIn touchpoints.',
        overview:
            'Enroll prospects into structured multi-day follow-up cadences (Day 1 Intro Email → Day 3 Call Task → Day 6 Value Case Study) so no warm prospect is forgotten after one touch.',
        bestFor: ['Outbound SDRs', 'Demo Follow-Up', 'Account Nurture'],
        keyFeatures: [
            'Multi-step timeline builder with configurable day delays between steps',
            'Supports email steps, phone call reminders, and manual touch tasks',
            'Contact enrollment tracking with active, completed, and replied states',
            'Works seamlessly with Email Templates and CRM Contacts',
        ],
        howItWorks: [
            {
                title: 'Build your multi-step cadence',
                detail: 'Add 3–5 steps with wait intervals (e.g., Day 1, Day 3, Day 7).',
            },
            {
                title: 'Enroll target leads',
                detail: 'Add new or uncontacted leads into the sequence.',
            },
            {
                title: 'Execute & convert replies',
                detail: 'Follow scheduled steps and convert engaged prospects into pipeline Deals.',
            },
        ],
        proTip: '80% of B2B deals require 5+ touchpoints—a 4-step sequence effortlessly doubles reply rates.',
        connectedModules: ['contacts', 'email_templates', 'deals', 'tasks'],
    },
    {
        key: 'ai_insights',
        name: 'AI Copilot & Insights',
        suite: 'automation_ai',
        suiteLabel: 'Automation, AI & Operations',
        icon: Sparkles,
        accentClass: 'bg-violet-500/10 text-violet-600 dark:text-violet-400',
        href: '/ai/insights',
        coreEssential: true,
        tagline: 'Proactive deal risk alerts, next-best-action recommendations, email drafting, and workspace Q&A.',
        overview:
            'Your built-in AI revenue analyst and assistant. AI Insights surfaces at-risk deals, high-score leads, and overdue bottlenecks, while the global "Ask AI ModrixCRM" Copilot summarizes records and drafts outreach on demand.',
        bestFor: ['Every Workspace', 'Deal Coaching', 'Fast Drafting'],
        keyFeatures: [
            'Proactive AI Insight cards with severity ratings and 1-click actions',
            'Global AI Copilot drawer accessible from the top bar on any page',
            'Automatic AI Deal Scoring and executive account/project summaries',
            'Supports workspace-configured OpenAI, Anthropic, or Gemini providers',
        ],
        howItWorks: [
            {
                title: 'Review proactive insights',
                detail: 'Open AI Insights (or your Dashboard) to spot stalled deals and urgent opportunities.',
            },
            {
                title: 'Click "Ask AI ModrixCRM" anywhere',
                detail: 'Launch the Copilot drawer on any Contact, Deal, or Project for instant summaries.',
            },
            {
                title: 'Draft emails & action plans',
                detail: 'Ask Copilot to write follow-up emails, meeting agendas, or risk mitigations.',
            },
        ],
        proTip: 'Click "Ask AI ModrixCRM" in the top search bar anytime for context-aware help on the current page.',
        connectedModules: ['deals', 'contacts', 'projects', 'reports'],
    },
    {
        key: 'playbooks',
        name: 'Sales Playbooks',
        suite: 'automation_ai',
        suiteLabel: 'Automation, AI & Operations',
        icon: BookOpen,
        accentClass: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
        href: '/playbooks',
        tagline: 'Repeatable discovery checklists, objection-handling scripts, and stage-by-stage winning guides.',
        overview:
            'Turn your best closer’s habits into repeatable checklists and call scripts for the whole team—covering discovery questions, qualification criteria (MEDDIC/BANT), objection responses, and closing steps.',
        bestFor: ['Sales Enablement', 'New Rep Onboarding', 'Consistent Closing'],
        keyFeatures: [
            'Structured step-by-step checklists and talk tracks by deal stage',
            'Objection handling guides and competitive battlecards',
            'Standardizes how every rep qualifies and advances opportunities',
            'Accessible right alongside Revenue Goals under Sales',
        ],
        howItWorks: [
            {
                title: 'Document your winning process',
                detail: 'Create playbooks for Discovery Calls, Enterprise Demos, or Renewal Negotiations.',
            },
            {
                title: 'Add checklist steps & scripts',
                detail: 'Include key qualifying questions and required exit criteria.',
            },
            {
                title: 'Coach & execute consistently',
                detail: 'Reps reference playbooks during live calls and deal reviews.',
            },
        ],
        proTip: 'Document even a 5-bullet Discovery Checklist—new team members ramp up twice as fast.',
        connectedModules: ['deals', 'goals', 'sequences'],
    },
    {
        key: 'reports',
        name: 'Reports & Analytics',
        suite: 'automation_ai',
        suiteLabel: 'Automation, AI & Operations',
        icon: BarChart3,
        accentClass: 'bg-blue-500/10 text-blue-600 dark:text-blue-400',
        href: '/reports',
        coreEssential: true,
        tagline: 'Executive charts for pipeline velocity, revenue collected, conversion funnels, and team output.',
        overview:
            'Gain instant clarity across sales, billing, delivery, and support with interactive charts, date-range comparisons, win/loss breakdowns, revenue trends, and rep leaderboards.',
        bestFor: ['Every Workspace', 'Executive Reviews', 'Board Reporting'],
        keyFeatures: [
            'Sales funnel conversion rates, deal velocity, and stage value breakdowns',
            'Invoiced vs. collected cashflow and expense summaries',
            'Project utilization, task completion, and support ticket metrics',
            'Filterable timeframes and export-ready summaries',
        ],
        howItWorks: [
            {
                title: 'Open Reports hub',
                detail: 'Switch between Sales, Revenue, Delivery, and Activity analytics views.',
            },
            {
                title: 'Filter by period or pipeline',
                detail: 'Compare this month, quarter, or custom date windows.',
            },
            {
                title: 'Spot bottlenecks & coaching wins',
                detail: 'Identify where deals stall and which lead sources generate highest ROI.',
            },
        ],
        proTip: 'Review Pipeline Conversion and Collected Revenue every Monday morning with your team.',
        connectedModules: ['deals', 'invoices', 'projects', 'goals'],
    },
    {
        key: 'custom_fields',
        name: 'Custom Fields',
        suite: 'automation_ai',
        suiteLabel: 'Automation, AI & Operations',
        icon: SlidersHorizontal,
        accentClass: 'bg-slate-500/10 text-slate-600 dark:text-slate-300',
        href: '/custom-fields',
        planGateKey: 'custom_fields',
        tagline: 'Extend Contacts, Companies, Deals, Projects, and Tasks with tailored data fields.',
        overview:
            'Tailor ModrixCRM’s data model to your exact industry without code. Add custom text, number, dropdown, date, or checkbox fields to core records—and mark whether they are required or filterable.',
        bestFor: ['Industry-Specific Data', 'Custom Qualification Fields'],
        keyFeatures: [
            'Supports Text, Number, Select Dropdown, Date, Checkbox, and URL field types',
            'Attach to Contacts, Companies, Deals, Projects, or Tasks',
            'Required-field enforcement and default values',
            'Zero database migrations needed—instant across forms and drawers',
        ],
        howItWorks: [
            {
                title: 'Choose target entity',
                detail: 'Pick whether the field belongs on Contacts, Companies, Deals, or Projects.',
            },
            {
                title: 'Select field type & options',
                detail: 'Configure label, dropdown choices, placeholder, and required toggle.',
            },
            {
                title: 'Capture structured data immediately',
                detail: 'Your new field appears automatically on create/edit forms.',
            },
        ],
        proTip: 'Great for tracking industry-specific IDs like License Numbers, Contract Tier, or Fleet Size.',
        connectedModules: ['contacts', 'companies', 'deals', 'projects'],
    },
    {
        key: 'import',
        name: 'CSV Data Import',
        suite: 'automation_ai',
        suiteLabel: 'Automation, AI & Operations',
        icon: Upload,
        accentClass: 'bg-teal-500/10 text-teal-600 dark:text-teal-400',
        href: '/import',
        coreEssential: true,
        tagline: 'Guided column-mapping wizard to migrate spreadsheets and legacy CRM exports in minutes.',
        overview:
            'Moving from Excel, Google Sheets, HubSpot, Salesforce, or Perfex? Upload your CSV file, map columns visually, preview rows, skip or merge duplicates, and import thousands of records cleanly.',
        bestFor: ['New Workspace Migration', 'Event Lead Lists'],
        keyFeatures: [
            'Visual CSV column mapper with smart header auto-detection',
            'Row validation preview before committing any data',
            'Duplicate email handling so existing contacts stay clean',
            'Fast bulk onboarding for Contacts, Leads, Companies, and Products',
        ],
        howItWorks: [
            {
                title: 'Upload your CSV spreadsheet',
                detail: 'Export contacts or companies as UTF-8 CSV and drop the file into Import.',
            },
            {
                title: 'Map columns & preview',
                detail: 'Match spreadsheet headers to ModrixCRM fields and inspect sample rows.',
            },
            {
                title: 'Run import & start selling',
                detail: 'Import cleanly in seconds with a summary report of created/skipped rows.',
            },
        ],
        proTip: 'Import your existing customer & lead CSV right after finishing onboarding for immediate value!',
        connectedModules: ['contacts', 'companies', 'products', 'segments'],
    },
];

export const ALL_MODULE_KEYS: ModuleKey[] = MODULE_GUIDE_CATALOG.map((m) => m.key);

export const CORE_ESSENTIAL_MODULE_KEYS: ModuleKey[] = MODULE_GUIDE_CATALOG.filter(
    (m) => m.coreEssential,
).map((m) => m.key);

export function getModuleCatalogItem(key: string): ModuleCatalogItem | undefined {
    return MODULE_GUIDE_CATALOG.find((m) => m.key === key);
}

export function computeModulesForBundles(
    selectedBundleIds: string[],
    availableChecker?: (mod: ModuleCatalogItem) => boolean,
): Record<ModuleKey, boolean> {
    const chosen = new Set<ModuleKey>();
    for (const bundleId of selectedBundleIds) {
        const bundle = ONBOARDING_FOCUS_BUNDLES.find((b) => b.id === bundleId);
        if (bundle) {
            for (const mk of bundle.modules) {
                chosen.add(mk);
            }
        }
    }
    // If nothing selected, fall back to core essentials
    if (chosen.size === 0) {
        for (const mk of CORE_ESSENTIAL_MODULE_KEYS) {
            chosen.add(mk);
        }
    }

    const out = {} as Record<ModuleKey, boolean>;
    for (const item of MODULE_GUIDE_CATALOG) {
        const canEnable = availableChecker ? availableChecker(item) : true;
        out[item.key] = canEnable && chosen.has(item.key);
    }
    return out;
}
