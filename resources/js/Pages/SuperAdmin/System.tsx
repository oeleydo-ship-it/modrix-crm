import React, { useState } from 'react';
import { router } from '@inertiajs/react';
import { Download, PackageCheck, RefreshCw, Server, TriangleAlert } from 'lucide-react';
import SuperAdminLayout from '@/Layouts/SuperAdminLayout';
import Badge from '@/Components/Badge';

interface VersionInfo {
    code: string;
    released_at: string | null;
    installed: string | null;
    update_pending: boolean;
    pending_migrations: number;
}

interface UpdateCheck {
    configured: boolean;
    ok: boolean;
    latest: string | null;
    released_at: string | null;
    notes: string[];
    download_url: string | null;
    is_newer: boolean;
    checked_at: string | null;
    error: string | null;
}

interface HistoryRow {
    id: number;
    version: string;
    previous_version: string | null;
    type: 'install' | 'update' | 'baseline' | string;
    migrations_run: number;
    source: string;
    notes: string | null;
    applied_at: string | null;
    applied_by: { name: string; email: string } | null;
}

interface SystemPageProps {
    version: VersionInfo;
    updateCheck: UpdateCheck;
    history: HistoryRow[];
    environment: { php: string; laravel: string; database: string; environment: string; debug: boolean };
}

const TYPE_LABEL: Record<string, string> = { install: 'Installed', update: 'Updated', baseline: 'Tracking started' };
const SOURCE_LABEL: Record<string, string> = { web: 'Super Admin', cli: 'Command line', installer: 'Web installer' };

function formatDate(iso: string | null): string {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString(undefined, { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export default function System({ version, updateCheck, history, environment }: SystemPageProps) {
    const [confirming, setConfirming] = useState(false);
    const [updating, setUpdating] = useState(false);
    const [checking, setChecking] = useState(false);

    const runUpdate = () => {
        setUpdating(true);
        router.post('/superadmin/system/update', {}, {
            preserveScroll: true,
            onFinish: () => {
                setUpdating(false);
                setConfirming(false);
            },
        });
    };

    const checkNow = () => {
        setChecking(true);
        router.post('/superadmin/system/check', {}, { preserveScroll: true, onFinish: () => setChecking(false) });
    };

    return (
        <SuperAdminLayout
            title="System & Updates"
            subtitle="Installed version, available releases and the update history of this platform."
            headerIcon={<PackageCheck className="h-5 w-5" />}
        >
            {/* Version summary */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                <div className="polaris-card p-5">
                    <div className="text-[13px] font-medium text-[var(--crm-text-muted)]">Installed version</div>
                    <div className="mt-1.5 flex items-center gap-2.5">
                        <span className="text-[26px] font-semibold tabular-nums text-[var(--crm-text)]">
                            {version.installed ?? '—'}
                        </span>
                        {version.update_pending ? (
                            <Badge variant="amber" dot>Update ready</Badge>
                        ) : (
                            <Badge variant="emerald" dot>Up to date</Badge>
                        )}
                    </div>
                    <p className="mt-1 text-[13px] text-[var(--crm-text-muted)]">The version your database is running.</p>
                </div>
                <div className="polaris-card p-5">
                    <div className="text-[13px] font-medium text-[var(--crm-text-muted)]">Uploaded files</div>
                    <div className="mt-1.5 text-[26px] font-semibold tabular-nums text-[var(--crm-text)]">{version.code}</div>
                    <p className="mt-1 text-[13px] text-[var(--crm-text-muted)]">
                        {version.released_at ? `Released ${version.released_at}` : 'From version.json'}
                    </p>
                </div>
                <div className="polaris-card p-5">
                    <div className="text-[13px] font-medium text-[var(--crm-text-muted)]">Latest release</div>
                    <div className="mt-1.5 flex items-center gap-2.5">
                        <span className="text-[26px] font-semibold tabular-nums text-[var(--crm-text)]">
                            {updateCheck.ok ? updateCheck.latest : '—'}
                        </span>
                        {updateCheck.is_newer && <Badge variant="indigo" dot>New</Badge>}
                    </div>
                    <p className="mt-1 text-[13px] text-[var(--crm-text-muted)]">
                        {!updateCheck.configured
                            ? 'Update feed not configured.'
                            : updateCheck.checked_at
                              ? `Checked ${formatDate(updateCheck.checked_at)}`
                              : 'Not checked yet.'}
                    </p>
                </div>
            </div>

            {/* Pending update */}
            {version.update_pending && (
                <div className="mt-4 rounded-xl border border-amber-300 bg-amber-50 p-5 text-amber-950">
                    <div className="flex items-start gap-3">
                        <TriangleAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
                        <div className="min-w-0 flex-1">
                            <h2 className="text-[15px] font-semibold">
                                {version.installed && version.installed !== version.code
                                    ? `Version ${version.code} is uploaded but not applied yet`
                                    : 'Database updates are waiting'}
                            </h2>
                            <p className="mt-1 text-[13.5px] leading-5">
                                {version.pending_migrations > 0
                                    ? `Applying it runs ${version.pending_migrations} ${
                                          version.pending_migrations === 1 ? 'database migration' : 'database migrations'
                                      }, records the new version and clears cached configuration.`
                                    : 'Applying it records the new version and clears cached configuration. No database changes are needed.'}{' '}
                                Back up your database before you continue.
                            </p>
                            <div className="mt-3 flex flex-wrap items-center gap-2">
                                {confirming ? (
                                    <>
                                        <button
                                            type="button"
                                            onClick={runUpdate}
                                            disabled={updating}
                                            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-amber-600 px-3.5 text-[13px] font-semibold text-white hover:bg-amber-700 disabled:opacity-60"
                                        >
                                            <RefreshCw className={`h-4 w-4 ${updating ? 'animate-spin' : ''}`} />
                                            {updating ? 'Updating…' : 'I have a backup, update now'}
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setConfirming(false)}
                                            disabled={updating}
                                            className="h-9 rounded-lg border border-amber-300 bg-white px-3.5 text-[13px] font-medium hover:bg-amber-100"
                                        >
                                            Cancel
                                        </button>
                                    </>
                                ) : (
                                    <button
                                        type="button"
                                        onClick={() => setConfirming(true)}
                                        className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-amber-600 px-3.5 text-[13px] font-semibold text-white hover:bg-amber-700"
                                    >
                                        Apply update {version.code}
                                    </button>
                                )}
                                <span className="text-[12.5px] text-amber-800">
                                    Or run <code className="rounded bg-amber-100 px-1">php artisan modrix:update</code>
                                </span>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-3">
                {/* Release feed */}
                <div className="polaris-card p-5 xl:col-span-1">
                    <div className="flex items-center justify-between gap-2">
                        <h2 className="text-[15px] font-semibold text-[var(--crm-text)]">New releases</h2>
                        {updateCheck.configured && (
                            <button
                                type="button"
                                onClick={checkNow}
                                disabled={checking}
                                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] px-2.5 text-[12.5px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)] disabled:opacity-60"
                            >
                                <RefreshCw className={`h-3.5 w-3.5 ${checking ? 'animate-spin' : ''}`} />
                                Check now
                            </button>
                        )}
                    </div>

                    {!updateCheck.configured ? (
                        <p className="mt-2 text-[13px] leading-5 text-[var(--crm-text-muted)]">
                            To be told about new releases, set <code>MODRIX_UPDATE_FEED_URL</code> in your <code>.env</code> file
                            to your release feed. Until then, download new versions from CodeCanyon.
                        </p>
                    ) : updateCheck.error ? (
                        <p className="mt-2 text-[13px] text-[#B42318]">{updateCheck.error}</p>
                    ) : updateCheck.is_newer ? (
                        <div className="mt-2 text-[13px] leading-5 text-[var(--crm-text)]">
                            <p>
                                <strong>ModrixCRM {updateCheck.latest}</strong>
                                {updateCheck.released_at ? ` was released ${updateCheck.released_at}.` : ' is available.'}
                            </p>
                            {updateCheck.notes.length > 0 && (
                                <ul className="mt-2 list-disc space-y-1 pl-5 text-[var(--crm-text-muted)]">
                                    {updateCheck.notes.map((note) => (
                                        <li key={note}>{note}</li>
                                    ))}
                                </ul>
                            )}
                            {updateCheck.download_url && (
                                <a
                                    href={updateCheck.download_url}
                                    target="_blank"
                                    rel="noreferrer noopener"
                                    className="mt-3 inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3.5 text-[13px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90"
                                >
                                    <Download className="h-4 w-4" />
                                    Download {updateCheck.latest}
                                </a>
                            )}
                            <p className="mt-3 text-[12.5px] text-[var(--crm-text-muted)]">
                                Upload the new files over the old ones (keep <code>.env</code> and <code>storage/</code>), then
                                return here to apply the update.
                            </p>
                        </div>
                    ) : (
                        <p className="mt-2 text-[13px] text-[var(--crm-text-muted)]">You are on the latest release.</p>
                    )}

                    <h3 className="mt-6 flex items-center gap-1.5 text-[13.5px] font-semibold text-[var(--crm-text)]">
                        <Server className="h-4 w-4 text-[var(--crm-text-muted)]" />
                        Environment
                    </h3>
                    <dl className="mt-2 divide-y divide-[var(--crm-border)] text-[13px]">
                        {[
                            ['PHP', environment.php],
                            ['Laravel', environment.laravel],
                            ['Database', environment.database],
                            ['Environment', environment.environment],
                            ['Debug mode', environment.debug ? 'On (turn off in production)' : 'Off'],
                        ].map(([label, value]) => (
                            <div key={label} className="flex justify-between gap-3 py-1.5">
                                <dt className="text-[var(--crm-text-muted)]">{label}</dt>
                                <dd
                                    className={`text-right font-medium ${
                                        label === 'Debug mode' && environment.debug ? 'text-[#B42318]' : 'text-[var(--crm-text)]'
                                    }`}
                                >
                                    {value}
                                </dd>
                            </div>
                        ))}
                    </dl>
                </div>

                {/* History */}
                <div className="polaris-card overflow-hidden xl:col-span-2">
                    <div className="border-b border-[var(--crm-border)] px-5 py-4">
                        <h2 className="text-[15px] font-semibold text-[var(--crm-text)]">Version history</h2>
                        <p className="mt-0.5 text-[13px] text-[var(--crm-text-muted)]">Every install and update applied to this platform.</p>
                    </div>
                    {history.length === 0 ? (
                        <p className="px-5 py-10 text-center text-[13px] text-[var(--crm-text-muted)]">
                            No history yet. Apply the pending update to start tracking versions.
                        </p>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-[13px]">
                                <thead className="bg-[var(--crm-surface-muted)] text-[12.5px] text-[var(--crm-text-muted)]">
                                    <tr>
                                        <th className="px-5 py-2.5 font-medium">Version</th>
                                        <th className="px-3 py-2.5 font-medium">Event</th>
                                        <th className="px-3 py-2.5 font-medium">Migrations</th>
                                        <th className="px-3 py-2.5 font-medium">By</th>
                                        <th className="px-5 py-2.5 font-medium">Date</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-[var(--crm-border)]">
                                    {history.map((row, i) => (
                                        <tr key={row.id}>
                                            <td className="px-5 py-3">
                                                <div className="flex items-center gap-2">
                                                    <span className="font-semibold tabular-nums text-[var(--crm-text)]">{row.version}</span>
                                                    {i === 0 && <Badge variant="emerald">Current</Badge>}
                                                </div>
                                                {row.previous_version && row.previous_version !== row.version && (
                                                    <div className="text-[12px] text-[var(--crm-text-muted)]">from {row.previous_version}</div>
                                                )}
                                            </td>
                                            <td className="px-3 py-3 text-[var(--crm-text)]">
                                                {TYPE_LABEL[row.type] ?? row.type}
                                                {row.notes && <div className="text-[12px] text-[var(--crm-text-muted)]">{row.notes}</div>}
                                            </td>
                                            <td className="px-3 py-3 tabular-nums text-[var(--crm-text)]">{row.migrations_run}</td>
                                            <td className="px-3 py-3 text-[var(--crm-text)]">
                                                {row.applied_by?.name ?? SOURCE_LABEL[row.source] ?? row.source}
                                            </td>
                                            <td className="whitespace-nowrap px-5 py-3 text-[var(--crm-text-muted)]">{formatDate(row.applied_at)}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>
            </div>
        </SuperAdminLayout>
    );
}
