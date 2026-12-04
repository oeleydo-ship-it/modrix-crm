import React, { useEffect, useMemo, useState } from 'react';
import { Link, router, useForm, usePage } from '@inertiajs/react';
import {
    Building2,
    Download,
    Edit2,
    ExternalLink,
    Globe,
    Mail,
    MapPin,
    Phone,
    Plus,
    Search,
    Trash2,
    Users,
} from 'lucide-react';
import AppLayout from '@/Layouts/AppLayout';
import Badge from '@/Components/Badge';
import Modal from '@/Components/Modal';
import SplitActionImportButton from '@/Components/SplitActionImportButton';
import type { Company, PageProps } from '@/types';

interface PaginatedCompanies {
    data: Company[];
    current_page?: number;
    last_page?: number;
    total?: number;
    links?: Array<{ url: string | null; label: string; active: boolean }>;
}

interface CompaniesIndexProps {
    companies: Company[] | PaginatedCompanies;
    industries?: string[];
    filters?: {
        search?: string;
        q?: string;
        industry?: string;
        size?: string;
    };
}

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
    filters = {},
}: CompaniesIndexProps) {
    const { currentRole, moduleSetup } = usePage<PageProps>().props;
    const canMutate = currentRole !== 'viewer';
    const propertiesEnabled = moduleSetup?.modules?.properties !== false;

    const companyList: Company[] = Array.isArray(companies)
        ? companies
        : (companies?.data ?? []);
    const pagination = Array.isArray(companies) ? null : companies;

    const [search, setSearch] = useState(filters.search ?? filters.q ?? '');
    const [industryFilter, setIndustryFilter] = useState(filters.industry ?? '');
    const [sizeFilter, setSizeFilter] = useState(filters.size ?? '');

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

    useEffect(() => {
        const timer = setTimeout(() => {
            const currentSearch = filters.search ?? filters.q ?? '';
            const currentIndustry = filters.industry ?? '';
            const currentSize = filters.size ?? '';
            if (
                search === currentSearch &&
                industryFilter === currentIndustry &&
                sizeFilter === currentSize
            ) {
                return;
            }
            router.get(
                '/companies',
                {
                    search: search || undefined,
                    industry: industryFilter || undefined,
                    size: sizeFilter || undefined,
                },
                { preserveState: true, replace: true },
            );
        }, 250);
        return () => clearTimeout(timer);
    }, [search, industryFilter, sizeFilter]);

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

    const displayedCompanies = useMemo(() => {
        return companyList.filter((c) => {
            if (search) {
                const q = search.toLowerCase();
                const hit =
                    c.name.toLowerCase().includes(q) ||
                    (c.domain ?? '').toLowerCase().includes(q) ||
                    (c.website ?? '').toLowerCase().includes(q) ||
                    (c.email ?? '').toLowerCase().includes(q) ||
                    (c.phone ?? '').toLowerCase().includes(q) ||
                    (c.industry ?? '').toLowerCase().includes(q) ||
                    (c.location ?? '').toLowerCase().includes(q) ||
                    (c.address ?? '').toLowerCase().includes(q) ||
                    (c.city ?? '').toLowerCase().includes(q) ||
                    (c.country ?? '').toLowerCase().includes(q) ||
                    (c.tax_id ?? '').toLowerCase().includes(q);
                if (!hit) return false;
            }
            if (industryFilter && c.industry !== industryFilter) return false;
            if (sizeFilter && c.size !== sizeFilter) return false;
            return true;
        });
    }, [companyList, search, industryFilter, sizeFilter]);

    const metrics = useMemo(() => {
        const total = pagination?.total ?? companyList.length;
        const totalArr = displayedCompanies.reduce(
            (acc, c) => acc + Number(c.arr ?? 0),
            0,
        );
        const totalContacts = displayedCompanies.reduce(
            (acc, c) => acc + (c.contacts_count ?? 0),
            0,
        );
        const totalDeals = displayedCompanies.reduce(
            (acc, c) => acc + (c.deals_count ?? 0),
            0,
        );
        return { total, totalArr, totalContacts, totalDeals };
    }, [pagination?.total, companyList.length, displayedCompanies]);

    return (
        <AppLayout
            title="Companies"
            subtitle="Accounts, ARR tiers, and linked revenue relationships"
            headerIcon={
                <Building2 className="h-5 w-5 text-[var(--crm-text-muted)]" />
            }
            headerActions={
                <div className="flex flex-wrap items-center gap-2">
                    <a
                        href="/companies/export.csv"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[13px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                    >
                        <Download className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                        Export CSV
                    </a>
                    {canMutate && (
                        <SplitActionImportButton
                            entity="companies"
                            primaryLabel="Add Company"
                            onPrimaryClick={openCreateModal}
                            heightClass="h-8"
                        />
                    )}
                </div>
            }
        >
            <div className="space-y-4">
                {/* Metric Summary Strip */}
                <div className="polaris-card grid grid-cols-2 divide-y divide-[var(--crm-border)] sm:grid-cols-4 sm:divide-x sm:divide-y-0">
                    <div className="px-4 py-3">
                        <div className="text-[13px] font-medium text-[var(--crm-text-muted)]">
                            Total companies
                        </div>
                        <div className="mt-0.5 text-[17px] font-semibold text-[var(--crm-text)] tabular-nums">
                            {metrics.total}
                        </div>
                    </div>
                    <div className="px-4 py-3">
                        <div className="text-[13px] font-medium text-[var(--crm-text-muted)]">
                            Combined ARR (page)
                        </div>
                        <div className="mt-0.5 text-[17px] font-semibold text-[#0C5132] tabular-nums dark:text-emerald-400">
                            {formatCurrency(metrics.totalArr)}
                        </div>
                    </div>
                    <div className="px-4 py-3">
                        <div className="text-[13px] font-medium text-[var(--crm-text-muted)]">
                            Linked contacts
                        </div>
                        <div className="mt-0.5 text-[17px] font-semibold text-[var(--crm-text)] tabular-nums">
                            {metrics.totalContacts}
                        </div>
                    </div>
                    <div className="px-4 py-3">
                        <div className="text-[13px] font-medium text-[var(--crm-text-muted)]">
                            Linked deals
                        </div>
                        <div className="mt-0.5 text-[17px] font-semibold text-[var(--crm-text)] tabular-nums">
                            {metrics.totalDeals}
                        </div>
                    </div>
                </div>

                {/* Single Polaris Table Card */}
                <div className="polaris-card overflow-hidden">
                    {/* Compact Filter Bar */}
                    <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[var(--crm-border)] px-3 py-2.5">
                        <div className="flex flex-wrap items-center gap-2">
                            <button
                                type="button"
                                onClick={() => {
                                    setIndustryFilter('');
                                    setSizeFilter('');
                                }}
                                className={`rounded-lg px-2.5 py-1 text-[13px] font-medium transition ${
                                    !industryFilter && !sizeFilter
                                        ? 'bg-[var(--crm-primary)] text-[var(--crm-primary-fg)]'
                                        : 'text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]'
                                }`}
                            >
                                All
                            </button>
                            <select
                                value={industryFilter}
                                onChange={(e) => setIndustryFilter(e.target.value)}
                                className="h-8 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 text-[13px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                            >
                                <option value="">All Industries</option>
                                {industries.map((ind) => (
                                    <option key={ind} value={ind}>
                                        {ind}
                                    </option>
                                ))}
                            </select>
                            <select
                                value={sizeFilter}
                                onChange={(e) => setSizeFilter(e.target.value)}
                                className="h-8 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 text-[13px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                            >
                                <option value="">All Sizes</option>
                                {SIZE_OPTIONS.map((sz) => (
                                    <option key={sz} value={sz}>
                                        {sz} employees
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div className="relative w-full min-w-[220px] sm:w-64">
                            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--crm-text-muted)]" />
                            <input
                                type="text"
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                placeholder="Search company, domain, location..."
                                className="h-8 w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] pl-8 pr-3 text-[14px] text-[var(--crm-text)] placeholder-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none"
                            />
                        </div>
                    </div>

                    {/* Table */}
                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-[14px]">
                            <thead>
                                <tr className="border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[13px] font-medium text-[var(--crm-text-muted)]">
                                    <th className="px-3 py-2.5 pl-4 font-medium">Company</th>
                                    <th className="px-3 py-2.5 font-medium">Industry</th>
                                    <th className="px-3 py-2.5 font-medium">Size</th>
                                    <th className="px-3 py-2.5 text-right font-medium">
                                        ARR
                                    </th>
                                    <th className="px-3 py-2.5 text-center font-medium">
                                        Contacts
                                    </th>
                                    <th className="px-3 py-2.5 text-center font-medium">
                                        Deals
                                    </th>
                                    <th className="px-3 py-2.5 text-center font-medium">
                                        Projects
                                    </th>
                                    {canMutate && (
                                        <th className="px-3 py-2.5 pr-4 text-right font-medium">
                                            Actions
                                        </th>
                                    )}
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[var(--crm-border)]">
                                {displayedCompanies.length === 0 ? (
                                    <tr>
                                        <td
                                            colSpan={canMutate ? 8 : 7}
                                            className="px-4 py-10 text-center text-[14px] text-[var(--crm-text-muted)]"
                                        >
                                            No companies match your criteria.
                                        </td>
                                    </tr>
                                ) : (
                                    displayedCompanies.map((company) => (
                                        <tr
                                            key={company.id}
                                            className="transition hover:bg-[var(--crm-surface-muted)]/60"
                                        >
                                            <td className="px-3 py-2.5 pl-4">
                                                <div className="flex items-center gap-2.5">
                                                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[var(--crm-accent)]">
                                                        <Building2 className="h-4 w-4" />
                                                    </div>
                                                    <div>
                                                        <Link
                                                            href={`/companies/${company.id}`}
                                                            className="font-semibold text-[var(--crm-text)] hover:text-[var(--crm-accent)]"
                                                        >
                                                            {company.name}
                                                        </Link>
                                                        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[12px] text-[var(--crm-text-muted)]">
                                                            {(company.website || company.domain) && (
                                                                <a
                                                                    href={
                                                                        company.website
                                                                            ? company.website.startsWith('http')
                                                                                ? company.website
                                                                                : `https://${company.website}`
                                                                            : `https://${company.domain}`
                                                                    }
                                                                    target="_blank"
                                                                    rel="noreferrer"
                                                                    className="inline-flex items-center gap-1 hover:text-[var(--crm-accent)]"
                                                                >
                                                                    <Globe className="h-3 w-3" />
                                                                    {company.domain || company.website}
                                                                    <ExternalLink className="h-3 w-3" />
                                                                </a>
                                                            )}
                                                            {(company.address || company.city || company.location) && (
                                                                <span className="inline-flex items-center gap-1">
                                                                    <MapPin className="h-3 w-3" />
                                                                    {company.address
                                                                        ? `${company.address}${company.city ? `, ${company.city}` : ''}`
                                                                        : company.location ||
                                                                          [company.city, company.state, company.country]
                                                                              .filter(Boolean)
                                                                              .join(', ')}
                                                                </span>
                                                            )}
                                                            {company.phone && (
                                                                <span className="inline-flex items-center gap-1">
                                                                    <Phone className="h-3 w-3" />
                                                                    {company.phone}
                                                                </span>
                                                            )}
                                                            {company.email && (
                                                                <span className="inline-flex items-center gap-1">
                                                                    <Mail className="h-3 w-3" />
                                                                    {company.email}
                                                                </span>
                                                            )}
                                                        </div>
                                                    </div>
                                                </div>
                                            </td>
                                            <td className="px-3 py-2.5">
                                                {company.industry ? (
                                                    <Badge variant="neutral">
                                                        {company.industry}
                                                    </Badge>
                                                ) : (
                                                    <span className="text-[13px] text-[var(--crm-text-muted)]">
                                                        —
                                                    </span>
                                                )}
                                            </td>
                                            <td className="px-3 py-2.5 text-[13px] text-[var(--crm-text-muted)]">
                                                {company.size || '—'}
                                            </td>
                                            <td className="px-3 py-2.5 text-right font-semibold text-[#0C5132] tabular-nums dark:text-emerald-400">
                                                {formatCurrency(company.arr)}
                                            </td>
                                            <td className="px-3 py-2.5 text-center text-[13px] text-[var(--crm-text)] tabular-nums">
                                                <span className="inline-flex items-center gap-1">
                                                    <Users className="h-3 w-3 text-[var(--crm-text-muted)]" />
                                                    {company.contacts_count ?? 0}
                                                </span>
                                            </td>
                                            <td className="px-3 py-2.5 text-center text-[13px] text-[var(--crm-text)] tabular-nums">
                                                {company.deals_count ?? 0}
                                            </td>
                                            <td className="px-3 py-2.5 text-center text-[13px] text-[var(--crm-text)] tabular-nums">
                                                {company.projects_count ?? 0}
                                            </td>
                                            {canMutate && (
                                                <td className="px-3 py-2.5 pr-4 text-right">
                                                    <div className="inline-flex items-center gap-1">
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                openEditModal(company)
                                                            }
                                                            className="rounded-lg p-1.5 text-[var(--crm-text-muted)] transition hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                                                            title="Edit company"
                                                        >
                                                            <Edit2 className="h-3.5 w-3.5" />
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                setDeletingCompany(
                                                                    company,
                                                                )
                                                            }
                                                            className="rounded-lg p-1.5 text-[var(--crm-text-muted)] transition hover:bg-[#FEE8EB] hover:text-[#8E1F0B] dark:hover:bg-rose-500/15 dark:hover:text-rose-400"
                                                            title="Delete company"
                                                        >
                                                            <Trash2 className="h-3.5 w-3.5" />
                                                        </button>
                                                    </div>
                                                </td>
                                            )}
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>

                    {pagination?.links &&
                        pagination.last_page &&
                        pagination.last_page > 1 && (
                            <div className="flex items-center justify-between border-t border-[var(--crm-border)] px-4 py-2.5">
                                <span className="text-[12px] text-[var(--crm-text-muted)]">
                                    Page {pagination.current_page} of{' '}
                                    {pagination.last_page}
                                </span>
                                <div className="flex items-center gap-1">
                                    {pagination.links.map((link, idx) => (
                                        <button
                                            key={idx}
                                            type="button"
                                            disabled={!link.url}
                                            onClick={() =>
                                                link.url &&
                                                router.visit(link.url, {
                                                    preserveState: true,
                                                })
                                            }
                                            className={`rounded-lg px-2.5 py-1 text-[12px] transition ${
                                                link.active
                                                    ? 'bg-[var(--crm-primary)] font-semibold text-[var(--crm-primary-fg)]'
                                                    : link.url
                                                      ? 'text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]'
                                                      : 'cursor-not-allowed text-[var(--crm-text-muted)] opacity-45'
                                            }`}
                                            dangerouslySetInnerHTML={{
                                                __html: link.label,
                                            }}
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
        </AppLayout>
    );
}
