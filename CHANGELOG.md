# Changelog

All notable changes to ModrixCRM are documented here. Versions follow [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added

- Recently viewed records: the home page lists the records you opened last, and Contacts has a "Recently Viewed" list view. Run `php artisan migrate` after updating.
- Salutation and Website for leads and contacts: in the forms, on the record page, in the API and in CSV import and export.
- Add existing contacts or leads to a company from its Contacts tab, or from the New Contact window there.
- Add a new company from the Company field of a lead or contact, in a window of its own; it is chosen in the form when saved.
- Labels for companies: assign or remove one for many companies at once, and filter the list by it.

### Changed

- One design for every page: the same page title, joined action buttons, tables, fields and round buttons as the Contacts list, in the workspace and in Super Admin.
- Redesigned Companies list, with list views (All, My, Recently Viewed, New This Month), sortable columns and adding the contacts of chosen companies to a list.
- Redesigned home page: suggestions, cards for leads, deals, contacts, tickets and recent records, and a choice of card for every place on the page.
- All other windows with a form follow the same design: one wide column, matching fields and buttons, and the buttons always in view.
- A round spinner in the centre of the screen shows that a page is loading, in place of the thin bar at the top.
- Redesigned module guide: a wider window with the modules grouped by area, in the same style as the lead and contact windows.
- Redesigned Contacts list, with list views, sortable columns and the same toolbar as Leads. Owner and portal filters now search all contacts, not only the page shown.
- The lead page uses the full width of the screen.
- New and Edit windows for leads, contacts, companies, properties, projects, products and deals share one design, on the lists and on the single record pages: one column in clear sections, "Save & New", and messages next to the field that needs attention.
- Contact, lead and company pages share one title area, text size, tabs and link colour. More screens are readable in the dark theme.
- Redesigned Leads list: list view menu, sortable columns, and one toolbar for import, lists, campaigns and email. Charts, AI insights, filters, Kanban and funnel open from the toolbar.
- Leads opens on "All Open Leads", which leaves out disqualified leads. Pin another view to open it first.
- Refreshed navigation rail, header and tabs, with a deeper navy in the default theme.

### Fixed

- Editing a lead now saves its company, source and estimated value.
- A lead or contact that cannot be saved keeps its form open with the reason, instead of losing what was typed.
- The "New Leads" and "Qualified Leads" menu links now filter the list.

## [1.0.3] - 2026-12-22

### Fixed

- Payment receipts, invoice emails, contact emails, sequences and marketing campaigns are sent again. They failed while the message was being built.

## [1.0.2] - 2026-12-22

### Security

- Users who belong to no workspace could see records from every workspace on the dashboard, search and several list pages. They now see a "no workspace" page instead.
- Page builder image uploads are kept separate for each workspace, and viewers can no longer upload.

### Fixed

- Contacts, Deals, Settings, Lead Forms and Roles no longer fail with a server error for a Super Admin without a workspace.
- Creating a workspace no longer fails with "unable to open database file" on SQLite servers without a writable temp folder.
- The page builder media library shows the workspace's own photos, and its AI writer uses the workspace's AI connection.

## [1.0.1] - 2026-12-22

### Security

- Sign-in, two-factor, registration, password reset and client portal forms now limit repeated attempts.
- Google and Microsoft sign-in ask for the two-factor code, and only accept email addresses the provider has verified.
- Password reset links are always built from `APP_URL`. Check that it is correct before updating.
- "Forgot password" gives the same answer whether or not the account exists.
- Changing or resetting a password signs out every other device and emails the account owner.
- Suspended users can no longer sign in with a password.
- Two-factor codes work once, and the code step expires after 10 minutes.
- New passwords need at least 10 characters with a letter and a number; common passwords are refused. Existing passwords keep working.
- The "Allow registration" switch in Super Admin is now enforced.
- Sign-in pages cannot be framed or cached, and session cookies are marked secure on HTTPS.
- New optional `TRUSTED_PROXIES` setting for sites behind a load balancer or Cloudflare.

## [1.0.0] - 2026-12-06

- Initial release.
- Multi-tenant SaaS with Super Admin, plans, subdomains and custom domains.
- CRM, sales, billing, projects, help desk, marketing, live chat, booking links and AI modules.
- 4-step web installer with hosting panel detection.
- Version tracking with `modrix:version`, `modrix:update` and Super Admin → System & Updates.
