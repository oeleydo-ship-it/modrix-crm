import React, { useMemo, useRef, useState } from 'react';
import { Link, router, usePage } from '@inertiajs/react';
import {
    Download,
    ExternalLink,
    Eye,
    EyeOff,
    File as FileIcon,
    FileText,
    Film,
    FolderOpen,
    HardDrive,
    Image as ImageIcon,
    LayoutGrid,
    List,
    Play,
    Plus,
    Receipt,
    Save,
    Search,
    Trash2,
    Upload,
    X,
} from 'lucide-react';
import AppLayout from '@/Layouts/AppLayout';
import Badge, { type BadgeVariant } from '@/Components/Badge';
import Modal from '@/Components/Modal';
import type { PageProps } from '@/types';
import type {
    FileAttachableType,
    FileAttachmentRecord,
    MediaCategory,
} from '@/types/records';

interface MediaKpis {
    totalFiles: number;
    totalBytes: number;
    readableTotalSize: string;
    photosCount: number;
    pdfsCount: number;
    videosCount: number;
    receiptsCount: number;
}

interface MediaEntities {
    companies: Array<{ id: number; name: string }>;
    projects: Array<{ id: number; name: string }>;
    deals: Array<{ id: number; title: string }>;
    contracts: Array<{ id: number; number: string; title: string }>;
    expenses: Array<{ id: number; vendor: string | null; category: string; amount: number | string }>;
    tickets: Array<{ id: number; number: string; subject: string }>;
}

interface MediaIndexProps {
    files: FileAttachmentRecord[];
    kpis: MediaKpis;
    folders: string[];
    entities: MediaEntities;
    filters?: {
        search?: string;
        category?: string;
        folder?: string;
        entity_type?: string;
    };
}

const CATEGORY_TABS: Array<{ key: string; label: string }> = [
    { key: '', label: 'All Media' },
    { key: 'photo', label: 'Photos' },
    { key: 'pdf', label: 'PDFs' },
    { key: 'video', label: 'Videos' },
    { key: 'receipt', label: 'Receipts' },
    { key: 'document', label: 'Documents' },
    { key: 'client_visible', label: 'Client Shared' },
];

const CATEGORY_BADGE: Record<string, { label: string; variant: BadgeVariant }> = {
    photo: { label: 'Photo', variant: 'sky' },
    pdf: { label: 'PDF', variant: 'rose' },
    video: { label: 'Video', variant: 'indigo' },
    receipt: { label: 'Receipt', variant: 'emerald' },
    document: { label: 'Document', variant: 'neutral' },
    other: { label: 'Other', variant: 'neutral' },
};

const QUICK_FOLDERS = [
    'General',
    'Receipts',
    'Contracts',
    'Brand Assets',
    'Project Deliverables',
    'Videos',
];

function formatBytes(bytes: number): string {
    if (!bytes || bytes < 1024) return `${Math.max(0, bytes || 0)} B`;
    const units = ['KB', 'MB', 'GB'];
    let value = bytes / 1024;
    let idx = 0;
    while (value >= 1024 && idx < units.length - 1) {
        value /= 1024;
        idx += 1;
    }
    return `${value.toFixed(value >= 10 ? 1 : 2)} ${units[idx]}`;
}

function isImageFile(file: FileAttachmentRecord): boolean {
    const mime = (file.mime_type ?? '').toLowerCase();
    const ext = file.original_name.split('.').pop()?.toLowerCase() ?? '';
    return (
        file.category === 'photo' ||
        mime.startsWith('image/') ||
        ['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg', 'bmp', 'avif'].includes(ext)
    );
}

function isVideoFile(file: FileAttachmentRecord): boolean {
    const mime = (file.mime_type ?? '').toLowerCase();
    const ext = file.original_name.split('.').pop()?.toLowerCase() ?? '';
    return (
        file.category === 'video' ||
        mime.startsWith('video/') ||
        ['mp4', 'webm', 'mov', 'm4v'].includes(ext)
    );
}

function isPdfFile(file: FileAttachmentRecord): boolean {
    const mime = (file.mime_type ?? '').toLowerCase();
    const ext = file.original_name.split('.').pop()?.toLowerCase() ?? '';
    return file.category === 'pdf' || mime === 'application/pdf' || ext === 'pdf';
}

const inputClass =
    'h-10 w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 text-[14px] text-[var(--crm-text)] placeholder-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]';

const labelClass = 'mb-1.5 block text-[13px] font-medium text-[var(--crm-text)]';

export default function MediaIndex({
    files = [],
    kpis = {
        totalFiles: 0,
        totalBytes: 0,
        readableTotalSize: '0 B',
        photosCount: 0,
        pdfsCount: 0,
        videosCount: 0,
        receiptsCount: 0,
    },
    folders = [],
    entities = {
        companies: [],
        projects: [],
        deals: [],
        contracts: [],
        expenses: [],
        tickets: [],
    },
    filters = {},
}: MediaIndexProps) {
    const { currentRole } = usePage<PageProps>().props;
    const canEdit = currentRole !== 'viewer';

    const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
    const [search, setSearch] = useState(filters.search ?? '');
    const [categoryFilter, setCategoryFilter] = useState(filters.category ?? '');
    const [folderFilter, setFolderFilter] = useState(filters.folder ?? '');
    const [entityTypeFilter, setEntityTypeFilter] = useState(
        filters.entity_type ?? '',
    );

    // Upload Modal State
    const fileInputRef = useRef<HTMLInputElement>(null);
    const [uploadOpen, setUploadOpen] = useState(false);
    const [dragging, setDragging] = useState(false);
    const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
    const [uploadCategory, setUploadCategory] = useState<string>('auto');
    const [uploadFolder, setUploadFolder] = useState<string>('');
    const [attachableType, setAttachableType] =
        useState<FileAttachableType>('workspace');
    const [attachableId, setAttachableId] = useState<string>('');
    const [description, setDescription] = useState<string>('');
    const [visibleToClient, setVisibleToClient] = useState<boolean>(false);
    const [uploading, setUploading] = useState<boolean>(false);

    // Preview & Inspector Modal State
    const [activeFile, setActiveFile] = useState<FileAttachmentRecord | null>(null);
    const [editCategory, setEditCategory] = useState<MediaCategory>('document');
    const [editFolder, setEditFolder] = useState<string>('');
    const [editDescription, setEditDescription] = useState<string>('');
    const [editVisible, setEditVisible] = useState<boolean>(false);
    const [savingMeta, setSavingMeta] = useState<boolean>(false);

    const openInspector = (file: FileAttachmentRecord) => {
        setActiveFile(file);
        setEditCategory((file.category as MediaCategory) || 'document');
        setEditFolder(file.folder ?? '');
        setEditDescription(file.description ?? '');
        setEditVisible(Boolean(file.visible_to_client));
    };

    const filteredFiles = useMemo(() => {
        const q = search.trim().toLowerCase();
        return files.filter((file) => {
            if (categoryFilter) {
                if (categoryFilter === 'client_visible') {
                    if (!file.visible_to_client) return false;
                } else if ((file.category ?? 'document') !== categoryFilter) {
                    return false;
                }
            }
            if (folderFilter && (file.folder ?? '') !== folderFilter) {
                return false;
            }
            if (entityTypeFilter && file.attachable_type !== entityTypeFilter) {
                return false;
            }
            if (q) {
                const hay = [
                    file.original_name,
                    file.description ?? '',
                    file.folder ?? '',
                    file.target_label ?? '',
                    file.mime_type ?? '',
                ]
                    .join(' ')
                    .toLowerCase();
                if (!hay.includes(q)) return false;
            }
            return true;
        });
    }, [files, search, categoryFilter, folderFilter, entityTypeFilter]);

    const handleFilesSelected = (fileList: FileList | null) => {
        if (!fileList || fileList.length === 0) return;
        setSelectedFiles((prev) => [...prev, ...Array.from(fileList)]);
    };

    const handleUploadSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (selectedFiles.length === 0 || !canEdit) return;

        const formData = new FormData();
        selectedFiles.forEach((f) => {
            formData.append('files[]', f);
        });
        formData.append('attachable_type', attachableType);
        if (attachableType !== 'workspace' && attachableId) {
            formData.append('attachable_id', attachableId);
        }
        formData.append('category', uploadCategory);
        if (uploadFolder.trim()) {
            formData.append('folder', uploadFolder.trim());
        }
        if (description.trim()) {
            formData.append('description', description.trim());
        }
        formData.append('visible_to_client', visibleToClient ? '1' : '0');

        setUploading(true);
        router.post('/files', formData, {
            forceFormData: true,
            preserveScroll: true,
            onSuccess: () => {
                setUploadOpen(false);
                setSelectedFiles([]);
                setUploadCategory('auto');
                setUploadFolder('');
                setAttachableType('workspace');
                setAttachableId('');
                setDescription('');
                setVisibleToClient(false);
                if (fileInputRef.current) {
                    fileInputRef.current.value = '';
                }
            },
            onFinish: () => setUploading(false),
        });
    };

    const handleSaveMetadata = (e: React.FormEvent) => {
        e.preventDefault();
        if (!activeFile || !canEdit) return;
        setSavingMeta(true);
        router.put(
            `/files/${activeFile.id}`,
            {
                category: editCategory,
                folder: editFolder.trim() || null,
                description: editDescription.trim() || null,
                visible_to_client: editVisible,
            },
            {
                preserveScroll: true,
                onSuccess: () => setActiveFile(null),
                onFinish: () => setSavingMeta(false),
            },
        );
    };

    const handleToggleClient = (fileId: number) => {
        if (!canEdit) return;
        router.patch(`/files/${fileId}/toggle-client`, {}, { preserveScroll: true });
    };

    const handleDelete = (fileId: number) => {
        if (!canEdit) return;
        router.delete(`/files/${fileId}`, {
            preserveScroll: true,
            onSuccess: () => {
                if (activeFile?.id === fileId) {
                    setActiveFile(null);
                }
            },
        });
    };

    return (
        <AppLayout
            title="Media Library & Files"
            subtitle="Centralized media manager for photos, PDFs, videos, expense receipts, and client deliverables."
            headerIcon={<FolderOpen className="h-5 w-5 text-[var(--crm-text-muted)]" />}
            headerActions={
                <div className="flex flex-wrap items-center gap-2">
                    <div
                        className="inline-flex items-center rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] p-0.5"
                        role="group"
                        aria-label="Media display mode"
                    >
                        <button
                            type="button"
                            onClick={() => setViewMode('grid')}
                            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[13px] font-medium transition ${
                                viewMode === 'grid'
                                    ? 'bg-[var(--crm-primary)] text-[var(--crm-primary-fg)]'
                                    : 'text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]'
                            }`}
                        >
                            <LayoutGrid className="h-3.5 w-3.5" />
                            Grid
                        </button>
                        <button
                            type="button"
                            onClick={() => setViewMode('list')}
                            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[13px] font-medium transition ${
                                viewMode === 'list'
                                    ? 'bg-[var(--crm-primary)] text-[var(--crm-primary-fg)]'
                                    : 'text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]'
                            }`}
                        >
                            <List className="h-3.5 w-3.5" />
                            List
                        </button>
                    </div>

                    {canEdit && (
                        <button
                            type="button"
                            onClick={() => setUploadOpen(true)}
                            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3.5 text-[13px] font-semibold text-[var(--crm-primary-fg)] transition hover:opacity-90"
                        >
                            <Plus className="h-4 w-4" />
                            Upload Media
                        </button>
                    )}
                </div>
            }
        >
            <div className="space-y-4">
                {/* KPI Strip */}
                <div className="polaris-card grid grid-cols-2 divide-y divide-[var(--crm-border)] sm:grid-cols-4 sm:divide-x sm:divide-y-0">
                    <div className="px-4 py-3.5">
                        <div className="flex items-center justify-between text-[13px] font-medium text-[var(--crm-text-muted)]">
                            <span>Total Assets &amp; Storage</span>
                            <HardDrive className="h-4 w-4 text-[var(--crm-text-muted)]" />
                        </div>
                        <div className="mt-1 flex items-baseline gap-2">
                            <span className="text-[17px] font-semibold tabular-nums text-[var(--crm-text)]">
                                {kpis.totalFiles}
                            </span>
                            <span className="text-[12px] text-[var(--crm-text-muted)]">
                                ({kpis.readableTotalSize})
                            </span>
                        </div>
                    </div>

                    <div className="px-4 py-3.5">
                        <div className="flex items-center justify-between text-[13px] font-medium text-[var(--crm-text-muted)]">
                            <span>Photos &amp; Images</span>
                            <ImageIcon className="h-4 w-4 text-sky-500" />
                        </div>
                        <div className="mt-1 text-[17px] font-semibold tabular-nums text-[var(--crm-text)]">
                            {kpis.photosCount}
                        </div>
                    </div>

                    <div className="px-4 py-3.5">
                        <div className="flex items-center justify-between text-[13px] font-medium text-[var(--crm-text-muted)]">
                            <span>PDFs &amp; Documents</span>
                            <FileText className="h-4 w-4 text-rose-500" />
                        </div>
                        <div className="mt-1 text-[17px] font-semibold tabular-nums text-[var(--crm-text)]">
                            {kpis.pdfsCount}
                        </div>
                    </div>

                    <div className="px-4 py-3.5">
                        <div className="flex items-center justify-between text-[13px] font-medium text-[var(--crm-text-muted)]">
                            <span>Videos &amp; Receipts</span>
                            <Receipt className="h-4 w-4 text-emerald-500" />
                        </div>
                        <div className="mt-1 flex items-baseline gap-2 text-[17px] font-semibold tabular-nums text-[var(--crm-text)]">
                            <span>{kpis.videosCount} videos</span>
                            <span className="text-[13px] font-normal text-[var(--crm-text-muted)]">
                                · {kpis.receiptsCount} receipts
                            </span>
                        </div>
                    </div>
                </div>

                {/* Filter Bar */}
                <div className="polaris-card flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                        {CATEGORY_TABS.map((tab) => {
                            const active = categoryFilter === tab.key;
                            return (
                                <button
                                    key={tab.key || 'all'}
                                    type="button"
                                    onClick={() => setCategoryFilter(tab.key)}
                                    className={`rounded-lg px-2.5 py-1 text-[13px] font-medium transition ${
                                        active
                                            ? 'bg-[var(--crm-primary)] text-[var(--crm-primary-fg)]'
                                            : 'text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]'
                                    }`}
                                >
                                    {tab.label}
                                </button>
                            );
                        })}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <select
                            value={folderFilter}
                            onChange={(e) => setFolderFilter(e.target.value)}
                            className="h-8 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 text-[13px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                        >
                            <option value="">All Folders</option>
                            {folders.map((f) => (
                                <option key={f} value={f}>
                                    Folder: {f}
                                </option>
                            ))}
                        </select>

                        <select
                            value={entityTypeFilter}
                            onChange={(e) => setEntityTypeFilter(e.target.value)}
                            className="h-8 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 text-[13px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                        >
                            <option value="">All Sources</option>
                            <option value="workspace">Workspace Library</option>
                            <option value="company">Companies</option>
                            <option value="project">Projects</option>
                            <option value="deal">Deals</option>
                            <option value="contract">Contracts</option>
                            <option value="expense">Expenses</option>
                            <option value="ticket">Tickets</option>
                        </select>

                        <div className="relative w-full sm:w-64">
                            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--crm-text-muted)]" />
                            <input
                                type="text"
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                placeholder="Search photos, PDFs, receipts..."
                                className="h-8 w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] pl-8 pr-3 text-[13px] text-[var(--crm-text)] placeholder-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none"
                            />
                        </div>
                    </div>
                </div>

                {/* Empty State */}
                {filteredFiles.length === 0 ? (
                    <div className="polaris-card flex flex-col items-center justify-center px-6 py-14 text-center">
                        <FolderOpen className="h-10 w-10 text-[var(--crm-text-muted)] opacity-60" />
                        <h3 className="mt-3 text-[15px] font-semibold text-[var(--crm-text)]">
                            No media files match your filters
                        </h3>
                        <p className="mt-1 max-w-md text-[13px] text-[var(--crm-text-muted)]">
                            Upload photos, PDFs, videos, or receipts to organize your workspace assets and share deliverables with clients.
                        </p>
                        {canEdit && (
                            <button
                                type="button"
                                onClick={() => setUploadOpen(true)}
                                className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-4 py-2 text-[13px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90"
                            >
                                <Upload className="h-4 w-4" />
                                Upload Media Files
                            </button>
                        )}
                    </div>
                ) : viewMode === 'grid' ? (
                    /* GRID VIEW */
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                        {filteredFiles.map((file) => {
                            const catMeta =
                                CATEGORY_BADGE[file.category ?? 'document'] ??
                                CATEGORY_BADGE.document;
                            const isImg = isImageFile(file);
                            const isVid = isVideoFile(file);
                            const isPdf = isPdfFile(file);
                            const previewUrl =
                                file.preview_url ?? `/files/${file.id}/preview`;

                            return (
                                <div
                                    key={file.id}
                                    className="polaris-card group flex flex-col overflow-hidden transition hover:border-[var(--crm-border-strong)]"
                                >
                                    {/* Visual Thumbnail Area */}
                                    <div
                                        onClick={() => openInspector(file)}
                                        role="button"
                                        tabIndex={0}
                                        onKeyDown={(e) => {
                                            if (e.key === 'Enter' || e.key === ' ') {
                                                e.preventDefault();
                                                openInspector(file);
                                            }
                                        }}
                                        className="relative flex h-44 cursor-pointer items-center justify-center overflow-hidden border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)]"
                                    >
                                        {isImg ? (
                                            <img
                                                src={previewUrl}
                                                alt={file.original_name}
                                                className="h-full w-full object-cover transition duration-200 group-hover:scale-105"
                                                loading="lazy"
                                            />
                                        ) : isVid ? (
                                            <div className="relative flex h-full w-full items-center justify-center bg-slate-900">
                                                <video
                                                    src={previewUrl}
                                                    preload="metadata"
                                                    muted
                                                    className="h-full w-full object-cover opacity-80"
                                                />
                                                <div className="absolute inset-0 flex items-center justify-center">
                                                    <span className="flex h-11 w-11 items-center justify-center rounded-full bg-black/65 text-white shadow-md">
                                                        <Play className="h-5 w-5 fill-current" />
                                                    </span>
                                                </div>
                                            </div>
                                        ) : isPdf ? (
                                            <div className="flex flex-col items-center gap-2 text-rose-500">
                                                <FileText className="h-12 w-12" />
                                                <span className="rounded bg-rose-500/10 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wider">
                                                    PDF Document
                                                </span>
                                            </div>
                                        ) : file.category === 'receipt' ? (
                                            <div className="flex flex-col items-center gap-2 text-emerald-600 dark:text-emerald-400">
                                                <Receipt className="h-12 w-12" />
                                                <span className="rounded bg-emerald-500/10 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wider">
                                                    Receipt / Voucher
                                                </span>
                                            </div>
                                        ) : (
                                            <div className="flex flex-col items-center gap-2 text-[var(--crm-text-muted)]">
                                                <FileIcon className="h-12 w-12" />
                                                <span className="text-[11px] font-medium uppercase">
                                                    {file.original_name.split('.').pop() || 'FILE'}
                                                </span>
                                            </div>
                                        )}

                                        {/* Top Badges Overlay */}
                                        <div className="absolute left-2.5 top-2.5 flex flex-wrap items-center gap-1.5">
                                            <Badge variant={catMeta.variant} size="sm">
                                                {catMeta.label}
                                            </Badge>
                                            {file.folder && (
                                                <Badge variant="neutral" size="sm">
                                                    {file.folder}
                                                </Badge>
                                            )}
                                        </div>

                                        {file.visible_to_client && (
                                            <div className="absolute right-2.5 top-2.5">
                                                <Badge variant="emerald" size="sm">
                                                    Client
                                                </Badge>
                                            </div>
                                        )}
                                    </div>

                                    {/* Card Details */}
                                    <div className="flex flex-1 flex-col justify-between p-3.5">
                                        <div>
                                            <button
                                                type="button"
                                                onClick={() => openInspector(file)}
                                                className="block w-full truncate text-left text-[14px] font-semibold text-[var(--crm-text)] hover:text-[var(--crm-accent)]"
                                                title={file.original_name}
                                            >
                                                {file.original_name}
                                            </button>

                                            <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-[12px] text-[var(--crm-text-muted)]">
                                                <span>
                                                    {file.readable_size ??
                                                        formatBytes(file.size_bytes)}
                                                </span>
                                                {file.target_label && (
                                                    file.target_url ? (
                                                        <Link
                                                            href={file.target_url}
                                                            className="truncate font-medium text-[var(--crm-accent)] hover:underline"
                                                        >
                                                            {file.target_label}
                                                        </Link>
                                                    ) : (
                                                        <span className="truncate">
                                                            {file.target_label}
                                                        </span>
                                                    )
                                                )}
                                            </div>

                                            {file.description && (
                                                <p className="mt-1.5 line-clamp-2 text-[12px] text-[var(--crm-text-muted)]">
                                                    {file.description}
                                                </p>
                                            )}
                                        </div>

                                        <div className="mt-3 flex items-center justify-between border-t border-[var(--crm-border)] pt-2.5">
                                            <span className="truncate text-[11px] text-[var(--crm-text-muted)]">
                                                {file.uploader?.name ?? 'Workspace'}
                                            </span>
                                            <div className="flex items-center gap-1">
                                                <button
                                                    type="button"
                                                    onClick={() => openInspector(file)}
                                                    className="rounded-md p-1.5 text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                                                    title="Preview & Inspect"
                                                >
                                                    <Eye className="h-3.5 w-3.5" />
                                                </button>
                                                <a
                                                    href={`/files/${file.id}/download`}
                                                    className="rounded-md p-1.5 text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                                                    title="Download"
                                                >
                                                    <Download className="h-3.5 w-3.5" />
                                                </a>
                                                {canEdit && (
                                                    <button
                                                        type="button"
                                                        onClick={() => handleDelete(file.id)}
                                                        className="rounded-md p-1.5 text-[var(--crm-text-muted)] hover:bg-rose-500/10 hover:text-[#8E1F0B]"
                                                        title="Delete"
                                                    >
                                                        <Trash2 className="h-3.5 w-3.5" />
                                                    </button>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                ) : (
                    /* LIST VIEW */
                    <div className="polaris-card overflow-hidden">
                        <div className="overflow-x-auto">
                            <table className="w-full border-collapse text-left text-[14px]">
                                <thead>
                                    <tr className="border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[12px] font-semibold uppercase tracking-wide text-[var(--crm-text-muted)]">
                                        <th className="px-4 py-3">File</th>
                                        <th className="px-4 py-3">Category</th>
                                        <th className="px-4 py-3">Folder</th>
                                        <th className="px-4 py-3">Linked Record</th>
                                        <th className="px-4 py-3">Size</th>
                                        <th className="px-4 py-3">Visibility</th>
                                        <th className="px-4 py-3 text-right">Actions</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-[var(--crm-border)]">
                                    {filteredFiles.map((file) => {
                                        const catMeta =
                                            CATEGORY_BADGE[file.category ?? 'document'] ??
                                            CATEGORY_BADGE.document;
                                        return (
                                            <tr
                                                key={file.id}
                                                className="transition hover:bg-[var(--crm-surface-muted)]/60"
                                            >
                                                <td className="px-4 py-3">
                                                    <button
                                                        type="button"
                                                        onClick={() => openInspector(file)}
                                                        className="font-semibold text-[var(--crm-text)] hover:text-[var(--crm-accent)] hover:underline"
                                                    >
                                                        {file.original_name}
                                                    </button>
                                                    {file.description && (
                                                        <div className="mt-0.5 text-[12px] text-[var(--crm-text-muted)]">
                                                            {file.description}
                                                        </div>
                                                    )}
                                                </td>
                                                <td className="px-4 py-3">
                                                    <Badge variant={catMeta.variant} size="sm">
                                                        {catMeta.label}
                                                    </Badge>
                                                </td>
                                                <td className="px-4 py-3 text-[13px] text-[var(--crm-text-muted)]">
                                                    {file.folder || '—'}
                                                </td>
                                                <td className="px-4 py-3 text-[13px]">
                                                    {file.target_url ? (
                                                        <Link
                                                            href={file.target_url}
                                                            className="font-medium text-[var(--crm-accent)] hover:underline"
                                                        >
                                                            {file.target_label}
                                                        </Link>
                                                    ) : (
                                                        <span className="text-[var(--crm-text-muted)]">
                                                            {file.target_label || 'Workspace'}
                                                        </span>
                                                    )}
                                                </td>
                                                <td className="px-4 py-3 text-[13px] tabular-nums text-[var(--crm-text-muted)]">
                                                    {file.readable_size ??
                                                        formatBytes(file.size_bytes)}
                                                </td>
                                                <td className="px-4 py-3">
                                                    <Badge
                                                        variant={
                                                            file.visible_to_client
                                                                ? 'emerald'
                                                                : 'neutral'
                                                        }
                                                        size="sm"
                                                    >
                                                        {file.visible_to_client
                                                            ? 'Client Visible'
                                                            : 'Internal'}
                                                    </Badge>
                                                </td>
                                                <td className="px-4 py-3 text-right">
                                                    <div className="inline-flex items-center gap-1.5">
                                                        <button
                                                            type="button"
                                                            onClick={() => openInspector(file)}
                                                            className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 text-[12px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                                        >
                                                            <Eye className="h-3.5 w-3.5 text-[var(--crm-accent)]" />
                                                            Preview
                                                        </button>
                                                        {canEdit && (
                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    handleToggleClient(file.id)
                                                                }
                                                                className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 text-[12px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                                            >
                                                                {file.visible_to_client ? (
                                                                    <EyeOff className="h-3.5 w-3.5" />
                                                                ) : (
                                                                    <Eye className="h-3.5 w-3.5" />
                                                                )}
                                                            </button>
                                                        )}
                                                        <a
                                                            href={`/files/${file.id}/download`}
                                                            className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 text-[12px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                                        >
                                                            <Download className="h-3.5 w-3.5" />
                                                        </a>
                                                        {canEdit && (
                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    handleDelete(file.id)
                                                                }
                                                                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--crm-text-muted)] hover:bg-rose-500/10 hover:text-[#8E1F0B]"
                                                            >
                                                                <Trash2 className="h-3.5 w-3.5" />
                                                            </button>
                                                        )}
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}
            </div>

            {/* Multi-File Upload Modal */}
            <Modal
                open={uploadOpen}
                onClose={() => setUploadOpen(false)}
                title="Upload Media & Files"
                subtitle="Upload photos, PDFs, videos, receipts, or documents to your workspace or link them to a CRM record."
                maxWidth="xl"
            >
                <form onSubmit={handleUploadSubmit} className="space-y-4">
                    {/* Dropzone */}
                    <div
                        onDragOver={(e) => {
                            e.preventDefault();
                            setDragging(true);
                        }}
                        onDragLeave={() => setDragging(false)}
                        onDrop={(e) => {
                            e.preventDefault();
                            setDragging(false);
                            handleFilesSelected(e.dataTransfer.files);
                        }}
                        onClick={() => fileInputRef.current?.click()}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                fileInputRef.current?.click();
                            }
                        }}
                        className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-7 text-center transition ${
                            dragging
                                ? 'border-[var(--crm-accent)] bg-[var(--crm-surface-muted)]'
                                : 'border-[var(--crm-border-strong)] bg-[var(--crm-surface-muted)]/50 hover:border-[var(--crm-accent)]'
                        }`}
                    >
                        <input
                            ref={fileInputRef}
                            type="file"
                            multiple
                            accept="image/*,video/*,application/pdf,.doc,.docx,.xls,.xlsx,.csv,.txt,.zip"
                            className="hidden"
                            onChange={(e) => handleFilesSelected(e.target.files)}
                        />
                        <Upload className="h-7 w-7 text-[var(--crm-accent)]" />
                        <p className="mt-2 text-[14px] font-semibold text-[var(--crm-text)]">
                            Drop photos, PDFs, videos, or receipts here, or click to browse
                        </p>
                        <p className="mt-1 text-[12px] text-[var(--crm-text-muted)]">
                            Supports JPG, PNG, WEBP, SVG, PDF, MP4, WEBM, MOV, DOCX, XLSX, CSV (up to 50 MB per file)
                        </p>
                    </div>

                    {/* Selected Files Queue */}
                    {selectedFiles.length > 0 && (
                        <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/40 p-3 space-y-2">
                            <div className="flex items-center justify-between text-[12px] font-semibold text-[var(--crm-text)]">
                                <span>Selected Files ({selectedFiles.length})</span>
                                <button
                                    type="button"
                                    onClick={() => setSelectedFiles([])}
                                    className="text-xs text-[#8E1F0B] hover:underline"
                                >
                                    Clear All
                                </button>
                            </div>
                            <div className="max-h-36 divide-y divide-[var(--crm-border)] overflow-y-auto rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)]">
                                {selectedFiles.map((f, idx) => (
                                    <div
                                        key={`${f.name}-${idx}`}
                                        className="flex items-center justify-between px-3 py-1.5 text-[13px]"
                                    >
                                        <span className="truncate font-medium text-[var(--crm-text)]">
                                            {f.name}
                                        </span>
                                        <div className="flex items-center gap-2">
                                            <span className="text-[12px] text-[var(--crm-text-muted)]">
                                                {formatBytes(f.size)}
                                            </span>
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    setSelectedFiles((prev) =>
                                                        prev.filter((_, i) => i !== idx),
                                                    )
                                                }
                                                className="text-[var(--crm-text-muted)] hover:text-[#8E1F0B]"
                                            >
                                                <X className="h-3.5 w-3.5" />
                                            </button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                            <label className={labelClass}>Media Category</label>
                            <select
                                value={uploadCategory}
                                onChange={(e) => setUploadCategory(e.target.value)}
                                className={inputClass}
                            >
                                <option value="auto">Auto-detect from file</option>
                                <option value="photo">Photo / Image</option>
                                <option value="pdf">PDF Document</option>
                                <option value="video">Video</option>
                                <option value="receipt">Receipt / Expense Voucher</option>
                                <option value="document">General Document</option>
                            </select>
                        </div>

                        <div>
                            <label className={labelClass}>Folder</label>
                            <input
                                type="text"
                                list="media-folder-suggestions"
                                value={uploadFolder}
                                onChange={(e) => setUploadFolder(e.target.value)}
                                placeholder="e.g., Receipts, Contracts, Brand Assets"
                                className={inputClass}
                            />
                            <datalist id="media-folder-suggestions">
                                {Array.from(new Set([...QUICK_FOLDERS, ...folders])).map(
                                    (f) => (
                                        <option key={f} value={f} />
                                    ),
                                )}
                            </datalist>
                        </div>

                        <div>
                            <label className={labelClass}>Link to Record Type</label>
                            <select
                                value={attachableType}
                                onChange={(e) => {
                                    setAttachableType(
                                        e.target.value as FileAttachableType,
                                    );
                                    setAttachableId('');
                                }}
                                className={inputClass}
                            >
                                <option value="workspace">Workspace Media Library (General)</option>
                                <option value="company">Company</option>
                                <option value="project">Project</option>
                                <option value="deal">Deal</option>
                                <option value="contract">Contract</option>
                                <option value="expense">Expense / Receipt</option>
                                <option value="ticket">Support Ticket</option>
                            </select>
                        </div>

                        {attachableType !== 'workspace' && (
                            <div>
                                <label className={labelClass}>Select Target Record *</label>
                                <select
                                    required
                                    value={attachableId}
                                    onChange={(e) => setAttachableId(e.target.value)}
                                    className={inputClass}
                                >
                                    <option value="">Choose record...</option>
                                    {attachableType === 'company' &&
                                        entities.companies.map((c) => (
                                            <option key={c.id} value={c.id}>
                                                {c.name}
                                            </option>
                                        ))}
                                    {attachableType === 'project' &&
                                        entities.projects.map((p) => (
                                            <option key={p.id} value={p.id}>
                                                {p.name}
                                            </option>
                                        ))}
                                    {attachableType === 'deal' &&
                                        entities.deals.map((d) => (
                                            <option key={d.id} value={d.id}>
                                                {d.title}
                                            </option>
                                        ))}
                                    {attachableType === 'contract' &&
                                        entities.contracts.map((c) => (
                                            <option key={c.id} value={c.id}>
                                                {c.number} — {c.title}
                                            </option>
                                        ))}
                                    {attachableType === 'expense' &&
                                        entities.expenses.map((ex) => (
                                            <option key={ex.id} value={ex.id}>
                                                {ex.vendor || ex.category} (${ex.amount})
                                            </option>
                                        ))}
                                    {attachableType === 'ticket' &&
                                        entities.tickets.map((t) => (
                                            <option key={t.id} value={t.id}>
                                                {t.number} — {t.subject}
                                            </option>
                                        ))}
                                </select>
                            </div>
                        )}

                        <div className="sm:col-span-2">
                            <label className={labelClass}>Description / Notes</label>
                            <input
                                type="text"
                                value={description}
                                onChange={(e) => setDescription(e.target.value)}
                                placeholder="Optional caption, receipt vendor note, or deliverable summary..."
                                className={inputClass}
                            />
                        </div>
                    </div>

                    <div className="flex items-center justify-between pt-1">
                        <label className="inline-flex cursor-pointer items-center gap-2 text-[13px] text-[var(--crm-text)]">
                            <input
                                type="checkbox"
                                checked={visibleToClient}
                                onChange={(e) => setVisibleToClient(e.target.checked)}
                                className="h-4 w-4 rounded border-[var(--crm-border-strong)] accent-[var(--crm-accent)]"
                            />
                            Make visible in Client Portal
                        </label>

                        <div className="flex items-center gap-2">
                            <button
                                type="button"
                                onClick={() => setUploadOpen(false)}
                                className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-4 py-1.5 text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                disabled={
                                    uploading ||
                                    selectedFiles.length === 0 ||
                                    (attachableType !== 'workspace' && !attachableId)
                                }
                                className="rounded-lg bg-[var(--crm-primary)] px-4 py-1.5 text-[13px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50"
                            >
                                {uploading
                                    ? 'Uploading...'
                                    : selectedFiles.length > 1
                                      ? `Upload ${selectedFiles.length} Files`
                                      : 'Upload File'}
                            </button>
                        </div>
                    </div>
                </form>
            </Modal>

            {/* Media Preview & Inspector Modal */}
            <Modal
                open={Boolean(activeFile)}
                onClose={() => setActiveFile(null)}
                title={activeFile?.original_name ?? 'Media Preview'}
                subtitle={
                    activeFile
                        ? `${activeFile.readable_size ?? formatBytes(activeFile.size_bytes)} · ${activeFile.mime_type ?? 'File'}`
                        : undefined
                }
                maxWidth="xl"
            >
                {activeFile && (
                    <div className="space-y-4">
                        {/* Live Media Viewer */}
                        <div className="flex max-h-[440px] min-h-[220px] items-center justify-center overflow-hidden rounded-xl border border-[var(--crm-border)] bg-slate-950/90 p-2">
                            {isImageFile(activeFile) ? (
                                <img
                                    src={
                                        activeFile.preview_url ??
                                        `/files/${activeFile.id}/preview`
                                    }
                                    alt={activeFile.original_name}
                                    className="max-h-[420px] w-auto rounded object-contain"
                                />
                            ) : isVideoFile(activeFile) ? (
                                <video
                                    src={
                                        activeFile.preview_url ??
                                        `/files/${activeFile.id}/preview`
                                    }
                                    controls
                                    className="max-h-[420px] w-full rounded"
                                />
                            ) : isPdfFile(activeFile) ? (
                                <iframe
                                    src={
                                        activeFile.preview_url ??
                                        `/files/${activeFile.id}/preview`
                                    }
                                    title={activeFile.original_name}
                                    className="h-[420px] w-full rounded bg-white"
                                />
                            ) : (
                                <div className="flex flex-col items-center gap-3 py-10 text-slate-300">
                                    <FileIcon className="h-12 w-12" />
                                    <p className="text-sm">
                                        {activeFile.original_name}
                                    </p>
                                    <a
                                        href={`/files/${activeFile.id}/download`}
                                        className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3.5 py-1.5 text-xs font-semibold text-white"
                                    >
                                        <Download className="h-3.5 w-3.5" />
                                        Download File
                                    </a>
                                </div>
                            )}
                        </div>

                        {/* Metadata & Actions Form */}
                        <form onSubmit={handleSaveMetadata} className="space-y-3">
                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                                <div>
                                    <label className={labelClass}>Category</label>
                                    <select
                                        disabled={!canEdit}
                                        value={editCategory}
                                        onChange={(e) =>
                                            setEditCategory(
                                                e.target.value as MediaCategory,
                                            )
                                        }
                                        className={inputClass}
                                    >
                                        <option value="photo">Photo / Image</option>
                                        <option value="pdf">PDF Document</option>
                                        <option value="video">Video</option>
                                        <option value="receipt">Receipt / Voucher</option>
                                        <option value="document">Document</option>
                                        <option value="other">Other</option>
                                    </select>
                                </div>
                                <div>
                                    <label className={labelClass}>Folder</label>
                                    <input
                                        type="text"
                                        disabled={!canEdit}
                                        value={editFolder}
                                        onChange={(e) => setEditFolder(e.target.value)}
                                        placeholder="Receipts / Contracts"
                                        className={inputClass}
                                    />
                                </div>
                                <div>
                                    <label className={labelClass}>Description</label>
                                    <input
                                        type="text"
                                        disabled={!canEdit}
                                        value={editDescription}
                                        onChange={(e) =>
                                            setEditDescription(e.target.value)
                                        }
                                        placeholder="Notes or caption..."
                                        className={inputClass}
                                    />
                                </div>
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--crm-border)] pt-3">
                                <div className="flex items-center gap-3">
                                    <a
                                        href={`/files/${activeFile.id}/download`}
                                        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                    >
                                        <Download className="h-4 w-4 text-[var(--crm-accent)]" />
                                        Download
                                    </a>
                                    <a
                                        href={`/files/${activeFile.id}/preview`}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                    >
                                        <ExternalLink className="h-4 w-4" />
                                        Open in New Tab
                                    </a>
                                    {canEdit && (
                                        <label className="inline-flex cursor-pointer items-center gap-2 text-[13px] text-[var(--crm-text)]">
                                            <input
                                                type="checkbox"
                                                checked={editVisible}
                                                onChange={(e) =>
                                                    setEditVisible(e.target.checked)
                                                }
                                                className="h-4 w-4 rounded border-[var(--crm-border-strong)] accent-[var(--crm-accent)]"
                                            />
                                            Client Visible
                                        </label>
                                    )}
                                </div>

                                {canEdit && (
                                    <div className="flex items-center gap-2">
                                        <button
                                            type="button"
                                            onClick={() => handleDelete(activeFile.id)}
                                            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#FBC7CE] bg-[#FEE8EB] px-3 text-[13px] font-medium text-[#8E1F0B] hover:opacity-90"
                                        >
                                            <Trash2 className="h-4 w-4" />
                                            Delete
                                        </button>
                                        <button
                                            type="submit"
                                            disabled={savingMeta}
                                            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-4 text-[13px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50"
                                        >
                                            <Save className="h-4 w-4" />
                                            {savingMeta ? 'Saving...' : 'Save Info'}
                                        </button>
                                    </div>
                                )}
                            </div>
                        </form>
                    </div>
                )}
            </Modal>
        </AppLayout>
    );
}
