import React, { useEffect, useMemo, useState } from 'react';
import { Link, router, useForm, usePage } from '@inertiajs/react';
import AppLayout from '@/Layouts/AppLayout';
import {
    Caret,
    ColumnHeader,
    EmptyList,
    ListMenu,
    ListTitle,
    ListToolbar,
    groupButtonClass,
    useTimeAgo,
    type SortDir,
} from '@/Components/ListView';
import { RecordIcon } from '@/Components/RecordIcon';
import { AssignContactGroupModal } from '@/Components/EmailMarketing/BulkMarketingModals';
import { useCreateFromLink } from '@/lib/createFromLink';
import type { ContactListRecord } from '@/types/emailMarketing';
import Modal from '@/Components/Modal';
import SplitActionImportButton from '@/Components/SplitActionImportButton';
import type { Company, PageProps } from '@/types';

type CompanyRow = Company & { labels?: string[] | null; contact_ids?: number[] };

interface PaginatedCompanies {
    data: CompanyRow[];
    current_page?: number;
    per_page?: number;
    last_page?: number;
    total?: number;
    links?: Array<{ url: string | null; label: string; active: boolean }>;
}

interface CompaniesIndexProps {
    companies: CompanyRow[] | PaginatedCompanies;
    industries?: string[];
    labelOptions?: string[];
    contactLists?: ContactListRecord[];
    filters?: {
        search?: string;
        industry?: string;
        size?: string;
        label?: string;
        view?: ViewKey;
        sort?: SortKey | '';
        dir?: string;
    };
}

type SortKey = 'name' | 'phone' | 'website' | 'city' | 'state';

const COMPANY_COLUMNS: Array<{ key: SortKey; label: string }> = [
    { key: 'name', label: 'Company Name' },
    { key: 'phone', label: 'Phone' },
    { key: 'website', label: 'Website' },
    { key: 'city', label: 'Billing City' },
    { key: 'state', label: 'Billing State/Province (text only)' },
];

const LIST_VIEWS = [
    { key: 'all', label: 'All Companies' },
    { key: 'mine', label: 'My Companies' },
    { key: 'recent', label: 'Recently Viewed' },
    { key: 'new_this_month', label: 'New This Month' },
] as const;

type ViewKey = (typeof LIST_VIEWS)[number]['key'];

const PINNED_VIEW_KEY = 'modrix_companies_pinned_view';

function readPinnedView(): ViewKey {
    if (typeof window === 'undefined') return 'all';
    const saved = window.localStorage.getItem(PINNED_VIEW_KEY);
    return LIST_VIEWS.find((item) => item.key === saved)?.key ?? 'all';
}

/** Address to open. Only web links: a saved "javascript:" value must not run. */
function website(company: Company): string | undefined {
    const value = (company.website || company.domain || '').trim();
    if (!value) return undefined;
    return /^https?:\/\//i.test(value) ? value : `https://${value}`;
}

const filterClass =
    'h-8 rounded-lg border border-[var(--list-control)] bg-[var(--crm-surface)] px-2.5 text-[13px] text-[var(--crm-text)]';

const SIZE_OPTIONS = ['1-10', '11-50', '51-200', '201-1000', '1000+'];

const formatCurrency = (value: number | string | null | undefined) => {
    const num = Number(value ?? 0);
    return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'USD',
        maximumFractionDigits: 0,
    }).format(Number.isNaN(num) ? 0 : num);
};

const inputClass =
    'h-10 w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 text-[14px] text-[var(--crm-text)] placeholder-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]';

const labelClass =
    'mb-1.5 block text-[13px] font-medium text-[var(--crm-text)]';

export default function CompaniesIndex({
    companies,
    industries: propIndustries,
    labelOptions = [],
    contactLists = [],
    filters = {},
}: CompaniesIndexProps) {
    const { currentRole, moduleSetup } = usePage<PageProps>().props;
    const canMutate = currentRole !== 'viewer';
    const propertiesEnabled = moduleSetup?.modules?.properties !== false;

    const companyList: CompanyRow[] = Array.isArray(companies)
        ? companies
        : (companies?.data ?? []);
    const pagination = Array.isArray(companies) ? null : companies;

    const [search, setSearch] = useState(filters.search ?? '');
    const industryFilter = filters.industry ?? '';
    const sizeFilter = filters.size ?? '';
    const labelFilter = filters.label ?? '';
    const view = filters.view ?? 'all';
    const sort: SortKey | '' = filters.sort ?? 'name';
    const dir: SortDir = filters.dir === 'desc' ? 'desc' : 'asc';
    const isFiltered = Boolean(search || industryFilter || sizeFilter || labelFilter);
    const [pinnedView, setPinnedView] = useState<ViewKey>(readPinnedView);
    const [selectedIds, setSelectedIds] = useState<number[]>([]);
    const [showFilters, setShowFilters] = useState(false);
    const [showCharts, setShowCharts] = useState(false);
    const [showAllColumns, setShowAllColumns] = useState(false);
    const [notice, setNotice] = useState('');
    const [groupModalOpen, setGroupModalOpen] = useState(false);
    const [labelModalOpen, setLabelModalOpen] = useState(false);
    const [label, setLabel] = useState('');
    const updatedAgo = useTimeAgo(companies);

    const [modalOpen, setModalOpen] = useState(false);
    const [editingCompany, setEditingCompany] = useState<Company | null>(null);
    const [deletingCompany, setDeletingCompany] = useState<Company | null>(null);

    const form = useForm({
        name: '',
        domain: '',
        website: '',
        phone: '',
        email: '',
        industry: '',
        company_type: '',
        size: '',
        arr: '',
        location: '',
        address: '',
        city: '',
        state: '',
        postal_code: '',
        country: '',
        tax_id: '',
        linkedin_url: '',
        founded_year: '',
        description: '',
    });

    const industries = useMemo(() => {
        const set = new Set<string>(propIndustries ?? []);
        companyList.forEach((c) => {
            if (c.industry) set.add(c.industry);
        });
        if (industryFilter) set.add(industryFilter);
        return Array.from(set).sort();
    }, [propIndustries, companyList, industryFilter]);

    const applyFilters = (changes: Record<string, string>) => {
        const query: Record<string, string> = {
            search,
            industry: industryFilter,
            size: sizeFilter,
            label: labelFilter,
            view,
            sort,
            dir,
            ...changes,
        };
        if (query.view === 'all') query.view = '';
        if (query.sort === 'name' && query.dir === 'asc') {
            query.sort = '';
            query.dir = '';
        }
        setSelectedIds([]);
        router.get(
            '/companies',
            Object.fromEntries(Object.entries(query).filter(([, value]) => value)),
            { preserveState: true, preserveScroll: true, replace: true },
        );
    };

    useEffect(() => {
        if (search === (filters.search ?? '')) return;
        const timer = setTimeout(() => applyFilters({}), 250);
        return () => clearTimeout(timer);
        // Only typing starts a search.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [search]);

    useEffect(() => {
        if (window.location.search === '' && pinnedView !== 'all') applyFilters({ view: pinnedView });
        // Only when the page is first opened.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const handlePinView = () => {
        window.localStorage.setItem(PINNED_VIEW_KEY, view);
        setPinnedView(view);
    };

    const handleSort = (key: SortKey, nextDir: SortDir) => applyFilters({ sort: key, dir: nextDir });

    const handleClearFilters = () => {
        setSearch('');
        applyFilters({ search: '', industry: '', size: '', label: '' });
    };

    const toggleSelect = (id: number) =>
        setSelectedIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));

    const toggleSelectAll = () =>
        setSelectedIds((prev) => (prev.length === companyList.length ? [] : companyList.map((company) => company.id)));

    const withSelection = (action: () => void) => {
        if (selectedIds.length === 0) {
            setNotice('Select at least one company first.');
            return;
        }
        setNotice('');
        action();
    };

    const handleEditSelected = () => {
        const selected = companyList.filter((company) => selectedIds.includes(company.id));
        if (selected.length !== 1) {
            setNotice('Select one company to edit.');
            return;
        }
        setNotice('');
        openEditModal(selected[0]);
    };

    // Lists hold people, so a company joins a list through its contacts.
    const selectedContactIds = companyList
        .filter((company) => selectedIds.includes(company.id))
        .flatMap((company) => company.contact_ids ?? []);

    const handleAddToList = () =>
        withSelection(() => {
            if (selectedContactIds.length === 0) {
                setNotice('The selected companies have no contacts to add to a list.');
                return;
            }
            setGroupModalOpen(true);
        });

    const saveLabel = (remove: boolean) => {
        if (!label.trim()) return;
        router.post(
            '/companies/labels',
            { ids: selectedIds, label: label.trim(), remove },
            {
                preserveScroll: true,
                preserveState: true,
                onSuccess: () => {
                    setLabelModalOpen(false);
                    setLabel('');
                    setSelectedIds([]);
                },
            },
        );
    };

    const openCreateModal = () => {
        setEditingCompany(null);
        form.setData({
            name: '',
            domain: '',
            website: '',
            phone: '',
            email: '',
            industry: '',
            company_type: '',
            size: '',
            arr: '',
            location: '',
            address: '',
            city: '',
            state: '',
            postal_code: '',
            country: '',
            tax_id: '',
            linkedin_url: '',
            founded_year: '',
            description: '',
        });
        form.clearErrors();
        setModalOpen(true);
    };

    useCreateFromLink(openCreateModal, canMutate);

    const openEditModal = (company: Company) => {
        setEditingCompany(company);
        form.setData({
            name: company.name ?? '',
            domain: company.domain ?? '',
            website: company.website ?? '',
            phone: company.phone ?? '',
            email: company.email ?? '',
            industry: company.industry ?? '',
            company_type: company.company_type ?? '',
            size: company.size ?? '',
            arr:
                company.arr !== null && company.arr !== undefined
                    ? String(company.arr)
                    : '',
            location: company.location ?? '',
            address: company.address ?? '',
            city: company.city ?? '',
            state: company.state ?? '',
            postal_code: company.postal_code ?? '',
            country: company.country ?? '',
            tax_id: company.tax_id ?? '',
            linkedin_url: company.linkedin_url ?? '',
            founded_year:
                company.founded_year !== null && company.founded_year !== undefined
                    ? String(company.founded_year)
                    : '',
            description: company.description ?? '',
        });
        form.clearErrors();
        setModalOpen(true);
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (editingCompany) {
            form.put(`/companies/${editingCompany.id}`, {
                onSuccess: () => setModalOpen(false),
            });
        } else {
            form.post('/companies', {
                onSuccess: () => {
                    form.reset();
                    setModalOpen(false);
                },
            });
        }
    };

    const handleDelete = () => {
        if (!deletingCompany) return;
        router.delete(`/companies/${deletingCompany.id}`, {
            onSuccess: () => setDeletingCompany(null),
        });
    };

    const metrics = useMemo(() => {
        const totalArr = companyList.reduce(
            (acc, c) => acc + Number(c.arr ?? 0),
            0,
        );
        const totalContacts = companyList.reduce(
            (acc, c) => acc + (c.contacts_count ?? 0),
            0,
        );
        const totalDeals = companyList.reduce(
            (acc, c) => acc + (c.deals_count ?? 0),
            0,
        );
        return { totalArr, totalContacts, totalDeals };
    }, [companyList]);

    const itemCount = pagination?.total ?? companyList.length;
    const firstRow = ((pagination?.current_page ?? 1) - 1) * (pagination?.per_page ?? 0) + 1;
    const filterNames = [industryFilter && 'Industry', sizeFilter && 'Size', labelFilter && 'Label'].filter(Boolean);
    const listMeta = [
        `${itemCount} ${itemCount === 1 ? 'item' : 'items'}`,
        `Sorted by ${COMPANY_COLUMNS.find((column) => column.key === sort)?.label ?? 'Last Viewed'}`,
        `Filtered by ${view === 'mine' ? 'My companies' : 'All companies'}${
            filterNames.length > 0 ? ` - ${filterNames.join(', ')}` : ''
        }`,
        `Updated ${updatedAgo}`,
    ].join(' • ');

    return (
        <AppLayout title="Companies" fullBleed>
            <div className="crm-list-view flex flex-1 flex-col">
                <div className="flex flex-col gap-3 px-2 pb-3 pt-[31px] sm:px-4 lg:flex-row lg:items-start lg:justify-between">
                    <ListTitle
                        label="Companies"
                        icon={<RecordIcon type="company" />}
                        views={LIST_VIEWS.map((item) => ({
                            label: item.label,
                            active: item.key === view,
                            onSelect: () => applyFilters({ view: item.key }),
                        }))}
                        activeLabel={LIST_VIEWS.find((item) => item.key === view)?.label ?? 'All Companies'}
                        pinned={pinnedView === view}
                        onPin={handlePinView}
                        meta={listMeta}
                    />

                    <div className="flex min-w-0 flex-col gap-[31px] lg:items-end">
                        <div className="flex max-w-full overflow-x-auto lg:overflow-visible">
                            {canMutate && (
                                <>
                                    <button type="button" onClick={openCreateModal} className={groupButtonClass}>
                                        New
                                    </button>
                                    <SplitActionImportButton
                                        entity="companies"
                                        primaryLabel="New"
                                        onPrimaryClick={openCreateModal}
                                        renderTrigger={(openImport) => (
                                            <button type="button" onClick={openImport} className={groupButtonClass}>
                                                Import
                                            </button>
                                        )}
                                    />
                                    <button type="button" onClick={handleAddToList} className={groupButtonClass}>
                                        Add to an Actionable List
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => withSelection(() => setLabelModalOpen(true))}
                                        className={groupButtonClass}
                                    >
                                        Assign Label
                                    </button>
                                </>
                            )}
                            <ListMenu
                                label="More actions"
                                wrapperClassName={canMutate ? '-ml-px' : ''}
                                items={[
                                    { label: 'Export', href: '/companies/export.csv' },
                                    { label: 'View Contacts', onSelect: () => router.visit('/contacts') },
                                ]}
                                className={`inline-flex h-8 w-8 items-center justify-center border border-[var(--list-control)] bg-[var(--crm-surface)] text-[var(--list-link)] hover:bg-[var(--list-hover)] ${
                                    canMutate ? 'rounded-r-full' : 'rounded-full'
                                }`}
                            >
                                <Caret size={12} />
                            </ListMenu>
                        </div>

                        <ListToolbar
                            search={search}
                            onSearch={setSearch}
                            controls={[
                                { label: 'Clear filters', onSelect: handleClearFilters },
                                { label: 'Export', href: '/companies/export.csv' },
                            ]}
                            displays={[
                                { label: 'Main columns', active: !showAllColumns, onSelect: () => setShowAllColumns(false) },
                                { label: 'All columns', active: showAllColumns, onSelect: () => setShowAllColumns(true) },
                            ]}
                            columns={COMPANY_COLUMNS}
                            sort={sort}
                            dir={dir}
                            onSort={handleSort}
                            onEdit={canMutate ? handleEditSelected : undefined}
                            showCharts={showCharts}
                            onToggleCharts={() => setShowCharts((prev) => !prev)}
                            showFilters={showFilters}
                            onToggleFilters={() => setShowFilters((prev) => !prev)}
                        />
                    </div>
                </div>

                {notice && (
                    <p
                        role="status"
                        className="mx-2 mb-3 rounded-lg border border-[var(--list-line)] bg-[var(--crm-surface)] px-3 py-2 text-[13px] text-[var(--crm-text)] sm:mx-4"
                    >
                        {notice}
                    </p>
                )}

                {showCharts && (
                    <dl className="mb-3 grid grid-cols-2 gap-4 rounded-lg border border-[var(--list-line)] bg-[var(--crm-surface)] px-4 py-3 sm:grid-cols-4">
                        {[
                            ['Companies in this list', itemCount],
                            ['Combined ARR on this page', formatCurrency(metrics.totalArr)],
                            ['Linked contacts on this page', metrics.totalContacts],
                            ['Linked deals on this page', metrics.totalDeals],
                        ].map(([label, value]) => (
                            <div key={label}>
                                <dt className="text-[13px] text-[var(--list-muted)]">{label}</dt>
                                <dd className="text-[20px] leading-7 text-[var(--list-ink)] tabular-nums">{value}</dd>
                            </div>
                        ))}
                    </dl>
                )}

                <div className="flex flex-1 flex-col overflow-hidden rounded-t-[4px] rounded-b-lg border border-[var(--list-line)]">
                    {showFilters && (
                        <div className="flex flex-wrap items-center gap-2 border-b border-[var(--list-line)] bg-[var(--crm-surface)] p-3">
                            <select
                                value={industryFilter}
                                onChange={(e) => applyFilters({ industry: e.target.value })}
                                aria-label="Filter by industry"
                                className={filterClass}
                            >
                                <option value="">All Industries</option>
                                {industries.map((item) => (
                                    <option key={item} value={item}>
                                        {item}
                                    </option>
                                ))}
                            </select>
                            <select
                                value={sizeFilter}
                                onChange={(e) => applyFilters({ size: e.target.value })}
                                aria-label="Filter by size"
                                className={filterClass}
                            >
                                <option value="">All Sizes</option>
                                {SIZE_OPTIONS.map((item) => (
                                    <option key={item} value={item}>
                                        {item} employees
                                    </option>
                                ))}
                            </select>
                            <select
                                value={labelFilter}
                                onChange={(e) => applyFilters({ label: e.target.value })}
                                aria-label="Filter by label"
                                className={filterClass}
                            >
                                <option value="">All Labels</option>
                                {labelOptions.map((item) => (
                                    <option key={item} value={item}>
                                        {item}
                                    </option>
                                ))}
                            </select>
                            {isFiltered && (
                                <button
                                    type="button"
                                    onClick={handleClearFilters}
                                    className="px-1 text-[13px] text-[var(--list-link)] hover:underline"
                                >
                                    Clear filters
                                </button>
                            )}
                        </div>
                    )}

                    <div className="relative overflow-x-auto">
                        <table
                            className={`w-full table-fixed text-left text-[13px] text-[var(--crm-text)] ${
                                showAllColumns ? 'min-w-[1700px]' : 'min-w-[900px]'
                            }`}
                        >
                            <thead>
                                <tr className="border-b border-[var(--list-line)] text-[var(--list-muted)]">
                                    <th scope="col" className="h-8 w-[92px] p-0 pl-[68px]">
                                        {canMutate && (
                                            <input
                                                type="checkbox"
                                                checked={
                                                    companyList.length > 0 &&
                                                    companyList.every((c) => selectedIds.includes(c.id))
                                                }
                                                onChange={toggleSelectAll}
                                                disabled={companyList.length === 0}
                                                aria-label="Select all companies"
                                                className="block h-4 w-4"
                                            />
                                        )}
                                    </th>
                                    {COMPANY_COLUMNS.map((column) => (
                                        <ColumnHeader
                                            key={column.key}
                                            column={column}
                                            sort={sort}
                                            dir={dir}
                                            onSort={handleSort}
                                        />
                                    ))}
                                    {showAllColumns &&
                                        ['Industry', 'Size', 'ARR', 'Contacts', 'Deals', 'Projects', 'Labels'].map((label) => (
                                            <th
                                                key={label}
                                                scope="col"
                                                className="h-8 truncate border-r border-[var(--list-line)] px-2 py-0 font-semibold"
                                            >
                                                {label}
                                            </th>
                                        ))}
                                    <th scope="col" className="w-[52px] p-0">
                                        <span className="sr-only">Actions</span>
                                    </th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[var(--list-line)] border-b border-[var(--list-line)]">
                                {companyList.map((company, index) => (
                                    <tr
                                        key={company.id}
                                        className="h-[38px] bg-[var(--crm-surface)] hover:bg-[var(--crm-surface-muted)] [&>td]:truncate [&>td]:px-2 [&>td]:py-0"
                                    >
                                        <td className="!px-0">
                                            <div className="flex items-center">
                                                <span className="w-[68px] pr-9 text-right text-[12px] text-[var(--list-muted)]">
                                                    {firstRow + index}
                                                </span>
                                                {canMutate && (
                                                    <input
                                                        type="checkbox"
                                                        checked={selectedIds.includes(company.id)}
                                                        onChange={() => toggleSelect(company.id)}
                                                        aria-label={`Select ${company.name}`}
                                                        className="block h-4 w-4"
                                                    />
                                                )}
                                            </div>
                                        </td>
                                        <td>
                                            <Link
                                                href={`/companies/${company.id}`}
                                                className="font-semibold text-[var(--list-link)] hover:underline"
                                            >
                                                {company.name}
                                            </Link>
                                        </td>
                                        <td>{company.phone}</td>
                                        <td>
                                            {website(company) && (
                                                <a
                                                    href={website(company)}
                                                    target="_blank"
                                                    rel="noreferrer"
                                                    className="text-[var(--list-link)] hover:underline"
                                                >
                                                    {company.website || company.domain}
                                                </a>
                                            )}
                                        </td>
                                        <td>{company.city}</td>
                                        <td>{company.state}</td>
                                        {showAllColumns && (
                                            <>
                                                <td>{company.industry}</td>
                                                <td>{company.size}</td>
                                                <td>{formatCurrency(company.arr)}</td>
                                                <td>{company.contacts_count ?? 0}</td>
                                                <td>{company.deals_count ?? 0}</td>
                                                <td>{company.projects_count ?? 0}</td>
                                                <td>{(company.labels ?? []).join(', ')}</td>
                                            </>
                                        )}
                                        <td className="!px-0 text-center">
                                            <ListMenu
                                                label={`Actions for ${company.name}`}
                                                items={[
                                                    {
                                                        label: 'View',
                                                        onSelect: () => router.visit(`/companies/${company.id}`),
                                                    },
                                                    ...(canMutate
                                                        ? [
                                                              { label: 'Edit', onSelect: () => openEditModal(company) },
                                                              {
                                                                  label: 'Delete',
                                                                  danger: true,
                                                                  onSelect: () => setDeletingCompany(company),
                                                              },
                                                          ]
                                                        : []),
                                                ]}
                                                className="inline-flex h-5 w-5 items-center justify-center rounded-full border border-[var(--list-control)] text-[var(--list-link)] hover:bg-[var(--list-hover)]"
                                            >
                                                <Caret size={8} />
                                            </ListMenu>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>

                    {companyList.length === 0 && (
                        <EmptyList
                            color="#B4BBF5"
                            title={
                                isFiltered
                                    ? 'No companies match this list'
                                    : view === 'recent'
                                      ? 'No recently viewed companies'
                                      : 'Know every company you work with'
                            }
                            text={
                                isFiltered
                                    ? 'Clear the search and filters to see more companies.'
                                    : view === 'recent'
                                      ? 'Companies you open appear here, newest first.'
                                      : 'Companies group your contacts, deals and invoices. Add one, or import them from a file.'
                            }
                            action={
                                isFiltered
                                    ? { label: 'Clear filters', onClick: handleClearFilters }
                                    : view !== 'all'
                                      ? { label: 'Show All Companies', onClick: () => applyFilters({ view: 'all' }) }
                                      : canMutate
                                        ? { label: 'Add a Company', onClick: openCreateModal }
                                        : undefined
                            }
                        />
                    )}

                    {pagination && (pagination.last_page ?? 1) > 1 && (
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--list-line)] bg-[var(--crm-surface)] px-4 py-2 text-[12px] text-[var(--list-muted)]">
                            <span>
                                Page {pagination.current_page} of {pagination.last_page} ({pagination.total} companies)
                            </span>
                            <div className="flex flex-wrap items-center gap-1">
                                {(pagination.links ?? []).map((link, idx) => (
                                    <button
                                        key={idx}
                                        type="button"
                                        disabled={!link.url}
                                        onClick={() =>
                                            link.url &&
                                            router.visit(link.url, { preserveState: true, preserveScroll: true })
                                        }
                                        className={`rounded-md border px-2.5 py-1 text-[12px] font-medium transition ${
                                            link.active
                                                ? 'border-[#0250D9] bg-[#0250D9] text-white'
                                                : 'border-[var(--list-line)] text-[var(--crm-text)] hover:bg-[var(--list-hover)] disabled:opacity-40'
                                        }`}
                                        dangerouslySetInnerHTML={{ __html: link.label }}
                                    />
                                ))}
                            </div>
                        </div>
                    )}
                </div>
            </div>

            {/* Create / Edit Modal */}
            <Modal
                open={modalOpen}
                onClose={() => setModalOpen(false)}
                title={editingCompany ? 'Edit Company' : 'New Company'}
                subtitle="Manage organization profile, website, office address, tax ID, and ARR metrics."
                maxWidth="xl"
            >
                <form onSubmit={handleSubmit} className="space-y-4">
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div className="sm:col-span-2">
                            <label className={labelClass}>Company Name *</label>
                            <input
                                type="text"
                                required
                                value={form.data.name}
                                onChange={(e) => form.setData('name', e.target.value)}
                                placeholder="Acme Cloud Inc."
                                className={inputClass}
                            />
                            {form.errors.name && (
                                <p className="mt-1 text-xs text-[#8E1F0B] dark:text-rose-400">
                                    {form.errors.name}
                                </p>
                            )}
                        </div>

                        <div>
                            <label className={labelClass}>Website URL</label>
                            <input
                                type="text"
                                value={form.data.website}
                                onChange={(e) => form.setData('website', e.target.value)}
                                placeholder="https://acmecloud.io"
                                className={inputClass}
                            />
                        </div>
                        <div>
                            <label className={labelClass}>Primary Domain</label>
                            <input
                                type="text"
                                value={form.data.domain}
                                onChange={(e) =>
                                    form.setData('domain', e.target.value)
                                }
                                placeholder="acmecloud.io"
                                className={inputClass}
                            />
                        </div>

                        <div>
                            <label className={labelClass}>Office Phone</label>
                            <input
                                type="text"
                                value={form.data.phone}
                                onChange={(e) => form.setData('phone', e.target.value)}
                                placeholder="+1 (415) 555-0190"
                                className={inputClass}
                            />
                        </div>
                        <div>
                            <label className={labelClass}>General / Billing Email</label>
                            <input
                                type="email"
                                value={form.data.email}
                                onChange={(e) => form.setData('email', e.target.value)}
                                placeholder="billing@acmecloud.io"
                                className={inputClass}
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                        <div>
                            <label className={labelClass}>Industry</label>
                            <input
                                type="text"
                                value={form.data.industry}
                                onChange={(e) =>
                                    form.setData('industry', e.target.value)
                                }
                                placeholder="SaaS / FinTech"
                                className={inputClass}
                            />
                        </div>
                        <div>
                            <label className={labelClass}>Company Size</label>
                            <select
                                value={form.data.size}
                                onChange={(e) =>
                                    form.setData('size', e.target.value)
                                }
                                className={inputClass}
                            >
                                <option value="">Select...</option>
                                {SIZE_OPTIONS.map((sz) => (
                                    <option key={sz} value={sz}>
                                        {sz}
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label className={labelClass}>ARR (USD)</label>
                            <input
                                type="number"
                                min="0"
                                step="1"
                                value={form.data.arr}
                                onChange={(e) => form.setData('arr', e.target.value)}
                                placeholder="120000"
                                className={inputClass}
                            />
                        </div>
                    </div>

                    {propertiesEnabled && (
                        <div>
                            <label className={labelClass}>
                                Property Entity Type
                            </label>
                            <select
                                value={form.data.company_type}
                                onChange={(e) =>
                                    form.setData('company_type', e.target.value)
                                }
                                className={inputClass}
                            >
                                <option value="">None (Standard B2B)</option>
                                <option value="landlord_entity">Landlord / Owner Entity</option>
                                <option value="property_management">Property Management</option>
                                <option value="brokerage">Real Estate Brokerage</option>
                                <option value="developer">Developer</option>
                                <option value="hoa_community">HOA / Community</option>
                                <option value="maintenance_vendor">Maintenance Vendor</option>
                                <option value="corporate_tenant">Corporate Tenant</option>
                            </select>
                        </div>
                    )}

                    {/* Office & Billing Address */}
                    <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/40 p-3.5 space-y-3">
                        <div className="text-[12px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)]">
                            Office &amp; Billing Address
                        </div>
                        <div>
                            <label className={labelClass}>Street / Office Address</label>
                            <input
                                type="text"
                                value={form.data.address}
                                onChange={(e) => form.setData('address', e.target.value)}
                                placeholder="Level 24, Boulevard Plaza Tower 1 / 548 Market St, Suite 4200"
                                className={inputClass}
                            />
                        </div>
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                            <div>
                                <label className={labelClass}>City</label>
                                <input
                                    type="text"
                                    value={form.data.city}
                                    onChange={(e) => form.setData('city', e.target.value)}
                                    placeholder="Dubai / San Francisco"
                                    className={inputClass}
                                />
                            </div>
                            <div>
                                <label className={labelClass}>State / Emirate</label>
                                <input
                                    type="text"
                                    value={form.data.state}
                                    onChange={(e) => form.setData('state', e.target.value)}
                                    placeholder="Dubai / CA"
                                    className={inputClass}
                                />
                            </div>
                            <div>
                                <label className={labelClass}>Postal / ZIP Code</label>
                                <input
                                    type="text"
                                    value={form.data.postal_code}
                                    onChange={(e) =>
                                        form.setData('postal_code', e.target.value)
                                    }
                                    placeholder="00000 / 94104"
                                    className={inputClass}
                                />
                            </div>
                            <div>
                                <label className={labelClass}>Country</label>
                                <input
                                    type="text"
                                    value={form.data.country}
                                    onChange={(e) =>
                                        form.setData('country', e.target.value)
                                    }
                                    placeholder="United Arab Emirates"
                                    className={inputClass}
                                />
                            </div>
                        </div>
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                            <div>
                                <label className={labelClass}>HQ Display Label</label>
                                <input
                                    type="text"
                                    value={form.data.location}
                                    onChange={(e) =>
                                        form.setData('location', e.target.value)
                                    }
                                    placeholder="Dubai, UAE"
                                    className={inputClass}
                                />
                            </div>
                            <div>
                                <label className={labelClass}>Tax ID / VAT / TRN</label>
                                <input
                                    type="text"
                                    value={form.data.tax_id}
                                    onChange={(e) => form.setData('tax_id', e.target.value)}
                                    placeholder="TRN-100293847500003"
                                    className={inputClass}
                                />
                            </div>
                            <div>
                                <label className={labelClass}>Founded Year</label>
                                <input
                                    type="number"
                                    min="1800"
                                    max="2100"
                                    value={form.data.founded_year}
                                    onChange={(e) =>
                                        form.setData('founded_year', e.target.value)
                                    }
                                    placeholder="2020"
                                    className={inputClass}
                                />
                            </div>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                            <label className={labelClass}>LinkedIn Page URL</label>
                            <input
                                type="text"
                                value={form.data.linkedin_url}
                                onChange={(e) =>
                                    form.setData('linkedin_url', e.target.value)
                                }
                                placeholder="https://linkedin.com/company/acmecloud"
                                className={inputClass}
                            />
                        </div>
                        <div>
                            <label className={labelClass}>Company Overview / Notes</label>
                            <input
                                type="text"
                                value={form.data.description}
                                onChange={(e) =>
                                    form.setData('description', e.target.value)
                                }
                                placeholder="Key account summary, products, or billing notes..."
                                className={inputClass}
                            />
                        </div>
                    </div>

                    <div className="flex justify-end gap-2 pt-2">
                        <button
                            type="button"
                            onClick={() => setModalOpen(false)}
                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-4 py-1.5 text-[12px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={form.processing}
                            className="rounded-lg bg-[var(--crm-primary)] px-4 py-1.5 text-[12px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50"
                        >
                            {form.processing
                                ? 'Saving...'
                                : editingCompany
                                  ? 'Save Changes'
                                  : 'Create Company'}
                        </button>
                    </div>
                </form>
            </Modal>

            {/* Delete Confirmation Modal */}
            <Modal
                open={Boolean(deletingCompany)}
                onClose={() => setDeletingCompany(null)}
                title="Delete Company"
                maxWidth="sm"
            >
                <p className="text-[13px] text-[var(--crm-text-muted)]">
                    Are you sure you want to delete{' '}
                    <span className="font-semibold text-[var(--crm-text)]">
                        {deletingCompany?.name}
                    </span>
                    ? Linked contacts and deals will remain unlinked.
                </p>
                <div className="mt-5 flex justify-end gap-2">
                    <button
                        type="button"
                        onClick={() => setDeletingCompany(null)}
                        className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-4 py-1.5 text-[12px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                    >
                        Cancel
                    </button>
                    <button
                        type="button"
                        onClick={handleDelete}
                        className="rounded-lg bg-[#D72C0D] px-4 py-1.5 text-[12px] font-semibold text-white hover:opacity-90"
                    >
                        Delete Company
                    </button>
                </div>
            </Modal>

            <AssignContactGroupModal
                open={groupModalOpen}
                onClose={() => setGroupModalOpen(false)}
                selectedIds={selectedContactIds}
                contactLists={contactLists}
                defaultAudienceType="contacts"
                onSuccess={() => setSelectedIds([])}
            />

            <Modal
                open={labelModalOpen}
                onClose={() => setLabelModalOpen(false)}
                title="Assign Label"
                subtitle={`For ${selectedIds.length} selected ${selectedIds.length === 1 ? 'company' : 'companies'}.`}
                maxWidth="sm"
            >
                <form
                    onSubmit={(e) => {
                        e.preventDefault();
                        saveLabel(false);
                    }}
                >
                    <label htmlFor="company-label" className={labelClass}>
                        Label
                    </label>
                    <input
                        id="company-label"
                        list="company-label-options"
                        value={label}
                        onChange={(e) => setLabel(e.target.value)}
                        maxLength={50}
                        required
                        placeholder="Choose a label or type a new one"
                        className={inputClass}
                    />
                    <datalist id="company-label-options">
                        {labelOptions.map((item) => (
                            <option key={item} value={item} />
                        ))}
                    </datalist>
                    <div className="mt-5 flex justify-end gap-2">
                        <button
                            type="button"
                            onClick={() => saveLabel(true)}
                            disabled={!label.trim()}
                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-4 py-1.5 text-[13px] font-semibold text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)] disabled:opacity-50"
                        >
                            Remove Label
                        </button>
                        <button
                            type="submit"
                            disabled={!label.trim()}
                            className="rounded-lg bg-[var(--crm-primary)] px-4 py-1.5 text-[13px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50"
                        >
                            Assign Label
                        </button>
                    </div>
                </form>
            </Modal>
        </AppLayout>
    );
}
