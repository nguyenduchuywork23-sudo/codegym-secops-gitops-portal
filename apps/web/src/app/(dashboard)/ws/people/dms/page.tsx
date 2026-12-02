'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Download,
  FilePlus2,
  FileText,
  FolderGit2,
  FolderOpen,
  FolderPlus,
  Loader2,
  RefreshCw,
  Search,
  Send,
  Share2,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ApiError, apiFetch } from '@/lib/api-client';
import {
  PeopleForbiddenBanner,
  PeopleWorkspaceHeader,
} from '../_components/people-subnav';

interface FolderNode {
  id: string;
  name: string;
  slug: string;
  path: string;
  department: string | null;
  isSystem: boolean;
  documentCount: number;
  children: FolderNode[];
}

interface DmsDocListItem {
  id: string;
  code: string;
  title: string;
  description: string | null;
  category: string;
  mimeType: string;
  status: string;
  currentVersionLabel: string;
  syncedFilePath?: string | null;
  syncedCommitSha?: string | null;
  updatedAt: string;
  folder?: { id: string; name: string; path: string } | null;
  owner: { id: string; fullName: string; email: string };
  syncedRepo?: { fullName: string; latestCommitSha: string | null } | null;
}

interface DmsDocDetail extends DmsDocListItem {
  downloadUrl: string | null;
  versions: Array<{
    id: string;
    versionNumber: number;
    versionLabel: string;
    gitCommitSha?: string | null;
    changeLog?: string | null;
    contentMarkdown?: string | null;
    status: string;
    isOfficial: boolean;
    createdAt: string;
    uploadedBy: { fullName: string; email: string };
    approvalRequest?: {
      id: string;
      status: string;
      currentStep: number;
      totalSteps: number;
    } | null;
  }>;
  acls: Array<{
    id: string;
    userId: string;
    accessLevel: 'READ' | 'WRITE' | 'ADMIN';
    user?: { id: string; fullName: string; email: string };
  }>;
}

export default function PeopleCorporateDmsPage() {
  const [folderTree, setFolderTree] = useState<FolderNode[]>([]);
  const [flatFolders, setFlatFolders] = useState<FolderNode[]>([]);
  const [selectedFolderId, setSelectedFolderId] = useState<string | null>(null);

  const [documents, setDocuments] = useState<DmsDocListItem[]>([]);
  const [users, setUsers] = useState<Array<{ id: string; fullName: string; email: string }>>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [forbiddenMsg, setForbiddenMsg] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null,
  );

  const [syncingHandbook, setSyncingHandbook] = useState(false);
  const [lastSyncBanner, setLastSyncBanner] = useState<{
    repo: string;
    commitSha: string;
    versionLabel: string;
    files: string[];
  } | null>(null);

  // Selected Document Detail & Preview
  const [activeDoc, setActiveDoc] = useState<DmsDocDetail | null>(null);
  const [previewVersionNum, setPreviewVersionNum] = useState<number>(1);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewMarkdown, setPreviewMarkdown] = useState<string | null>(null);

  // Modals
  const [showNewFolder, setShowNewFolder] = useState(false);
  const [folderName, setFolderName] = useState('');
  const [folderDesc, setFolderDesc] = useState('');

  const [showNewDoc, setShowNewDoc] = useState(false);
  const [docTitle, setDocTitle] = useState('');
  const [docCategory, setDocCategory] = useState('POLICY');
  const [docMarkdown, setDocMarkdown] = useState(
    '# Corporate Security Policy\n\nAll production repositories enforce mandatory peer review and SAST gates.',
  );

  const [showNewVersion, setShowNewVersion] = useState(false);
  const [verLabel, setVerLabel] = useState('');
  const [verChangeLog, setVerChangeLog] = useState('Updated policy controls for Q4 audit.');
  const [verMarkdown, setVerMarkdown] = useState('');

  const [showAclModal, setShowAclModal] = useState(false);
  const [aclUserId, setAclUserId] = useState('');
  const [aclLevel, setAclLevel] = useState<'READ' | 'WRITE' | 'ADMIN'>('READ');

  const [busyAction, setBusyAction] = useState(false);

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    setForbiddenMsg(null);
    try {
      const params = new URLSearchParams();
      if (selectedFolderId) params.set('folderId', selectedFolderId);
      if (searchQuery.trim()) params.set('search', searchQuery.trim());
      const qs = params.toString();

      const [foldersRes, docsRes, refRes] = await Promise.all([
        apiFetch<{ tree: FolderNode[]; folders: FolderNode[] }>('/people/dms/folders'),
        apiFetch<DmsDocListItem[]>(`/people/dms/documents${qs ? `?${qs}` : ''}`),
        apiFetch<{ users: Array<{ id: string; fullName: string; email: string }> }>(
          '/people/reference',
        ).catch(() => ({ users: [] })),
      ]);

      setFolderTree(foldersRes.tree ?? []);
      setFlatFolders(foldersRes.folders ?? []);
      setDocuments(docsRes);
      setUsers(refRes.users);
      if (!aclUserId && refRes.users[0]?.id) {
        setAclUserId(refRes.users[0].id);
      }
    } catch (err: any) {
      if (err instanceof ApiError && err.status === 403) {
        setForbiddenMsg(err.message);
      } else {
        setFeedback({ type: 'error', message: err.message || 'Failed to load Corporate DMS' });
      }
    } finally {
      setLoading(false);
    }
  }, [selectedFolderId, searchQuery, aclUserId]);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  const openDocument = async (docId: string) => {
    try {
      const detail = await apiFetch<DmsDocDetail>(`/people/dms/documents/${docId}`);
      setActiveDoc(detail);
      const latestVer = detail.versions[0];
      if (latestVer) {
        setPreviewVersionNum(latestVer.versionNumber);
        setPreviewMarkdown(latestVer.contentMarkdown ?? null);
        setPreviewUrl(detail.downloadUrl);
        setVerLabel(`v${latestVer.versionNumber + 1}.0`);
        setVerMarkdown(latestVer.contentMarkdown ?? '');
      }
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Failed to inspect document' });
    }
  };

  const handleSelectVersionPreview = async (docId: string, versionNumber: number) => {
    setPreviewVersionNum(versionNumber);
    try {
      const dl = await apiFetch<{ downloadUrl: string; contentMarkdown?: string | null }>(
        `/people/dms/documents/${docId}/versions/${versionNumber}/download`,
      );
      setPreviewUrl(dl.downloadUrl);
      setPreviewMarkdown(dl.contentMarkdown ?? null);
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Failed to load version preview' });
    }
  };

  const handleSyncHandbook = async () => {
    setSyncingHandbook(true);
    setFeedback(null);
    try {
      const res = await apiFetch<{
        document: DmsDocDetail;
        syncedFrom: { org: string; repo: string; commitSha: string; files: string[] };
      }>('/people/dms/sync-handbook', {
        method: 'POST',
        body: JSON.stringify({
          branch: 'main',
          filePath: 'chapters/01-security-and-acceptable-use.md',
        }),
      });

      setLastSyncBanner({
        repo: `${res.syncedFrom.org}/${res.syncedFrom.repo}`,
        commitSha: res.syncedFrom.commitSha,
        versionLabel: res.document.currentVersionLabel,
        files: res.syncedFrom.files,
      });
      setFeedback({
        type: 'success',
        message: `Synced Employee Handbook (${res.document.code} ${res.document.currentVersionLabel}) from ${res.syncedFrom.org}/${res.syncedFrom.repo} @ ${res.syncedFrom.commitSha.slice(0, 8)}!`,
      });
      await loadWorkspace();
      await openDocument(res.document.id);
    } catch (err: any) {
      setFeedback({
        type: 'error',
        message: err.message || 'Failed to sync Employee Handbook from Gitea',
      });
    } finally {
      setSyncingHandbook(false);
    }
  };

  const handleCreateFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyAction(true);
    try {
      await apiFetch('/people/dms/folders', {
        method: 'POST',
        body: JSON.stringify({
          name: folderName,
          description: folderDesc,
          parentId: selectedFolderId,
          department: 'PEOPLE-OPS',
        }),
      });
      setShowNewFolder(false);
      setFolderName('');
      setFolderDesc('');
      setFeedback({ type: 'success', message: `Created folder "${folderName}".` });
      await loadWorkspace();
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Failed to create folder' });
    } finally {
      setBusyAction(false);
    }
  };

  const handleCreateDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyAction(true);
    try {
      const created = await apiFetch<DmsDocDetail>('/people/dms/documents', {
        method: 'POST',
        body: JSON.stringify({
          title: docTitle,
          folderId: selectedFolderId,
          category: docCategory,
          mimeType: 'text/markdown',
          contentMarkdown: docMarkdown,
          versionLabel: 'v1.0',
        }),
      });
      setShowNewDoc(false);
      setDocTitle('');
      setFeedback({
        type: 'success',
        message: `Created Corporate DMS document ${created.code} (v1.0) in MinIO.`,
      });
      await loadWorkspace();
      await openDocument(created.id);
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Failed to create document' });
    } finally {
      setBusyAction(false);
    }
  };

  const handleUploadVersion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeDoc) return;
    setBusyAction(true);
    try {
      await apiFetch(`/people/dms/documents/${activeDoc.id}/versions`, {
        method: 'POST',
        body: JSON.stringify({
          versionLabel: verLabel || undefined,
          changeLog: verChangeLog,
          contentMarkdown: verMarkdown,
          mimeType: 'text/markdown',
        }),
      });
      setShowNewVersion(false);
      setFeedback({
        type: 'success',
        message: `Uploaded new version ${verLabel} for ${activeDoc.code} via MinIO StorageService.`,
      });
      await loadWorkspace();
      await openDocument(activeDoc.id);
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Failed to upload new version' });
    } finally {
      setBusyAction(false);
    }
  };

  const handlePublishApproval = async () => {
    if (!activeDoc) return;
    setBusyAction(true);
    try {
      const res = await apiFetch<{ approvalRequestId: string }>(
        `/people/dms/documents/${activeDoc.id}/publish`,
        {
          method: 'POST',
          body: JSON.stringify({
            summary: `Requesting official compliance sign-off for ${activeDoc.code} (${activeDoc.currentVersionLabel})`,
          }),
        },
      );
      setFeedback({
        type: 'success',
        message: `Submitted ${activeDoc.code} (${activeDoc.currentVersionLabel}) to Polymorphic DOCUMENT Approval Workflow (${res.approvalRequestId.slice(0, 8)})!`,
      });
      await loadWorkspace();
      await openDocument(activeDoc.id);
    } catch (err: any) {
      setFeedback({
        type: 'error',
        message: err.message || 'Failed to submit DOCUMENT approval request',
      });
    } finally {
      setBusyAction(false);
    }
  };

  const handleGrantAcl = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeDoc || !aclUserId) return;
    setBusyAction(true);
    try {
      await apiFetch(`/people/dms/documents/${activeDoc.id}/acls`, {
        method: 'POST',
        body: JSON.stringify({
          userId: aclUserId,
          accessLevel: aclLevel,
        }),
      });
      setFeedback({
        type: 'success',
        message: `Granted ${aclLevel} ResourceAcl on ${activeDoc.code}.`,
      });
      await openDocument(activeDoc.id);
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Failed to grant ResourceAcl' });
    } finally {
      setBusyAction(false);
    }
  };

  const handleRevokeAcl = async (targetUserId: string) => {
    if (!activeDoc) return;
    try {
      await apiFetch(`/people/dms/documents/${activeDoc.id}/acls/${targetUserId}`, {
        method: 'DELETE',
      });
      await openDocument(activeDoc.id);
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Failed to revoke ACL' });
    }
  };

  if (forbiddenMsg) {
    return (
      <div className="space-y-6">
        <PeopleWorkspaceHeader
          title="Corporate Document Management System (DMS)"
          subtitle="Hierarchical folders, MinIO multi-versioning (v1.0/v2.0), ResourceAcl sharing, DOCUMENT approvals, and live Gitea Employee Handbook sync."
        />
        <PeopleForbiddenBanner message={forbiddenMsg} />
      </div>
    );
  }

  const renderFolderNodes = (nodes: FolderNode[], depth = 0): React.ReactNode =>
    nodes.map((node) => (
      <div key={node.id}>
        <button
          type="button"
          onClick={() => setSelectedFolderId(node.id)}
          style={{ paddingLeft: `${depth * 14 + 10}px` }}
          className={`flex w-full items-center justify-between rounded-md py-1.5 pr-2 text-left text-xs transition ${
            selectedFolderId === node.id
              ? 'bg-slate-900 font-semibold text-white dark:bg-slate-100 dark:text-slate-900'
              : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
          }`}
        >
          <span className="flex items-center gap-1.5 truncate">
            <FolderOpen className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{node.path}</span>
          </span>
          <span className="font-mono text-[10px] opacity-75">{node.documentCount}</span>
        </button>
        {node.children?.length > 0 && renderFolderNodes(node.children, depth + 1)}
      </div>
    ));

  return (
    <div className="space-y-6" data-testid="people-dms-page">
      <PeopleWorkspaceHeader
        title="Corporate Document Management System (DMS)"
        subtitle="Manage /security-assessments, /hr-onboarding, and /corporate-policies with MinIO file versioning (v1.0/v2.0), ResourceAcl sharing, DOCUMENT approval workflows, and live Gitea Employee Handbook sync."
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              disabled={syncingHandbook}
              data-testid="sync-handbook-btn"
              onClick={() => void handleSyncHandbook()}
            >
              {syncingHandbook ? (
                <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
              ) : (
                <BookOpen className="mr-1.5 h-4 w-4 text-indigo-600" />
              )}
              Sync Employee Handbook from Gitea
            </Button>
            <Button variant="outline" size="sm" onClick={() => setShowNewFolder(true)}>
              <FolderPlus className="mr-1.5 h-4 w-4" />
              New Folder
            </Button>
            <Button
              size="sm"
              data-testid="dms-new-doc-btn"
              onClick={() => setShowNewDoc(true)}
            >
              <FilePlus2 className="mr-1.5 h-4 w-4" />
              New Document
            </Button>
          </>
        }
      />

      {feedback && (
        <Alert variant={feedback.type === 'error' ? 'destructive' : 'default'}>
          {feedback.type === 'error' ? (
            <AlertCircle className="h-4 w-4" />
          ) : (
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          )}
          <AlertDescription>{feedback.message}</AlertDescription>
        </Alert>
      )}

      {lastSyncBanner && (
        <div
          data-testid="handbook-sync-banner"
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-indigo-500/40 bg-indigo-500/10 px-4 py-2.5 text-xs"
        >
          <div className="flex items-center gap-2">
            <FolderGit2 className="h-4 w-4 text-indigo-600" />
            <span>
              Synced <strong>DOC-POL-2026-001 ({lastSyncBanner.versionLabel})</strong> from Gitea{' '}
              <code className="font-mono">{lastSyncBanner.repo}</code> @{' '}
              <code className="font-mono font-semibold">
                {lastSyncBanner.commitSha.slice(0, 10)}
              </code>
            </span>
          </div>
          <span className="font-mono text-[11px] text-slate-600 dark:text-slate-300">
            Files: {lastSyncBanner.files.join(', ')}
          </span>
        </div>
      )}

      {/* Main Split Grid */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Left Folder Tree */}
        <Card className="lg:col-span-3">
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center justify-between text-sm">
              <span>Corporate Folders</span>
              <button
                type="button"
                onClick={() => void loadWorkspace()}
                className="text-slate-400 hover:text-slate-700"
              >
                <RefreshCw className="h-3.5 w-3.5" />
              </button>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-1">
            <button
              type="button"
              onClick={() => setSelectedFolderId(null)}
              className={`flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-xs ${
                selectedFolderId === null
                  ? 'bg-slate-900 font-semibold text-white dark:bg-slate-100 dark:text-slate-900'
                  : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300'
              }`}
            >
              <span>All Corporate Folders</span>
              <span className="font-mono text-[10px]">{flatFolders.length}</span>
            </button>
            {renderFolderNodes(folderTree)}
          </CardContent>
        </Card>

        {/* Center Document Table */}
        <Card className={activeDoc ? 'lg:col-span-5' : 'lg:col-span-9'}>
          <CardHeader className="pb-3">
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
                <Input
                  placeholder="Search DOC-POL-2026-001, title, tag..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="h-9 pl-8 text-xs"
                />
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="flex items-center justify-center py-12 text-xs text-slate-500">
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Loading corporate documents...
              </div>
            ) : documents.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-500">
                No documents found in this folder.
              </div>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {documents.map((doc) => (
                  <div
                    key={doc.id}
                    data-testid={`dms-doc-row-${doc.code}`}
                    onClick={() => void openDocument(doc.id)}
                    className={`cursor-pointer py-3 px-2 transition hover:bg-slate-50 dark:hover:bg-slate-900/50 ${
                      activeDoc?.id === doc.id ? 'bg-slate-100/70 dark:bg-slate-900' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <FileText className="h-4 w-4 text-indigo-600" />
                        <span className="font-mono text-xs font-semibold">{doc.code}</span>
                        <Badge variant="outline" className="font-mono text-[10px]">
                          {doc.currentVersionLabel}
                        </Badge>
                        <Badge variant="secondary" className="text-[10px]">
                          {doc.status}
                        </Badge>
                      </div>
                      <span className="text-[11px] text-slate-400">{doc.category}</span>
                    </div>
                    <div className="mt-1 text-sm font-medium">{doc.title}</div>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                      <span>{doc.folder?.path ?? '/'}</span>
                      <span>· Owner: {doc.owner.fullName}</span>
                      {doc.syncedCommitSha && (
                        <Badge
                          variant="outline"
                          className="border-indigo-400/50 font-mono text-[10px] text-indigo-600"
                        >
                          git @ {doc.syncedCommitSha.slice(0, 8)}
                        </Badge>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Right Preview & Governance Drawer */}
        {activeDoc && (
          <Card className="lg:col-span-4" data-testid="dms-doc-preview-panel">
            <CardHeader className="pb-2">
              <div className="flex items-start justify-between">
                <div>
                  <div className="font-mono text-xs font-semibold text-indigo-600">
                    {activeDoc.code} · {activeDoc.currentVersionLabel}
                  </div>
                  <CardTitle className="text-base">{activeDoc.title}</CardTitle>
                </div>
                <button type="button" onClick={() => setActiveDoc(null)}>
                  <X className="h-4 w-4 text-slate-400" />
                </button>
              </div>
            </CardHeader>
            <CardContent className="space-y-4 text-xs">
              <div className="flex flex-wrap gap-1.5">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setShowNewVersion(true)}
                  data-testid="dms-upload-version-btn"
                >
                  <Upload className="mr-1 h-3.5 w-3.5" />
                  Upload v{activeDoc.versions.length + 1}.0
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setShowAclModal(true)}
                  data-testid="dms-share-acl-btn"
                >
                  <Share2 className="mr-1 h-3.5 w-3.5" />
                  ACL ({activeDoc.acls?.length ?? 0})
                </Button>
                {activeDoc.status !== 'PUBLISHED' && (
                  <Button
                    size="sm"
                    disabled={busyAction}
                    onClick={() => void handlePublishApproval()}
                    data-testid="dms-publish-approval-btn"
                  >
                    <Send className="mr-1 h-3.5 w-3.5" />
                    Submit Approval
                  </Button>
                )}
                {previewUrl && (
                  <a
                    href={previewUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex h-8 items-center gap-1 rounded-md border px-2.5 font-medium hover:bg-slate-100"
                  >
                    <Download className="h-3.5 w-3.5" />
                    MinIO
                  </a>
                )}
              </div>

              {/* Version Selector */}
              <div>
                <Label className="text-xs">Version History</Label>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {activeDoc.versions.map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() =>
                        void handleSelectVersionPreview(activeDoc.id, v.versionNumber)
                      }
                      className={`rounded border px-2 py-1 font-mono text-[11px] ${
                        previewVersionNum === v.versionNumber
                          ? 'border-indigo-600 bg-indigo-50 font-bold text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300'
                          : 'border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      {v.versionLabel} ({v.status})
                    </button>
                  ))}
                </div>
              </div>

              {/* Inline Markdown or PDF Preview */}
              <div className="space-y-1">
                <Label className="text-xs">Inline Content Preview</Label>
                {activeDoc.mimeType.includes('pdf') && previewUrl ? (
                  <iframe
                    title="PDF Preview"
                    src={previewUrl}
                    className="h-64 w-full rounded border"
                  />
                ) : (
                  <pre className="max-h-72 overflow-auto whitespace-pre-wrap rounded-md border border-slate-200 bg-slate-50 p-3 font-mono text-[11px] leading-relaxed dark:border-slate-800 dark:bg-slate-900">
                    {previewMarkdown || 'Binary object stored in MinIO S3. Click MinIO to download.'}
                  </pre>
                )}
              </div>
            </CardContent>
          </Card>
        )}
      </div>

      {/* New Folder Modal */}
      {showNewFolder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-lg border bg-white p-6 shadow-xl dark:bg-slate-950">
            <h2 className="text-base font-semibold">Create Corporate DMS Folder</h2>
            <form onSubmit={handleCreateFolder} className="mt-4 space-y-3">
              <div>
                <Label htmlFor="folder-name">Folder Name</Label>
                <Input
                  id="folder-name"
                  required
                  value={folderName}
                  onChange={(e) => setFolderName(e.target.value)}
                  placeholder="e.g. Q4 Audit Evidence"
                />
              </div>
              <div>
                <Label htmlFor="folder-desc">Description</Label>
                <Input
                  id="folder-desc"
                  value={folderDesc}
                  onChange={(e) => setFolderDesc(e.target.value)}
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setShowNewFolder(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={busyAction}>
                  Create Folder
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* New Document Modal */}
      {showNewDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-lg border bg-white p-6 shadow-xl dark:bg-slate-950">
            <h2 className="text-base font-semibold">Create Corporate Document (v1.0)</h2>
            <form onSubmit={handleCreateDocument} className="mt-4 space-y-3">
              <div>
                <Label htmlFor="doc-title">Document Title</Label>
                <Input
                  id="doc-title"
                  required
                  value={docTitle}
                  onChange={(e) => setDocTitle(e.target.value)}
                  placeholder="e.g. Zero-Trust Access Control Standard 2026"
                />
              </div>
              <div>
                <Label htmlFor="doc-cat">Category</Label>
                <select
                  id="doc-cat"
                  value={docCategory}
                  onChange={(e) => setDocCategory(e.target.value)}
                  className="mt-1 h-9 w-full rounded-md border border-slate-200 bg-white px-2 text-xs dark:border-slate-800 dark:bg-slate-950"
                >
                  {['POLICY', 'HANDBOOK', 'SOP', 'REPORT', 'CONTRACT', 'NDA', 'CV', 'OTHER'].map(
                    (c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ),
                  )}
                </select>
              </div>
              <div>
                <Label htmlFor="doc-md">Markdown Body (Uploaded to MinIO)</Label>
                <textarea
                  id="doc-md"
                  rows={5}
                  value={docMarkdown}
                  onChange={(e) => setDocMarkdown(e.target.value)}
                  className="mt-1 w-full rounded-md border p-2 font-mono text-xs dark:border-slate-800 dark:bg-slate-900"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setShowNewDoc(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={busyAction}>
                  Upload v1.0
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Upload New Version Modal */}
      {showNewVersion && activeDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-lg border bg-white p-6 shadow-xl dark:bg-slate-950">
            <h2 className="text-base font-semibold">
              Upload New Version — {activeDoc.code}
            </h2>
            <form onSubmit={handleUploadVersion} className="mt-4 space-y-3">
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <Label>Version Label</Label>
                  <Input
                    value={verLabel}
                    onChange={(e) => setVerLabel(e.target.value)}
                    placeholder="v2.0"
                  />
                </div>
                <div>
                  <Label>Change Note</Label>
                  <Input
                    value={verChangeLog}
                    onChange={(e) => setVerChangeLog(e.target.value)}
                  />
                </div>
              </div>
              <div>
                <Label>Updated Markdown Content</Label>
                <textarea
                  rows={5}
                  value={verMarkdown}
                  onChange={(e) => setVerMarkdown(e.target.value)}
                  className="mt-1 w-full rounded-md border p-2 font-mono text-xs dark:border-slate-800 dark:bg-slate-900"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setShowNewVersion(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={busyAction}>
                  Save Version to MinIO
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Per-Document ResourceAcl Sharing Modal */}
      {showAclModal && activeDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-lg border bg-white p-6 shadow-xl dark:bg-slate-950">
            <div className="flex items-center justify-between border-b pb-2">
              <h2 className="text-base font-semibold">
                ResourceAcl Sharing — {activeDoc.code}
              </h2>
              <button type="button" onClick={() => setShowAclModal(false)}>
                <X className="h-4 w-4 text-slate-400" />
              </button>
            </div>

            <form onSubmit={handleGrantAcl} className="mt-3 flex gap-2">
              <select
                value={aclUserId}
                onChange={(e) => setAclUserId(e.target.value)}
                className="h-9 flex-1 rounded-md border border-slate-200 bg-white px-2 text-xs dark:border-slate-800 dark:bg-slate-950"
              >
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.fullName} ({u.email})
                  </option>
                ))}
              </select>
              <select
                value={aclLevel}
                onChange={(e) => setAclLevel(e.target.value as 'READ' | 'WRITE' | 'ADMIN')}
                className="h-9 rounded-md border border-slate-200 bg-white px-2 text-xs dark:border-slate-800 dark:bg-slate-950"
              >
                <option value="READ">READ</option>
                <option value="WRITE">WRITE</option>
                <option value="ADMIN">ADMIN</option>
              </select>
              <Button type="submit" size="sm" disabled={busyAction}>
                Grant
              </Button>
            </form>

            <div className="mt-4 max-h-48 space-y-1.5 overflow-y-auto text-xs">
              {(activeDoc.acls ?? []).map((acl) => (
                <div
                  key={acl.id}
                  className="flex items-center justify-between rounded border px-2.5 py-1.5"
                >
                  <div>
                    <div className="font-medium">{acl.user?.fullName ?? acl.userId}</div>
                    <div className="font-mono text-[10px] text-slate-500">
                      {acl.user?.email}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="outline">{acl.accessLevel}</Badge>
                    <button
                      type="button"
                      onClick={() => void handleRevokeAcl(acl.userId)}
                      className="text-rose-500 hover:text-rose-700"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
