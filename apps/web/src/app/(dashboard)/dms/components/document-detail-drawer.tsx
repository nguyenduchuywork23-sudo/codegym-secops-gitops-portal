'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  Eye,
  FileCode2,
  FileText,
  GitBranch,
  Loader2,
  Send,
  Share2,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { apiFetch } from '@/lib/api-client';
import {
  DmsDocumentDetail,
  DmsVersionDownloadPayload,
  DocumentStatus,
} from '../types';
import { MarkdownPreview } from './markdown-preview';

export function statusBadgeVariant(
  status: DocumentStatus,
): 'default' | 'secondary' | 'destructive' | 'outline' | 'success' | 'warning' {
  switch (status) {
    case 'PUBLISHED':
      return 'success';
    case 'PENDING_APPROVAL':
      return 'warning';
    case 'REJECTED':
      return 'destructive';
    case 'ARCHIVED':
      return 'outline';
    default:
      return 'secondary';
  }
}

interface DocumentDetailDrawerProps {
  document: DmsDocumentDetail | null;
  loading: boolean;
  canWrite: boolean;
  canPublish: boolean;
  canManage: boolean;
  currentUserId?: string;
  isAdmin: boolean;
  onClose: () => void;
  onOpenNewVersion: () => void;
  onOpenPublish: () => void;
  onOpenAcl: () => void;
  onDeleteDocument: (docId: string) => Promise<void>;
}

export function DocumentDetailDrawer({
  document,
  loading,
  canWrite,
  canPublish,
  canManage,
  currentUserId,
  isAdmin,
  onClose,
  onOpenNewVersion,
  onOpenPublish,
  onOpenAcl,
  onDeleteDocument,
}: DocumentDetailDrawerProps) {
  const [activeTab, setActiveTab] = useState<'preview' | 'versions'>('preview');
  const [selectedVersionNum, setSelectedVersionNum] = useState<number | null>(null);
  const [versionPayload, setVersionPayload] = useState<DmsVersionDownloadPayload | null>(
    null,
  );
  const [loadingVersion, setLoadingVersion] = useState(false);
  const [rawMarkdownView, setRawMarkdownView] = useState(false);

  const loadVersionPreview = useCallback(
    async (docId: string, versionNumber: number) => {
      setLoadingVersion(true);
      try {
        const res = await apiFetch<DmsVersionDownloadPayload>(
          `/dms/documents/${docId}/versions/${versionNumber}/download`,
        );
        setVersionPayload(res);
      } catch {
        setVersionPayload(null);
      } finally {
        setLoadingVersion(false);
      }
    },
    [],
  );

  useEffect(() => {
    if (document && document.versions.length > 0) {
      const latestNum = document.versions[0].versionNumber;
      setSelectedVersionNum(latestNum);
      void loadVersionPreview(document.id, latestNum);
    } else {
      setSelectedVersionNum(null);
      setVersionPayload(null);
    }
  }, [document, loadVersionPreview]);

  if (!document && !loading) return null;

  const userAclLevel = document?.acls?.find((a) => a.userId === currentUserId)?.accessLevel;
  const hasDocWriteAcl =
    isAdmin ||
    document?.ownerId === currentUserId ||
    userAclLevel === 'WRITE' ||
    userAclLevel === 'ADMIN';
  const hasDocAdminAcl =
    isAdmin || document?.ownerId === currentUserId || userAclLevel === 'ADMIN';

  const activeVersionMeta =
    document?.versions.find((v) => v.versionNumber === selectedVersionNum) ??
    document?.versions[0];

  const markdownToRender =
    versionPayload?.contentMarkdown ?? activeVersionMeta?.contentMarkdown ?? null;
  const effectiveMime = versionPayload?.mimeType ?? document?.mimeType ?? '';
  const effectiveDownloadUrl = versionPayload?.downloadUrl ?? document?.downloadUrl ?? null;

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-black/45">
      <div className="flex h-full w-full max-w-3xl flex-col border-l bg-card shadow-2xl">
        {loading || !document ? (
          <div className="flex flex-1 items-center justify-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-5 w-5 animate-spin" />
            Loading document metadata & version history...
          </div>
        ) : (
          <>
            {/* Drawer Header */}
            <div className="border-b px-6 py-4">
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs text-muted-foreground">
                      {document.code}
                    </span>
                    <Badge variant="outline">{document.category}</Badge>
                    <Badge variant={statusBadgeVariant(document.status)}>
                      {document.status}
                    </Badge>
                    <Badge variant="secondary">{document.currentVersionLabel}</Badge>
                  </div>
                  <h2 className="text-xl font-bold tracking-tight">{document.title}</h2>
                  {document.description && (
                    <p className="text-xs text-muted-foreground">{document.description}</p>
                  )}
                </div>

                <Button variant="ghost" size="icon" onClick={onClose}>
                  <X className="h-4 w-4" />
                </Button>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                <span>
                  Owner: <strong className="text-foreground">{document.owner?.fullName}</strong>
                </span>
                <span>
                  Folder:{' '}
                  <code className="rounded bg-muted px-1.5 py-0.5">
                    {document.folder?.path || '/ (Unfiled)'}
                  </code>
                </span>
                <span>Shared with: {document.acls?.length ?? 1} user(s)</span>
                {document.publishedAt && (
                  <span>
                    Published: {new Date(document.publishedAt).toLocaleString()}
                  </span>
                )}
              </div>

              {document.tags?.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1">
                  {document.tags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded-full bg-secondary px-2 py-0.5 text-[10px] font-medium text-secondary-foreground"
                    >
                      #{tag}
                    </span>
                  ))}
                </div>
              )}

              {/* Action Toolbar */}
              <div className="mt-4 flex flex-wrap items-center gap-2">
                {effectiveDownloadUrl && (
                  <Button size="sm" variant="outline" asChild>
                    <a
                      href={effectiveDownloadUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Download ({activeVersionMeta?.versionLabel || document.currentVersionLabel})
                    </a>
                  </Button>
                )}

                {canWrite && hasDocWriteAcl && (
                  <Button size="sm" variant="outline" onClick={onOpenNewVersion}>
                    <Upload className="h-3.5 w-3.5" />
                    Upload New Version
                  </Button>
                )}

                {canPublish && hasDocWriteAcl && document.status !== 'PENDING_APPROVAL' && (
                  <Button size="sm" onClick={onOpenPublish}>
                    <Send className="h-3.5 w-3.5" />
                    Publish Official Version
                  </Button>
                )}

                {document.status === 'PENDING_APPROVAL' && (
                  <Button size="sm" variant="secondary" asChild>
                    <Link href="/approvals">
                      <Clock className="h-3.5 w-3.5 text-amber-500" />
                      View Pending Approval
                    </Link>
                  </Button>
                )}

                {hasDocAdminAcl && (
                  <Button size="sm" variant="outline" onClick={onOpenAcl}>
                    <Share2 className="h-3.5 w-3.5" />
                    ACL Sharing ({document.acls?.length ?? 0})
                  </Button>
                )}

                {canManage && hasDocAdminAcl && (
                  <Button
                    size="sm"
                    variant="destructive"
                    onClick={() => onDeleteDocument(document.id)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete
                  </Button>
                )}
              </div>
            </div>

            {/* Sub-Navigation Tabs */}
            <div className="flex items-center justify-between border-b bg-muted/20 px-6 py-2">
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTab('preview')}
                  className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition ${
                    activeTab === 'preview'
                      ? 'bg-primary text-primary-foreground shadow-sm'
                      : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                  }`}
                >
                  <Eye className="h-3.5 w-3.5" />
                  Inline Preview
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('versions')}
                  className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition ${
                    activeTab === 'versions'
                      ? 'bg-primary text-primary-foreground shadow-sm'
                      : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                  }`}
                >
                  <GitBranch className="h-3.5 w-3.5" />
                  Version History ({document.versions.length})
                </button>
              </div>

              {/* Version Selector for Preview */}
              {activeTab === 'preview' && document.versions.length > 0 && (
                <div className="flex items-center gap-2">
                  <span className="text-xs text-muted-foreground">Previewing:</span>
                  <select
                    value={selectedVersionNum ?? ''}
                    onChange={(e) => {
                      const vNum = Number(e.target.value);
                      setSelectedVersionNum(vNum);
                      void loadVersionPreview(document.id, vNum);
                    }}
                    className="h-7 rounded border bg-background px-2 text-xs"
                  >
                    {document.versions.map((v) => (
                      <option key={v.id} value={v.versionNumber}>
                        {v.versionLabel} {v.isOfficial ? '★ Official' : `(${v.status})`}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {/* Drawer Body */}
            <div className="flex-1 overflow-y-auto p-6">
              {activeTab === 'preview' ? (
                loadingVersion ? (
                  <div className="flex items-center gap-2 py-12 text-sm text-muted-foreground">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Loading version preview...
                  </div>
                ) : markdownToRender !== null ? (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <FileText className="h-3.5 w-3.5" />
                        Markdown Document • {activeVersionMeta?.versionLabel}
                      </span>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 px-2 text-xs"
                        onClick={() => setRawMarkdownView((v) => !v)}
                      >
                        <FileCode2 className="h-3.5 w-3.5" />
                        {rawMarkdownView ? 'Rendered View' : 'Raw Markdown'}
                      </Button>
                    </div>
                    <div className="rounded-xl border bg-background p-5 shadow-sm">
                      {rawMarkdownView ? (
                        <pre className="whitespace-pre-wrap font-mono text-xs leading-relaxed">
                          {markdownToRender}
                        </pre>
                      ) : (
                        <MarkdownPreview content={markdownToRender} />
                      )}
                    </div>
                  </div>
                ) : effectiveMime === 'application/pdf' && effectiveDownloadUrl ? (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                      <span>Inline PDF Preview ({versionPayload?.fileName})</span>
                      <a
                        href={effectiveDownloadUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-primary hover:underline"
                      >
                        Open PDF in new tab <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                    <iframe
                      src={effectiveDownloadUrl}
                      title={document.title}
                      className="h-[520px] w-full rounded-xl border bg-white"
                    />
                  </div>
                ) : effectiveMime.startsWith('image/') && effectiveDownloadUrl ? (
                  <div className="flex flex-col items-center rounded-xl border bg-muted/20 p-4">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={effectiveDownloadUrl}
                      alt={document.title}
                      className="max-h-[480px] rounded-lg object-contain"
                    />
                  </div>
                ) : (
                  <div className="rounded-xl border border-dashed p-8 text-center">
                    <FileText className="mx-auto h-10 w-10 text-muted-foreground" />
                    <h4 className="mt-3 text-sm font-semibold">
                      Binary File Stored in MinIO S3 ({effectiveMime || 'application/octet-stream'})
                    </h4>
                    {versionPayload && (
                      <p className="mt-1 font-mono text-xs text-muted-foreground">
                        {versionPayload.fileName} • {(versionPayload.sizeBytes / 1024).toFixed(1)}{' '}
                        KB • SHA-256: {versionPayload.checksum.slice(0, 16)}...
                      </p>
                    )}
                    {effectiveDownloadUrl && (
                      <Button size="sm" className="mt-4" asChild>
                        <a
                          href={effectiveDownloadUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          <Download className="h-3.5 w-3.5" />
                          Download via Presigned URL
                        </a>
                      </Button>
                    )}
                  </div>
                )
              ) : (
                /* Version History Timeline */
                <div className="relative space-y-4 before:absolute before:bottom-2 before:left-3.5 before:top-2 before:w-0.5 before:bg-border">
                  {document.versions.map((ver) => (
                    <div key={ver.id} className="relative pl-9">
                      <span
                        className={`absolute left-1.5 top-3 flex h-4 w-4 items-center justify-center rounded-full ring-4 ring-card ${
                          ver.isOfficial
                            ? 'bg-emerald-500 text-white'
                            : ver.status === 'PENDING_APPROVAL'
                              ? 'bg-amber-500 text-white'
                              : 'bg-primary text-primary-foreground'
                        }`}
                      >
                        {ver.isOfficial && <CheckCircle2 className="h-3 w-3" />}
                      </span>

                      <div className="rounded-xl border bg-background p-4 shadow-sm">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-sm font-bold">
                              {ver.versionLabel}
                            </span>
                            <Badge variant={statusBadgeVariant(ver.status)}>
                              {ver.status}
                            </Badge>
                            {ver.isOfficial && (
                              <Badge variant="success">Official Published</Badge>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5">
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 px-2.5 text-xs"
                              onClick={() => {
                                setSelectedVersionNum(ver.versionNumber);
                                setActiveTab('preview');
                                void loadVersionPreview(document.id, ver.versionNumber);
                              }}
                            >
                              <Eye className="h-3 w-3" />
                              Preview
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-7 px-2.5 text-xs"
                              onClick={async () => {
                                const dl = await apiFetch<DmsVersionDownloadPayload>(
                                  `/dms/documents/${document.id}/versions/${ver.versionNumber}/download`,
                                );
                                if (dl.downloadUrl) {
                                  window.open(dl.downloadUrl, '_blank', 'noopener,noreferrer');
                                }
                              }}
                            >
                              <Download className="h-3 w-3" />
                              Download
                            </Button>
                          </div>
                        </div>

                        {ver.changeLog && (
                          <p className="mt-2 text-xs text-foreground/90">{ver.changeLog}</p>
                        )}

                        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
                          <span>
                            Uploaded by {ver.uploadedBy?.fullName || 'System'} on{' '}
                            {new Date(ver.createdAt).toLocaleString()}
                          </span>
                          {ver.fileVersion && (
                            <span className="font-mono">
                              {(ver.fileVersion.sizeBytes / 1024).toFixed(1)} KB • sha256:
                              {ver.fileVersion.checksum.slice(0, 12)}
                            </span>
                          )}
                        </div>

                        {ver.approvalRequest && (
                          <div className="mt-3 rounded-lg border bg-muted/30 p-2.5 text-xs">
                            <div className="flex items-center justify-between">
                              <span className="font-medium">
                                Approval Workflow: {ver.approvalRequest.status} (Step{' '}
                                {ver.approvalRequest.currentStep}/{ver.approvalRequest.totalSteps})
                              </span>
                              <Link
                                href="/approvals"
                                className="text-[11px] text-primary hover:underline"
                              >
                                Open Inbox →
                              </Link>
                            </div>
                            {ver.approvalRequest.logs && ver.approvalRequest.logs.length > 0 && (
                              <div className="mt-1.5 space-y-1 border-t pt-1.5 text-[11px] text-muted-foreground">
                                {ver.approvalRequest.logs.map((log) => (
                                  <div key={log.id}>
                                    <strong>{log.action}</strong> by{' '}
                                    {log.actor?.fullName || 'Actor'}
                                    {log.comment ? ` — "${log.comment}"` : ''}
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
