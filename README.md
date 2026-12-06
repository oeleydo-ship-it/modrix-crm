# ModrixCRM

**Multi-tenant SaaS CRM, sales, billing, marketing and help desk platform built on Laravel 13, Inertia and React.**

Run ModrixCRM for your own company, or run it as a **SaaS platform**: you are the Super Admin, your customers sign up for their own isolated workspaces, choose a plan, invite their team and work on their own subdomain or custom domain.

Full documentation: open [`documentation/index.html`](documentation/index.html) in a browser.

---

## Highlights

- **SaaS ready.** Super Admin panel, unlimited workspaces with data isolation, plans with seat, AI-credit and module limits, workspace subdomains, custom domains with Cloudflare SSL, platform landing page builder, and audit logs.
- **CRM.** Contacts, companies, leads, deals pipeline, properties (real estate), custom fields, segments, import, and an activity timeline.
- **Sales and billing.** Products, quotes with e-signature, invoices, credit notes, subscriptions, expenses, contracts, PDF documents, and online payments (Stripe, PayPal, Razorpay, Square, bank transfer).
- **Delivery.** Projects, milestones, tasks with a workspace drawer, time tracking, client portals, and a ticketing help desk.
- **Marketing.** Email campaigns, SMS (Twilio or Vonage), WhatsApp, sequences, automations, lead forms, landing pages with a drag-and-drop page builder, and Meta or Google ads ROI tracking.
- **Scheduling.** Public booking links, calendar sync (Google or Outlook), and Zoom, Google Meet or Teams meetings.
- **Live chat.** A website chat widget, team chat, a knowledge base and canned responses.
- **AI.** Insights, summaries, deal scoring and an in-app assistant. Supports Claude, OpenAI, DeepSeek, Kimi and Gemini.
- **Security.** Role-based access control, two-factor authentication (TOTP), API keys, webhooks and audit logs.
- **Install.** A 4-step web installer that detects cPanel, Plesk, CloudPanel, DirectAdmin, CyberPanel, aaPanel, Forge, Ploi and Docker.

## Requirements

- PHP 8.3 or newer, with these extensions: `pdo`, `mbstring`, `openssl`, `tokenizer`, `xml`, `ctype`, `json`, `bcmath`, `fileinfo`, `curl`.
- A database: MySQL 8 / MariaDB 10.6+, PostgreSQL 13+ or SQLite.
- Apache (with `mod_rewrite`) or Nginx.
- A cron job for scheduled tasks.

## Quick install

1. Upload the contents of the `upload/` folder to your server.
2. Point your domain's document root at the `public/` folder.
3. Create an empty database.
4. Open your domain in a browser. The installer starts automatically.

Step-by-step guides for cPanel, Plesk, CloudPanel and VPS servers are in the documentation.

## Developers

```bash
composer install
npm install && npm run build
php artisan test
php artisan modrix:package    # builds the CodeCanyon release zip in dist/
```

## Support

See the *Support* tab in the documentation.
