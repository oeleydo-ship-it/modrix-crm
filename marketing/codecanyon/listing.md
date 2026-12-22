# Marketplace listing copy (DiginMarket and CodeCanyon)

## Title (84 characters, CodeCanyon limit is 100)

ModrixCRM - SaaS CRM, Invoicing, Projects & Marketing Platform (Laravel + React)

## Short description (about 230 characters)

Multi-tenant SaaS CRM you can sell or run for your own business. It covers contacts, deals, quotes, invoices with online payments, projects, help desk, booking links, live chat, a page builder and AI insights. The 4-step web installer needs no coding.

## Full description

Paste the HTML version (`listing-description.html`) into CodeCanyon. In editors with a toolbar, paste the text below and use H2, H3 and bullet lists.

---

## Run your own CRM SaaS, or manage your own business

ModrixCRM is a complete customer, sales, billing and delivery platform built with Laravel 13, React and Inertia. Install it once and choose how to use it:

- **As a SaaS platform:** your customers sign up, get their own private workspace on a plan you define, invite their team and work on their own subdomain or custom domain. You manage everything from the Super Admin panel.
- **For your own company:** one workspace for your team, with everything from first lead to final invoice in one place.

### Multi-tenant SaaS, built in

- Super Admin panel to manage workspaces, users, plans, branding and platform settings
- Complete data isolation between workspaces
- Free, Pro and Enterprise plans with your own prices, team seat limits, monthly AI credits and module access
- Plan changes controlled by the Super Admin, so customers cannot upgrade themselves without paying
- Workspace subdomains (acme.yourdomain.com) and custom domains, with Cloudflare for SaaS SSL support
- Platform landing page built with the drag-and-drop page builder
- Customer sign-up and onboarding, optional email verification
- Platform audit log, system health, queue monitoring
- Version tracking with one-click updates and full update history

### CRM and sales

- Contacts, companies and leads with activity timeline, files and custom fields
- Drag-and-drop deals pipeline with AI win score
- Real estate module: properties, owners, offers, agreements, payments and maintenance
- Segments, CSV import and duplicate detection
- Products catalog with tax and categories

### Quotes, invoices and payments

- Branded PDF quotes with online acceptance and e-signature
- Invoices with online payment: Stripe, PayPal, Razorpay, Square and bank transfer
- Payment receipts, credit notes and expenses
- Recurring subscriptions with automatic invoicing
- Contracts with templates and e-signature

### Projects and support

- Projects with milestones, budgets and team members
- Tasks with comments, attachments and time tracking
- Help desk tickets with replies, watchers and time entries
- Client portals where customers view quotes, pay invoices and open tickets

### Scheduling and calendar

- Public booking links: guests pick a time in their own time zone
- Zoom, Google Meet and Microsoft Teams meetings
- Google and Outlook calendar and mailbox sync

### Marketing and automation

- Email campaigns with open, click and unsubscribe tracking
- SMS campaigns (Twilio or Vonage) and WhatsApp follow-ups
- Drip sequences and trigger-based workflow automations
- Landing pages with a drag-and-drop page builder and templates
- Embeddable lead forms that create leads automatically
- Meta and Google Ads ROI tracking

### Live chat and team chat

- Website chat widget with departments, business hours and visitor tracking
- Canned responses and knowledge base
- Team channels and direct messages

### AI assistant

- AI insights, summaries, deal scoring and email drafting
- Works with Claude, OpenAI, DeepSeek, Kimi or Gemini, with a platform key or each workspace's own key
- Monthly AI credit limits per plan

### Security and administration

- Role-based access control with custom roles
- Two-factor authentication (TOTP)
- REST API with API keys, and outgoing webhooks
- Audit logs per workspace and platform-wide

### Easy installation

- 4-step web installer: server check, database, migration, Super Admin account
- Detects cPanel, Plesk, CloudPanel, DirectAdmin, CyberPanel, aaPanel, Forge, Ploi and Docker
- Compiled assets and PHP libraries included: no Node.js or Composer needed on your server
- Works on shared hosting and VPS
- Supports MySQL, MariaDB, PostgreSQL and SQLite

### Technology

- Laravel 13 (PHP 8.3+)
- React 19, TypeScript, Inertia.js
- Tailwind CSS
- Responsive design for desktop, tablet and mobile

### Server requirements

- PHP 8.3 or newer with pdo, mbstring, openssl, tokenizer, xml, ctype, json, bcmath, fileinfo and curl
- MySQL 8+, MariaDB 10.6+, PostgreSQL 13+ or SQLite
- Apache with mod_rewrite, LiteSpeed or Nginx
- One cron job

### What you get

- Full application source code
- HTML documentation with step-by-step installation, SaaS setup and module guides
- Guides for cPanel, Plesk, CloudPanel and VPS (Nginx)
- Free updates through your marketplace download

### Support

We help with installation questions and fix reported bugs. Customizations and server administration are not included. Please include your purchase code when you contact support.

### Licensing note

To charge your own customers for access to ModrixCRM as a SaaS, purchase the **Extended License** (on DiginMarket, the **Business License**).

### Changelog

**Version 1.0.3 (22 December 2026)**
- Fixed payment receipts, contact emails and campaigns that were not being sent

**Version 1.0.2 (22 December 2026)**
- Security update: stricter separation between workspaces
- Fixes for Super Admins without a workspace and for creating workspaces
- Page builder media library shows your own workspace photos

**Version 1.0.1 (22 December 2026)**
- Security update: safer sign-in, registration and password reset
- Limits on repeated attempts for sign-in, two-factor, registration and client portal
- Two-factor codes are also required for Google and Microsoft sign-in
- Stronger password rules, and other devices are signed out when a password changes
- The "Allow registration" switch is now enforced

**Version 1.0.0 (6 December 2026)**
- Initial release

## Tags (CodeCanyon: maximum 15, lowercase, comma separated)

crm, saas, laravel, react, invoice, project management, helpdesk, booking, live chat, page builder, multi tenant, sales pipeline, ai assistant, email marketing, client portal

## Message to the reviewer (CodeCanyon "Comments" field)

Hello, and thank you for reviewing ModrixCRM 1.0.3.

ModrixCRM is a multi-tenant SaaS CRM built with Laravel 13 (PHP 8.3+), React 19, TypeScript and Inertia. It can run as a SaaS (Super Admin, workspaces, plans, subdomains and custom domains) or as a CRM for a single company.

How to test:
1. Upload the contents of the "upload" folder and point the document root to "public" (Apache .htaccess included; an Nginx sample is in the documentation).
2. Open the site. The 4-step web installer starts automatically: server check, database, migrations, Super Admin account.
3. On step 3, tick "Seed sample demo workspace data" to load demo companies, contacts, deals, projects and invoices.
4. Sign in with the Super Admin account you created. The Super Admin panel is at /superadmin, and the workspace CRM opens from "Back to CRM Workspace".

Notes:
- Compiled assets (public/build) and Composer dependencies (vendor) are included, so no Node.js or Composer is needed.
- Supports MySQL, MariaDB, PostgreSQL and SQLite. The automated test suite (319 tests) passes on SQLite, and has also been run on PostgreSQL.
- No code is encrypted or obfuscated, and there is no license or purchase-code lock.
- Third-party services (Stripe, PayPal, Razorpay, Square, AI providers, Twilio, Vonage, Google, Microsoft, Zoom) are optional and only used when the buyer enters their own API keys.
- Page builder template preview photos are loaded from Unsplash under the Unsplash License and are not bundled. Template fonts load from Google Fonts or Bunny Fonts (SIL Open Font License). All other icons and libraries are open source (MIT or ISC); see documentation, Credits.
- All screenshots and demo data use fictional names.
- Full documentation is in documentation/index.html (installation, SaaS setup, configuration, module guides, updating, troubleshooting).

Thank you for your time.
