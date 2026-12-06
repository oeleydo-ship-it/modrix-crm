import React, { useRef, useState } from 'react';
import { router } from '@inertiajs/react';
import {
    Download,
    ExternalLink,
    Eye,
    EyeOff,
    File as FileIcon,
    FileText,
    Film,
    Image as ImageIcon,
    Paperclip,
    Receipt,
    Trash2,
    Upload,
    X,
} from 'lucide-react';
import { Badge } from '@/Components/Badge';
import type { FileAttachableType, FileAttachmentRecord } from '@/types/records';

export interface FilesPanelProps {
    files: FileAttachmentRecord[];
    attachableType: FileAttachableType;
    attachableId: number;
    canEdit?: boolean;
}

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

export default function FilesPanel({
    files = [],
    attachableType,
    attachableId,
    canEdit = true,
}: FilesPanelProps) {
    const inputRef = useRef<HTMLInputElement>(null);
    const [dragging, setDragging] = useState(false);
    const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
    const [category, setCategory] = useState('auto');
    const [description, setDescription] = useState('');
    const [visibleToClient, setVisibleToClient] = useState(false);
    const [uploading, setUploading] = useState(false);

    const handleFilePicked = (fileList: FileList | null) => {
        if (!fileList || fileList.length === 0) return;
        setSelectedFiles(Array.from(fileList));
    };

    const handleUpload = (e: React.FormEvent) => {
        e.preventDefault();
        if (selectedFiles.length === 0 || !canEdit) return;

        const formData = new FormData();
        selectedFiles.forEach((f) => {
            formData.append('files[]', f);
        });
        formData.append('attachable_type', attachableType);
        formData.append('attachable_id', String(attachableId));
        formData.append('category', category);
        formData.append('visible_to_client', visibleToClient ? '1' : '0');
        if (description.trim()) {
            formData.append('description', description.trim());
        }

        setUploading(true);
        router.post('/files', formData, {
            forceFormData: true,
            preserveScroll: true,
            onSuccess: () => {
                setSelectedFiles([]);
                setCategory('auto');
                setDescription('');
                setVisibleToClient(false);
                if (inputRef.current) {
                    inputRef.current.value = '';
                }
            },
            onFinish: () => setUploading(false),
        });
    };

    const handleToggleClient = (fileId: number) => {
        if (!canEdit) return;
        router.patch(
            `/files/${fileId}/toggle-client`,
            {},
            { preserveScroll: true },
        );
    };

    const handleDelete = (fileId: number) => {
        if (!canEdit) return;
        router.delete(`/files/${fileId}`, { preserveScroll: true });
    };

    return (
        <div className="polaris-card overflow-hidden">
            <div className="flex items-center justify-between border-b border-[var(--crm-border)] px-4 py-3">
                <div className="flex items-center gap-2">
                    <Paperclip className="h-4 w-4 text-[var(--crm-text-muted)]" />
                    <h3 className="text-[14px] font-semibold text-[var(--crm-text)]">
                        Files &amp; Attachments
                    </h3>
                    <Badge variant="neutral" size="sm">
                        {files.length}
                    </Badge>
                </div>
            </div>

            <div className="space-y-4 p-4">
                {canEdit && (
                    <form onSubmit={handleUpload} className="space-y-3">
                        <div
                            onDragOver={(e) => {
                                e.preventDefault();
                                setDragging(true);
                            }}
                            onDragLeave={() => setDragging(false)}
                            onDrop={(e) => {
                                e.preventDefault();
                                setDragging(false);
                                handleFilePicked(e.dataTransfer.files);
                            }}
                            onClick={() => inputRef.current?.click()}
                            role="button"
                            tabIndex={0}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                    e.preventDefault();
                                    inputRef.current?.click();
                                }
                            }}
                            className={`flex cursor-pointer flex-col items-center justify-center rounded-[var(--crm-radius)] border border-dashed px-4 py-5 text-center transition ${
                                dragging
                                    ? 'border-[var(--crm-accent)] bg-[var(--crm-surface-muted)]'
                                    : 'border-[var(--crm-border-strong)] bg-[var(--crm-surface-muted)]/60 hover:border-[var(--crm-accent)]'
                            }`}
                        >
                            <input
                                ref={inputRef}
                                type="file"
                                multiple
                                accept="image/*,video/*,application/pdf,.doc,.docx,.xls,.xlsx,.csv,.txt,.zip"
                                className="hidden"
                                onChange={(e) => handleFilePicked(e.target.files)}
                            />
                            <Upload className="h-5 w-5 text-[var(--crm-accent)]" />
                            <p className="mt-1.5 text-[14px] font-medium text-[var(--crm-text)]">
                                {selectedFiles.length > 0
                                    ? selectedFiles.length === 1
                                        ? selectedFiles[0].name
                                        : `${selectedFiles.length} files selected (${selectedFiles.map((f) => f.name).join(', ')})`
                                    : 'Drop photos, PDFs, videos, or receipts here, or click to browse'}
                            </p>
                            <p className="mt-0.5 text-[12px] text-[var(--crm-text-muted)]">
                                {selectedFiles.length > 0
                                    ? `${formatBytes(selectedFiles.reduce((acc, f) => acc + f.size, 0))} total`
                                    : 'Supports Photos, PDFs, Videos, Receipts & Documents (up to 50 MB each)'}
                            </p>
                        </div>

                        {selectedFiles.length > 0 && (
                            <div className="flex flex-wrap items-center gap-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] p-3">
                                <select
                                    value={category}
                                    onChange={(e) => setCategory(e.target.value)}
                                    className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-[13px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                                >
                                    <option value="auto">Category: Auto-detect</option>
                                    <option value="photo">Photo / Image</option>
                                    <option value="pdf">PDF Document</option>
                                    <option value="video">Video</option>
                                    <option value="receipt">Receipt / Bill</option>
                                    <option value="document">Document</option>
                                </select>
                                <input
                                    type="text"
                                    value={description}
                                    onChange={(e) => setDescription(e.target.value)}
                                    placeholder="Optional description or receipt note..."
                                    className="min-w-[200px] flex-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[14px] text-[var(--crm-text)] placeholder:text-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                                />
                                <label className="inline-flex cursor-pointer items-center gap-2 text-[13px] text-[var(--crm-text)]">
                                    <input
                                        type="checkbox"
                                        checked={visibleToClient}
                                        onChange={(e) =>
                                            setVisibleToClient(e.target.checked)
                                        }
                                        className="h-4 w-4 rounded border-[var(--crm-border-strong)] text-[var(--crm-accent)] focus:ring-[var(--crm-accent)]"
                                    />
                                    Visible to client
                                </label>
                                <div className="flex items-center gap-1.5">
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setSelectedFiles([]);
                                            if (inputRef.current) {
                                                inputRef.current.value = '';
                                            }
                                        }}
                                        className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] p-1.5 text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                                        title="Clear selected files"
                                    >
                                        <X className="h-4 w-4" />
                                    </button>
                                    <button
                                        type="submit"
                                        disabled={uploading}
                                        className="rounded-lg bg-[var(--crm-primary)] px-3.5 py-1.5 text-[13px] font-semibold text-[var(--crm-primary-fg)] transition hover:opacity-90 disabled:opacity-50"
                                    >
                                        {uploading
                                            ? 'Uploading...'
                                            : selectedFiles.length > 1
                                              ? `Upload ${selectedFiles.length} Files`
                                              : 'Upload File'}
                                    </button>
                                </div>
                            </div>
                        )}
                    </form>
                )}

                {files.length === 0 ? (
                    <div className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/40 px-4 py-6 text-center">
                        <p className="text-[14px] font-medium text-[var(--crm-text)]">
                            No files attached yet
                        </p>
                        <p className="mt-0.5 text-[13px] text-[var(--crm-text-muted)]">
                            Upload proposals, specs, or reference documents for your team.
                        </p>
                    </div>
                ) : (
                    <div className="divide-y divide-[var(--crm-border)] rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)]">
                        {files.map((file) => (
                            <div
                                key={file.id}
                                className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 text-[14px] transition hover:bg-[var(--crm-surface-muted)]/60"
                            >
                                <div className="flex min-w-0 flex-1 items-start gap-2.5">
                                    <div className="mt-0.5 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] p-2 text-[var(--crm-text-muted)]">
                                        {file.category === 'photo' ||
                                        (file.mime_type ?? '').startsWith('image/') ? (
                                            <ImageIcon className="h-4 w-4 text-sky-500" />
                                        ) : file.category === 'video' ||
                                          (file.mime_type ?? '').startsWith('video/') ? (
                                            <Film className="h-4 w-4 text-indigo-500" />
                                        ) : file.category === 'receipt' ? (
                                            <Receipt className="h-4 w-4 text-emerald-500" />
                                        ) : file.category === 'pdf' ||
                                          file.mime_type === 'application/pdf' ? (
                                            <FileText className="h-4 w-4 text-rose-500" />
                                        ) : (
                                            <FileIcon className="h-4 w-4" />
                                        )}
                                    </div>
                                    <div className="min-w-0 flex-1">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <a
                                                href={`/files/${file.id}/preview`}
                                                target="_blank"
                                                rel="noreferrer"
                                                className="truncate font-medium text-[var(--crm-text)] hover:text-[var(--crm-accent)] hover:underline"
                                            >
                                                {file.original_name}
                                            </a>
                                            {file.category && (
                                                <Badge variant="indigo" size="sm">
                                                    {file.category.toUpperCase()}
                                                </Badge>
                                            )}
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
                                        </div>
                                        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[12px] text-[var(--crm-text-muted)]">
                                            <span>
                                                {file.readable_size ??
                                                    formatBytes(file.size_bytes)}
                                            </span>
                                            {file.mime_type && (
                                                <span>· {file.mime_type}</span>
                                            )}
                                            {file.uploader && (
                                                <span>
                                                    · Uploaded by {file.uploader.name}
                                                </span>
                                            )}
                                        </div>
                                        {file.description && (
                                            <p className="mt-1 text-[13px] text-[var(--crm-text-muted)]">
                                                {file.description}
                                            </p>
                                        )}
                                    </div>
                                </div>

                                <div className="flex items-center gap-1.5">
                                    {canEdit && (
                                        <button
                                            type="button"
                                            onClick={() => handleToggleClient(file.id)}
                                            title={
                                                file.visible_to_client
                                                    ? 'Hide from client'
                                                    : 'Make visible to client'
                                            }
                                            className="inline-flex items-center gap-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1 text-[12px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                                        >
                                            {file.visible_to_client ? (
                                                <>
                                                    <EyeOff className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                                                    Hide
                                                </>
                                            ) : (
                                                <>
                                                    <Eye className="h-3.5 w-3.5 text-[var(--crm-accent)]" />
                                                    Share
                                                </>
                                            )}
                                        </button>
                                    )}
                                    <a
                                        href={`/files/${file.id}/preview`}
                                        target="_blank"
                                        rel="noreferrer"
                                        title="Preview file"
                                        className="inline-flex items-center gap-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1 text-[12px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                                    >
                                        <ExternalLink className="h-3.5 w-3.5 text-[var(--crm-accent)]" />
                                        Preview
                                    </a>
                                    <a
                                        href={`/files/${file.id}/download`}
                                        title="Download file"
                                        className="inline-flex items-center gap-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1 text-[12px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                                    >
                                        <Download className="h-3.5 w-3.5" />
                                        Download
                                    </a>
                                    {canEdit && (
                                        <button
                                            type="button"
                                            onClick={() => handleDelete(file.id)}
                                            title="Delete file"
                                            className="rounded-lg p-1.5 text-[var(--crm-text-muted)] transition hover:bg-rose-500/10 hover:text-[#8E1F0B] dark:hover:text-rose-400"
                                        >
                                            <Trash2 className="h-3.5 w-3.5" />
                                        </button>
                                    )}
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
}
