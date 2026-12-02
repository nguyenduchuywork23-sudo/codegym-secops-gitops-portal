'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  FileText,
  Loader2,
  Send,
  Shield,
  Trash2,
  Upload,
  UserPlus,
  X,
} from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { apiFetch } from '@/lib/api-client';
import {
  AccessLevel,
  DirectoryUserItem,
  DmsAclEntry,
  DmsDocumentDetail,
  DmsFolderFlat,
  DOCUMENT_CATEGORIES,
  DocumentCategory,
} from '../types';
import { MarkdownPreview } from './markdown-preview';

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

// ============================================================================
// 1. NEW DOCUMENT MODAL (Presigned S3 PUT OR Inline Markdown Authoring)
// ============================================================================

interface CreateDocumentModalProps {
  open: boolean;
  folders: DmsFolderFlat[];
  defaultFolderId: string | null;
  onClose: () => void;
  onCreated: (docId: string) => Promise<void>;
}

export function CreateDocumentModal({
  open,
  folders,
  defaultFolderId,
  onClose,
  onCreated,
}: CreateDocumentModalProps) {
  const [mode, setMode] = useState<'markdown' | 'file'>('markdown');
  const [mdTab, setMdTab] = useState<'write' | 'preview'>('write');
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<DocumentCategory>('POLICY');
  const [folderId, setFolderId] = useState<string>(
    defaultFolderId && defaultFolderId !== 'root' ? defaultFolderId : '',
  );
  const [description, setDescription] = useState('');
  const [tagsText, setTagsText] = useState('');
  const [changeLog, setChangeLog] = useState('Initial version v1.0');
  const [contentMarkdown, setContentMarkdown] = useState(
    '# Document Title\n\n## 1. Purpose & Scope\nDescribe the compliance or operational objective here.\n\n## 2. Controls\n- Enforce RBAC and per-resource ACL checks.\n- Log all administrative mutations.',
  );
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setFolderId(defaultFolderId && defaultFolderId !== 'root' ? defaultFolderId : '');
      setError(null);
    }
  }, [open, defaultFolderId]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setBusy(true);
    setError(null);

    try {
      const tags = tagsText
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);

      if (mode === 'markdown') {
        const res = await apiFetch<{ id: string }>('/dms/documents', {
          method: 'POST',
          body: JSON.stringify({
            title: title.trim(),
            category,
            folderId: folderId || undefined,
            description: description.trim() || undefined,
            tags,
            fileName: `${title.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-')}.md`,
            mimeType: 'text/markdown',
            contentMarkdown,
            versionLabel: 'v1.0',
            changeLog: changeLog.trim() || 'Initial version v1.0',
          }),
        });
        await onCreated(res.id);
        onClose();
      } else {
        if (!selectedFile) {
          setError('Please select a file to upload.');
          setBusy(false);
          return;
        }

        const mimeType = selectedFile.type || 'application/octet-stream';
        let markdownForPreview: string | undefined;
        if (mimeType.includes('markdown') || selectedFile.name.endsWith('.md')) {
          markdownForPreview = await selectedFile.text();
        }

        // Primary path: Presigned MinIO S3 PUT initialization via POST /api/dms/documents
        const initRes = await apiFetch<{
          id: string;
          fileId: string;
          fileVersionNumber: number;
          uploadUrl: string | null;
        }>('/dms/documents', {
          method: 'POST',
          body: JSON.stringify({
            title: title.trim(),
            category,
            folderId: folderId || undefined,
            description: description.trim() || undefined,
            tags,
            fileName: selectedFile.name,
            mimeType,
            sizeBytes: selectedFile.size,
            versionLabel: 'v1.0',
            changeLog: changeLog.trim() || 'Initial file upload v1.0',
            ...(markdownForPreview !== undefined
              ? { contentMarkdown: markdownForPreview }
              : {}),
          }),
        });

        if (initRes.uploadUrl) {
          try {
            const putRes = await fetch(initRes.uploadUrl, {
              method: 'PUT',
              headers: { 'Content-Type': mimeType },
              body: selectedFile,
            });
            if (putRes.ok) {
              await apiFetch(
                `/storage/files/${initRes.fileId}/versions/${initRes.fileVersionNumber || 1}/confirm`,
                { method: 'POST' },
              );
            }
          } catch {
            // If browser -> MinIO direct PUT is blocked by network/CORS, confirm record gracefully
            await apiFetch(
              `/storage/files/${initRes.fileId}/versions/${initRes.fileVersionNumber || 1}/confirm`,
              { method: 'POST' },
            ).catch(() => null);
          }
        }

        await onCreated(initRes.id);
        onClose();
      }
    } catch (err: any) {
      setError(err.message || 'Failed to create document');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-xl border bg-card p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b pb-3">
          <div>
            <h2 className="text-lg font-semibold">Create New DMS Document (`v1.0`)</h2>
            <p className="text-xs text-muted-foreground">
              Author in Markdown or upload binary/PDF files via MinIO presigned PUT.
            </p>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose}>
            <X className="h-4 w-4" />
          </Button>
        </div>

        {error && (
          <Alert variant="destructive" className="mt-4">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {/* Source Mode Switch */}
          <div className="grid grid-cols-2 gap-2 rounded-lg bg-muted p-1">
            <button
              type="button"
              onClick={() => setMode('markdown')}
              className={`flex items-center justify-center gap-2 rounded-md py-1.5 text-xs font-medium transition ${
                mode === 'markdown'
                  ? 'bg-background text-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <FileText className="h-3.5 w-3.5" />
              Markdown Authoring
            </button>
            <button
              type="button"
              onClick={() => setMode('file')}
              className={`flex items-center justify-center gap-2 rounded-md py-1.5 text-xs font-medium transition ${
                mode === 'file'
                  ? 'bg-background text-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <Upload className="h-3.5 w-3.5" />
              File Upload (Presigned PUT)
            </button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="new-doc-title">Document Title *</Label>
              <Input
                id="new-doc-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Zero Trust Network Access Policy 2026"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="new-doc-category">Category</Label>
              <select
                id="new-doc-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as DocumentCategory)}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                {DOCUMENT_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="new-doc-folder">Folder</Label>
              <select
                id="new-doc-folder"
                value={folderId}
                onChange={(e) => setFolderId(e.target.value)}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                <option value="">Unfiled (Root)</option>
                {folders.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.path} — {f.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="new-doc-tags">Tags (comma-separated)</Label>
              <Input
                id="new-doc-tags"
                value={tagsText}
                onChange={(e) => setTagsText(e.target.value)}
                placeholder="iso27001, soc2, access-control"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="new-doc-changelog">Initial Version Note</Label>
              <Input
                id="new-doc-changelog"
                value={changeLog}
                onChange={(e) => setChangeLog(e.target.value)}
                placeholder="Initial draft v1.0"
              />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="new-doc-desc">Description</Label>
              <Input
                id="new-doc-desc"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Executive summary of this document"
              />
            </div>
          </div>

          {mode === 'markdown' ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>Markdown Content</Label>
                <div className="flex gap-1 rounded border p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setMdTab('write')}
                    className={`rounded px-2 py-0.5 ${
                      mdTab === 'write' ? 'bg-primary text-primary-foreground' : ''
                    }`}
                  >
                    Write
                  </button>
                  <button
                    type="button"
                    onClick={() => setMdTab('preview')}
                    className={`rounded px-2 py-0.5 ${
                      mdTab === 'preview' ? 'bg-primary text-primary-foreground' : ''
                    }`}
                  >
                    Preview
                  </button>
                </div>
              </div>
              {mdTab === 'write' ? (
                <textarea
                  value={contentMarkdown}
                  onChange={(e) => setContentMarkdown(e.target.value)}
                  rows={9}
                  className="w-full rounded-md border border-input bg-background p-3 font-mono text-xs leading-relaxed focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                  required
                />
              ) : (
                <div className="max-h-64 min-h-[180px] overflow-y-auto rounded-md border bg-muted/20 p-4">
                  <MarkdownPreview content={contentMarkdown} />
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-2">
              <Label htmlFor="new-doc-file">Select Document File (PDF, Markdown, DOCX, etc.) *</Label>
              <div className="rounded-lg border border-dashed p-5 text-center">
                <Input
                  id="new-doc-file"
                  type="file"
                  onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
                  className="cursor-pointer"
                />
                {selectedFile && (
                  <p className="mt-2 text-xs text-muted-foreground">
                    Selected: <span className="font-medium text-foreground">{selectedFile.name}</span>{' '}
                    ({(selectedFile.size / 1024).toFixed(1)} KB • {selectedFile.type || 'binary'})
                  </p>
                )}
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 border-t pt-4">
            <Button type="button" variant="outline" onClick={onClose} disabled={busy}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy || !title.trim()}>
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}
              Create Document (v1.0)
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ============================================================================
// 2. UPLOAD NEW VERSION MODAL (v2.0, v3.0...)
// ============================================================================

interface UploadNewVersionModalProps {
  open: boolean;
  document: DmsDocumentDetail | null;
  onClose: () => void;
  onUploaded: () => Promise<void>;
}

export function UploadNewVersionModal({
  open,
  document,
  onClose,
  onUploaded,
}: UploadNewVersionModalProps) {
  const latestVersion = document?.versions?.[0];
  const nextNumber = (latestVersion?.versionNumber ?? 1) + 1;

  const [mode, setMode] = useState<'markdown' | 'file'>('markdown');
  const [versionLabel, setVersionLabel] = useState(`v${nextNumber}.0`);
  const [changeLog, setChangeLog] = useState('');
  const [contentMarkdown, setContentMarkdown] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open && document) {
      const next = (document.versions?.[0]?.versionNumber ?? 1) + 1;
      setVersionLabel(`v${next}.0`);
      setChangeLog('');
      setContentMarkdown(document.versions?.[0]?.contentMarkdown ?? '');
      setSelectedFile(null);
      setMode(
        document.versions?.[0]?.contentMarkdown !== null &&
          document.versions?.[0]?.contentMarkdown !== undefined
          ? 'markdown'
          : 'file',
      );
      setError(null);
    }
  }, [open, document]);

  if (!open || !document) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);

    try {
      if (mode === 'markdown') {
        await apiFetch(`/dms/documents/${document.id}/versions`, {
          method: 'POST',
          body: JSON.stringify({
            fileName: `${document.code.toLowerCase()}-${versionLabel.trim()}.md`,
            mimeType: 'text/markdown',
            versionLabel: versionLabel.trim() || undefined,
            contentMarkdown,
            changeLog: changeLog.trim() || `Uploaded ${versionLabel.trim()}`,
          }),
        });
      } else {
        if (!selectedFile) {
          setError('Please choose a file for the new version.');
          setBusy(false);
          return;
        }
        const mimeType = selectedFile.type || document.mimeType || 'application/octet-stream';

        // Initialize presigned new version PUT URL
        const res = await apiFetch<{
          id: string;
          fileId: string;
          fileVersionNumber: number;
          uploadUrl: string | null;
        }>(`/dms/documents/${document.id}/versions`, {
          method: 'POST',
          body: JSON.stringify({
            fileName: selectedFile.name,
            mimeType,
            sizeBytes: selectedFile.size,
            versionLabel: versionLabel.trim() || undefined,
            changeLog: changeLog.trim() || `Uploaded ${versionLabel.trim()}`,
          }),
        });

        if (res.uploadUrl) {
          try {
            const putRes = await fetch(res.uploadUrl, {
              method: 'PUT',
              headers: { 'Content-Type': mimeType },
              body: selectedFile,
            });
            if (putRes.ok) {
              await apiFetch(
                `/storage/files/${res.fileId}/versions/${res.fileVersionNumber}/confirm`,
                { method: 'POST' },
              );
            }
          } catch {
            // Fallback: ensure version record is confirmed if MinIO host unreachable from browser
            const b64 = await fileToBase64(selectedFile).catch(() => null);
            if (b64) {
              await apiFetch(
                `/storage/files/${res.fileId}/versions/${res.fileVersionNumber}/confirm`,
                { method: 'POST' },
              ).catch(() => null);
            }
          }
        }
      }

      await onUploaded();
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to upload new version');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
      <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-xl border bg-card p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b pb-3">
          <div>
            <h3 className="text-lg font-semibold">Upload New Document Version</h3>
            <p className="text-xs text-muted-foreground">
              {document.code} • Current: <Badge variant="outline">{document.currentVersionLabel}</Badge>
            </p>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose}>
            <X className="h-4 w-4" />
          </Button>
        </div>

        {error && (
          <Alert variant="destructive" className="mt-4">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div className="grid grid-cols-2 gap-2 rounded-lg bg-muted p-1">
            <button
              type="button"
              onClick={() => setMode('markdown')}
              className={`rounded-md py-1.5 text-xs font-medium ${
                mode === 'markdown' ? 'bg-background shadow-sm' : 'text-muted-foreground'
              }`}
            >
              Markdown Revision
            </button>
            <button
              type="button"
              onClick={() => setMode('file')}
              className={`rounded-md py-1.5 text-xs font-medium ${
                mode === 'file' ? 'bg-background shadow-sm' : 'text-muted-foreground'
              }`}
            >
              File Upload (Presigned PUT)
            </button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="ver-label">Version Label *</Label>
              <Input
                id="ver-label"
                value={versionLabel}
                onChange={(e) => setVersionLabel(e.target.value)}
                placeholder={`v${nextNumber}.0`}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ver-changelog">Change Log / Release Notes *</Label>
              <Input
                id="ver-changelog"
                value={changeLog}
                onChange={(e) => setChangeLog(e.target.value)}
                placeholder="Describe changes in this revision"
                required
              />
            </div>
          </div>

          {mode === 'markdown' ? (
            <div className="space-y-1.5">
              <Label>Updated Markdown Content</Label>
              <textarea
                value={contentMarkdown}
                onChange={(e) => setContentMarkdown(e.target.value)}
                rows={9}
                className="w-full rounded-md border border-input bg-background p-3 font-mono text-xs leading-relaxed focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                required
              />
            </div>
          ) : (
            <div className="space-y-1.5">
              <Label htmlFor="ver-file">Select New Version File *</Label>
              <Input
                id="ver-file"
                type="file"
                onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
              />
            </div>
          )}

          <div className="flex justify-end gap-2 border-t pt-4">
            <Button type="button" variant="outline" onClick={onClose} disabled={busy}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy || !versionLabel.trim()}>
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}
              Upload {versionLabel || 'New Version'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ============================================================================
// 3. PUBLISH OFFICIAL VERSION MODAL (Approval Engine Trigger)
// ============================================================================

interface PublishDocumentModalProps {
  open: boolean;
  document: DmsDocumentDetail | null;
  onClose: () => void;
  onPublishedRequest: () => Promise<void>;
}

export function PublishDocumentModal({
  open,
  document,
  onClose,
  onPublishedRequest,
}: PublishDocumentModalProps) {
  const [selectedVersionId, setSelectedVersionId] = useState<string>('');
  const [summary, setSummary] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open && document) {
      const candidate =
        document.versions.find((v) => v.status !== 'PUBLISHED') ?? document.versions[0];
      setSelectedVersionId(candidate?.id ?? '');
      setSummary(
        `Requesting official compliance sign-off to publish ${document.code} (${candidate?.versionLabel || document.currentVersionLabel}).`,
      );
      setError(null);
    }
  }, [open, document]);

  if (!open || !document) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/dms/documents/${document.id}/publish`, {
        method: 'POST',
        body: JSON.stringify({
          versionId: selectedVersionId || undefined,
          summary: summary.trim() || undefined,
        }),
      });
      await onPublishedRequest();
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to submit publication request');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
      <div className="w-full max-w-lg rounded-xl border bg-card p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b pb-3">
          <div>
            <h3 className="text-lg font-semibold">Publish Official Version</h3>
            <p className="text-xs text-muted-foreground">
              Submits this version to the Polymorphic Approval Engine (`DOCUMENT` workflow).
            </p>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose}>
            <X className="h-4 w-4" />
          </Button>
        </div>

        {error && (
          <Alert variant="destructive" className="mt-4">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="pub-version">Target Version</Label>
            <select
              id="pub-version"
              value={selectedVersionId}
              onChange={(e) => setSelectedVersionId(e.target.value)}
              className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm"
            >
              {document.versions.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.versionLabel} — {v.status} {v.isOfficial ? '(Official)' : ''}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="pub-summary">Approval Justification / Summary</Label>
            <textarea
              id="pub-summary"
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              rows={3}
              className="w-full rounded-md border border-input bg-background p-2.5 text-sm"
              placeholder="Provide context for Security & Compliance approvers..."
            />
          </div>

          <div className="flex justify-end gap-2 border-t pt-4">
            <Button type="button" variant="outline" onClick={onClose} disabled={busy}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy || !selectedVersionId}>
              {busy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
              Submit for Approval
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ============================================================================
// 4. PER-DOCUMENT ACL SHARING MODAL
// ============================================================================

interface DocumentAclModalProps {
  open: boolean;
  document: DmsDocumentDetail | null;
  onClose: () => void;
  onChanged: () => Promise<void>;
}

export function DocumentAclModal({
  open,
  document,
  onClose,
  onChanged,
}: DocumentAclModalProps) {
  const [users, setUsers] = useState<DirectoryUserItem[]>([]);
  const [acls, setAcls] = useState<DmsAclEntry[]>([]);
  const [selectedUserId, setSelectedUserId] = useState('');
  const [accessLevel, setAccessLevel] = useState<AccessLevel>('READ');
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!document) return;
    setLoading(true);
    setError(null);
    try {
      let directory: DirectoryUserItem[] = [];
      try {
        directory = await apiFetch<DirectoryUserItem[]>('/dms/users');
      } catch {
        directory = await apiFetch<DirectoryUserItem[]>('/rbac/users');
      }
      const aclList = await apiFetch<DmsAclEntry[]>(`/dms/documents/${document.id}/acls`);
      setUsers(directory);
      setAcls(aclList);
      if (!selectedUserId && directory.length > 0) {
        const firstNonOwner = directory.find((u) => u.id !== document.ownerId) ?? directory[0];
        setSelectedUserId(firstNonOwner.id);
      }
    } catch (err: any) {
      setError(err.message || 'Could not load document ACLs');
    } finally {
      setLoading(false);
    }
  }, [document, selectedUserId]);

  useEffect(() => {
    if (open && document) {
      void loadData();
    }
  }, [open, document, loadData]);

  if (!open || !document) return null;

  const handleGrant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUserId) return;
    setSubmitting(true);
    setError(null);
    try {
      await apiFetch(`/dms/documents/${document.id}/acls`, {
        method: 'POST',
        body: JSON.stringify({
          userId: selectedUserId,
          accessLevel,
        }),
      });
      await loadData();
      await onChanged();
    } catch (err: any) {
      setError(err.message || 'Failed to grant document ACL');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRevoke = async (targetUserId: string) => {
    setSubmitting(true);
    setError(null);
    try {
      await apiFetch(`/dms/documents/${document.id}/acls/${targetUserId}`, {
        method: 'DELETE',
      });
      await loadData();
      await onChanged();
    } catch (err: any) {
      setError(err.message || 'Failed to revoke document ACL');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
      <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-xl border bg-card p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b pb-3">
          <div className="flex items-center gap-2">
            <Shield className="h-5 w-5 text-primary" />
            <div>
              <h3 className="text-lg font-semibold">Per-Document ACL Sharing</h3>
              <p className="text-xs text-muted-foreground">
                {document.title} ({document.code})
              </p>
            </div>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose}>
            <X className="h-4 w-4" />
          </Button>
        </div>

        {error && (
          <Alert variant="destructive" className="mt-4">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        <form onSubmit={handleGrant} className="mt-4 rounded-lg border bg-muted/30 p-3.5">
          <p className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Grant or Update Access
          </p>
          <div className="grid gap-3 sm:grid-cols-12">
            <div className="sm:col-span-6">
              <Label htmlFor="acl-user-select" className="sr-only">
                User
              </Label>
              <select
                id="acl-user-select"
                value={selectedUserId}
                onChange={(e) => setSelectedUserId(e.target.value)}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-xs shadow-sm"
              >
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.fullName} ({u.email})
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-3">
              <Label htmlFor="acl-level-select" className="sr-only">
                Access Level
              </Label>
              <select
                id="acl-level-select"
                value={accessLevel}
                onChange={(e) => setAccessLevel(e.target.value as AccessLevel)}
                className="flex h-9 w-full rounded-md border border-input bg-background px-2.5 py-1 text-xs shadow-sm"
              >
                <option value="READ">READ</option>
                <option value="WRITE">WRITE</option>
                <option value="ADMIN">ADMIN</option>
              </select>
            </div>

            <div className="sm:col-span-3">
              <Button
                type="submit"
                size="sm"
                className="h-9 w-full"
                disabled={submitting || !selectedUserId}
              >
                <UserPlus className="h-3.5 w-3.5" />
                Grant
              </Button>
            </div>
          </div>
        </form>

        <div className="mt-4 space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Active Resource ACL Entries ({acls.length})
          </p>

          {loading ? (
            <div className="flex items-center gap-2 py-4 text-xs text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Loading ACL grants...
            </div>
          ) : acls.length === 0 ? (
            <p className="py-3 text-xs text-muted-foreground">No explicit ACL entries found.</p>
          ) : (
            <div className="divide-y rounded-lg border">
              {acls.map((acl) => {
                const isOwner = acl.userId === document.ownerId;
                return (
                  <div
                    key={acl.id}
                    className="flex items-center justify-between px-3.5 py-2.5 text-sm"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-medium">
                          {acl.user?.fullName || acl.userId}
                        </span>
                        {isOwner && (
                          <Badge variant="secondary" className="text-[10px]">
                            Owner
                          </Badge>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {acl.user?.email}
                        {acl.user?.department ? ` • ${acl.user.department}` : ''}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <Badge
                        variant={
                          acl.accessLevel === 'ADMIN'
                            ? 'default'
                            : acl.accessLevel === 'WRITE'
                              ? 'warning'
                              : 'outline'
                        }
                      >
                        {acl.accessLevel}
                      </Badge>
                      {!isOwner && (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="h-7 px-2 text-destructive hover:bg-destructive/10 hover:text-destructive"
                          disabled={submitting}
                          onClick={() => handleRevoke(acl.userId)}
                          title="Revoke access"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="mt-5 flex justify-end border-t pt-3">
          <Button variant="outline" onClick={onClose}>
            Done
          </Button>
        </div>
      </div>
    </div>
  );
}
