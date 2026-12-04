<?php

namespace App\Support;

use Illuminate\Http\Request;

class PermissionCatalog
{
    /**
     * Grouped permission catalog for Roles & Custom Privileges.
     *
     * @return array<int, array{
     *     group: string,
     *     description: string,
     *     permissions: array<int, array{key: string, label: string, description: string}>
     * }>
     */
    public static function modules(): array
    {
        return [
            [
                'group' => 'CRM',
                'description' => 'Companies, contacts, deals pipeline, and revenue quotas.',
                'permissions' => [
                    [
                        'key' => 'crm.view',
                        'label' => 'View Companies & Contacts',
                        'description' => 'Read access to companies, contacts, and activity feeds.',
                    ],
                    [
                        'key' => 'crm.manage',
                        'label' => 'Manage Companies & Contacts',
                        'description' => 'Create, edit, delete, import, and log activities on CRM records.',
                    ],
                    [
                        'key' => 'deals.view',
                        'label' => 'View Deals Pipeline',
                        'description' => 'Read access to pipeline deals and revenue forecasts.',
                    ],
                    [
                        'key' => 'deals.manage',
                        'label' => 'Manage Deals Pipeline',
                        'description' => 'Create, update, move stages, delete deals, and convert deals to projects.',
                    ],
                    [
                        'key' => 'goals.view',
                        'label' => 'View Sales Goals',
                        'description' => 'Read access to team and individual sales quotas.',
                    ],
                    [
                        'key' => 'goals.manage',
                        'label' => 'Manage Sales Goals',
                        'description' => 'Create, edit, delete sales goals and run AI quota coaching.',
                    ],
                ],
            ],
            [
                'group' => 'Sales & Billing',
                'description' => 'Product catalog, quotes, invoices, contracts, and playbooks.',
                'permissions' => [
                    [
                        'key' => 'products.view',
                        'label' => 'View Products & Price Books',
                        'description' => 'Read access to product catalog items and pricing.',
                    ],
                    [
                        'key' => 'products.manage',
                        'label' => 'Manage Products & Price Books',
                        'description' => 'Create, update, archive, and delete catalog products.',
                    ],
                    [
                        'key' => 'quotes.view',
                        'label' => 'View Quotes',
                        'description' => 'Read access to sales quotes and proposals.',
                    ],
                    [
                        'key' => 'quotes.manage',
                        'label' => 'Manage Quotes',
                        'description' => 'Create, edit, send, accept, decline, and delete quotes.',
                    ],
                    [
                        'key' => 'invoices.view',
                        'label' => 'View Invoices',
                        'description' => 'Read access to invoices and recorded payments.',
                    ],
                    [
                        'key' => 'invoices.manage',
                        'label' => 'Manage Invoices',
                        'description' => 'Create, edit, send, void invoices and record payments.',
                    ],
                    [
                        'key' => 'contracts.view',
                        'label' => 'View Contracts & Playbooks',
                        'description' => 'Read access to e-signature contracts and sales playbooks.',
                    ],
                    [
                        'key' => 'contracts.manage',
                        'label' => 'Manage Contracts & Playbooks',
                        'description' => 'Create, edit, send contracts and manage sales playbooks.',
                    ],
                ],
            ],
            [
                'group' => 'Delivery',
                'description' => 'Projects, tasks, calendar scheduling, and customer support tickets.',
                'permissions' => [
                    [
                        'key' => 'projects.view',
                        'label' => 'View Projects',
                        'description' => 'Read access to projects, milestones, and time entries.',
                    ],
                    [
                        'key' => 'projects.manage',
                        'label' => 'Manage Projects',
                        'description' => 'Create, update, delete projects, milestones, and log time.',
                    ],
                    [
                        'key' => 'tasks.view',
                        'label' => 'View Tasks',
                        'description' => 'Read access to tasks and task comments.',
                    ],
                    [
                        'key' => 'tasks.manage',
                        'label' => 'Manage Tasks',
                        'description' => 'Create, edit, transition status, comment on, and delete tasks.',
                    ],
                    [
                        'key' => 'calendar.view',
                        'label' => 'View Calendar',
                        'description' => 'Read access to calendar events and notifications.',
                    ],
                    [
                        'key' => 'calendar.manage',
                        'label' => 'Manage Calendar',
                        'description' => 'Create, edit, move, and delete calendar events.',
                    ],
                    [
                        'key' => 'tickets.view',
                        'label' => 'View Support Tickets',
                        'description' => 'Read access to support tickets and customer replies.',
                    ],
                    [
                        'key' => 'tickets.manage',
                        'label' => 'Manage Support Tickets',
                        'description' => 'Create, update, reply to, convert, and delete support tickets.',
                    ],
                ],
            ],
            [
                'group' => 'Platform & AI',
                'description' => 'Automations, lead capture forms, email outreach, reports, and AI tools.',
                'permissions' => [
                    [
                        'key' => 'automations.view',
                        'label' => 'View Automations',
                        'description' => 'Read access to workflow automation rules.',
                    ],
                    [
                        'key' => 'automations.manage',
                        'label' => 'Manage Automations',
                        'description' => 'Create, edit, toggle, test, and delete workflow automations.',
                    ],
                    [
                        'key' => 'forms.view',
                        'label' => 'View Lead Forms & Custom Fields',
                        'description' => 'Read access to lead capture forms and custom fields.',
                    ],
                    [
                        'key' => 'forms.manage',
                        'label' => 'Manage Lead Forms & Custom Fields',
                        'description' => 'Create, edit, toggle, and delete lead forms and custom fields.',
                    ],
                    [
                        'key' => 'templates.view',
                        'label' => 'View Email Templates',
                        'description' => 'Read access to reusable email templates.',
                    ],
                    [
                        'key' => 'templates.manage',
                        'label' => 'Manage Email Templates',
                        'description' => 'Create, edit, delete templates and send contact emails.',
                    ],
                    [
                        'key' => 'sequences.view',
                        'label' => 'View Email Sequences',
                        'description' => 'Read access to drip sequences and contact enrollments.',
                    ],
                    [
                        'key' => 'sequences.manage',
                        'label' => 'Manage Email Sequences',
                        'description' => 'Create, edit, enroll contacts, and process email sequences.',
                    ],
                    [
                        'key' => 'reports.view',
                        'label' => 'View Reports & Exports',
                        'description' => 'Access analytics dashboards and CSV/report exports.',
                    ],
                    [
                        'key' => 'ai.use',
                        'label' => 'Use AI Copilot & Insights',
                        'description' => 'Chat with AI copilot, score deals, scan insights, and generate tasks.',
                    ],
                ],
            ],
            [
                'group' => 'Governance',
                'description' => 'Workspace configuration, team access, API keys, webhooks, audit, and billing.',
                'permissions' => [
                    [
                        'key' => 'settings.view',
                        'label' => 'View Organization Settings',
                        'description' => 'Read access to organization settings and workspace info.',
                    ],
                    [
                        'key' => 'settings.preferences',
                        'label' => 'Manage Workspace Preferences',
                        'description' => 'Update organization name, currency, fiscal year, and tax defaults.',
                    ],
                    [
                        'key' => 'settings.theme',
                        'label' => 'Manage Admin Theme',
                        'description' => 'Customize workspace branding, colors, and UI density.',
                    ],
                    [
                        'key' => 'team.manage',
                        'label' => 'Manage Team Members',
                        'description' => 'Invite members, update base roles, and remove team members.',
                    ],
                    [
                        'key' => 'roles.manage',
                        'label' => 'Manage Roles & Privileges',
                        'description' => 'Create, edit, delete custom roles and configure member privilege overrides.',
                    ],
                    [
                        'key' => 'api_keys.manage',
                        'label' => 'Manage API Keys',
                        'description' => 'Create and revoke REST API keys.',
                    ],
                    [
                        'key' => 'webhooks.manage',
                        'label' => 'Manage Webhooks',
                        'description' => 'Create, update, test, and delete webhook endpoints.',
                    ],
                    [
                        'key' => 'audit.view',
                        'label' => 'View & Export Audit Logs',
                        'description' => 'View and export organization security audit logs.',
                    ],
                    [
                        'key' => 'billing.manage',
                        'label' => 'Manage Plan & Organization Billing',
                        'description' => 'Change subscription plan or delete the organization.',
                    ],
                ],
            ],
        ];
    }

    /**
     * All valid permission keys in catalog order.
     *
     * @return array<int, string>
     */
    public static function allKeys(): array
    {
        $keys = [];

        foreach (self::modules() as $group) {
            foreach ($group['permissions'] as $perm) {
                $keys[] = $perm['key'];
            }
        }

        return $keys;
    }

    /**
     * Default effective permission keys for each built-in base role.
     *
     * @return array<int, string>
     */
    public static function defaultsForBaseRole(string $baseRole): array
    {
        $all = self::allKeys();

        return match ($baseRole) {
            'owner' => ['*'],
            'admin' => array_values(array_filter(
                $all,
                static fn (string $key): bool => $key !== 'billing.manage'
            )),
            'member' => array_values(array_filter(
                $all,
                static fn (string $key): bool => ! in_array($key, [
                    'settings.preferences',
                    'settings.theme',
                    'team.manage',
                    'roles.manage',
                    'api_keys.manage',
                    'webhooks.manage',
                    'audit.view',
                    'billing.manage',
                ], true)
            )),
            'viewer' => [
                'crm.view',
                'deals.view',
                'goals.view',
                'products.view',
                'quotes.view',
                'invoices.view',
                'contracts.view',
                'projects.view',
                'tasks.view',
                'calendar.view',
                'tickets.view',
                'automations.view',
                'forms.view',
                'templates.view',
                'sequences.view',
                'reports.view',
                'settings.view',
            ],
            default => [],
        };
    }

    /**
     * Compute effective permission keys for a member given their base role,
     * optional custom role permissions, and optional per-member allow/deny overrides.
     *
     * @param  array<int, string>|null  $rolePermissions
     * @param  array{allow?: array<int, string>, deny?: array<int, string>}|null  $memberOverrides
     * @return array<int, string>
     */
    public static function resolveEffectivePermissions(
        string $baseRole,
        ?array $rolePermissions,
        ?array $memberOverrides
    ): array {
        if ($baseRole === 'owner') {
            return ['*'];
        }

        $validKeys = self::allKeys();
        $validLookup = array_flip($validKeys);

        $baseSet = $rolePermissions !== null
            ? array_values(array_filter($rolePermissions, static fn ($k): bool => is_string($k) && ($k === '*' || isset($validLookup[$k]))))
            : self::defaultsForBaseRole($baseRole);

        if (in_array('*', $baseSet, true)) {
            $baseSet = $validKeys;
        }

        $allow = [];
        if (is_array($memberOverrides['allow'] ?? null)) {
            foreach ($memberOverrides['allow'] as $key) {
                if (is_string($key) && isset($validLookup[$key])) {
                    $allow[] = $key;
                }
            }
        }

        $deny = [];
        if (is_array($memberOverrides['deny'] ?? null)) {
            foreach ($memberOverrides['deny'] as $key) {
                if (is_string($key) && isset($validLookup[$key])) {
                    $deny[] = $key;
                }
            }
        }

        $merged = array_values(array_unique(array_merge($baseSet, $allow)));

        if ($deny !== []) {
            $denyLookup = array_flip($deny);
            $merged = array_values(array_filter(
                $merged,
                static fn (string $key): bool => ! isset($denyLookup[$key])
            ));
        }

        return $merged;
    }

    /**
     * Map an incoming HTTP request (route path + method) to its governing permission key.
     */
    public static function permissionForRequest(Request $request): ?string
    {
        $path = '/'.ltrim($request->path(), '/');
        $method = strtoupper($request->method());
        $isWrite = ! in_array($method, ['GET', 'HEAD', 'OPTIONS'], true);

        // Specific cross-resource sub-routes first
        if (preg_match('#^/deals/[^/]+/quote$#', $path) === 1) {
            return $isWrite ? 'quotes.manage' : 'quotes.view';
        }
        if (preg_match('#^/projects/[^/]+/invoice$#', $path) === 1) {
            return $isWrite ? 'invoices.manage' : 'invoices.view';
        }
        if (preg_match('#^/projects/[^/]+/tasks#', $path) === 1) {
            return $isWrite ? 'tasks.manage' : 'tasks.view';
        }
        if (preg_match('#^/contacts/[^/]+/send-email$#', $path) === 1) {
            return $isWrite ? 'templates.manage' : 'templates.view';
        }

        // Governance & Settings routes
        if (str_starts_with($path, '/roles')) {
            return 'roles.manage';
        }
        if (str_starts_with($path, '/settings/members')) {
            return 'team.manage';
        }
        if (str_starts_with($path, '/settings/api-keys')) {
            return 'api_keys.manage';
        }
        if (str_starts_with($path, '/settings/webhooks')) {
            return 'webhooks.manage';
        }
        if ($path === '/settings/theme') {
            return 'settings.theme';
        }
        if ($path === '/settings/preferences') {
            return 'settings.preferences';
        }
        if ($path === '/settings/organization') {
            return $method === 'DELETE' ? 'billing.manage' : 'settings.preferences';
        }
        if (str_starts_with($path, '/settings/audit')) {
            return 'audit.view';
        }
        if (str_starts_with($path, '/settings')) {
            return 'settings.view';
        }

        // CRM
        if (
            str_starts_with($path, '/companies')
            || str_starts_with($path, '/contacts')
            || str_starts_with($path, '/activities')
            || str_starts_with($path, '/import')
        ) {
            return $isWrite ? 'crm.manage' : 'crm.view';
        }
        if (str_starts_with($path, '/deals')) {
            return $isWrite ? 'deals.manage' : 'deals.view';
        }
        if (str_starts_with($path, '/goals')) {
            return $isWrite ? 'goals.manage' : 'goals.view';
        }

        // Sales & Billing
        if (str_starts_with($path, '/products')) {
            return $isWrite ? 'products.manage' : 'products.view';
        }
        if (str_starts_with($path, '/quotes')) {
            return $isWrite ? 'quotes.manage' : 'quotes.view';
        }
        if (str_starts_with($path, '/invoices')) {
            return $isWrite ? 'invoices.manage' : 'invoices.view';
        }
        if (str_starts_with($path, '/contracts') || str_starts_with($path, '/playbooks')) {
            return $isWrite ? 'contracts.manage' : 'contracts.view';
        }

        // Delivery
        if (
            str_starts_with($path, '/projects')
            || str_starts_with($path, '/milestones')
            || str_starts_with($path, '/time-entries')
        ) {
            return $isWrite ? 'projects.manage' : 'projects.view';
        }
        if (str_starts_with($path, '/tasks') || str_starts_with($path, '/task-comments')) {
            return $isWrite ? 'tasks.manage' : 'tasks.view';
        }
        if (
            str_starts_with($path, '/calendar')
            || str_starts_with($path, '/events')
            || str_starts_with($path, '/notifications')
        ) {
            return $isWrite ? 'calendar.manage' : 'calendar.view';
        }
        if (str_starts_with($path, '/tickets')) {
            return $isWrite ? 'tickets.manage' : 'tickets.view';
        }

        // Platform & AI
        if (str_starts_with($path, '/automations')) {
            return $isWrite ? 'automations.manage' : 'automations.view';
        }
        if (str_starts_with($path, '/lead-forms') || str_starts_with($path, '/custom-fields')) {
            return $isWrite ? 'forms.manage' : 'forms.view';
        }
        if (str_starts_with($path, '/email-templates')) {
            return $isWrite ? 'templates.manage' : 'templates.view';
        }
        if (
            str_starts_with($path, '/sequences')
            || str_starts_with($path, '/sequence-steps')
            || str_starts_with($path, '/sequence-enrollments')
        ) {
            return $isWrite ? 'sequences.manage' : 'sequences.view';
        }
        if (str_starts_with($path, '/reports')) {
            return 'reports.view';
        }
        if (str_starts_with($path, '/ai')) {
            return 'ai.use';
        }

        return null;
    }
}
