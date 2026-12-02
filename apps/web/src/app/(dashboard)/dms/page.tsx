'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  FilePlus2,
  FileText,
  FolderOpen,
  Loader2,
  RefreshCw,
  Search,
  Share2,
  ShieldCheck,
} from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/context/auth-context';
import { apiFetch } from '@/lib/api-client';
import {
  DocumentDetailDrawer,
  statusBadgeVariant,
} from './components/document-detail-drawer';
import {
  CreateDocumentModal,
  DocumentAclModal,
  PublishDocumentModal,
  UploadNewVersionModal,
} from './components/document-modals';
import { FolderTreeSidebar } from './components/folder-tree-sidebar';
import {
  DmsDocumentDetail,
  DmsDocumentItem,
  DmsFolderFlat,
  DmsFolderNode,
  DmsFoldersResponse,
  DOCUMENT_CATEGORIES,
  DOCUMENT_STATUSES,
  DocumentCategory,
  DocumentStatus,
} from './types';

export default function DmsPage() {
  const { user, hasPermission, hasRole } = useAuth();

  const canWrite = hasPermission('dms:write');
  const canPublish = hasPermission('dms:publish');
  const canManage = hasPermission('dms:manage');
  const isAdmin = hasRole('ADMIN');

  const [folderTree, setFolderTree] = useState<DmsFolderNode[]>([]);
  const [flatFolders, setFlatFolders] = useState<DmsFolderFlat[]>([]);
  const [selectedFolderId, setSelectedFolderId] = useState<string | null>(null);

  const [documents, setDocuments] = useState<DmsDocumentItem[]>([]);
  const [loadingDocs, setLoadingDocs] = useState(true);

  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<DocumentCategory | 'ALL'>('ALL');
  const [statusFilter, setStatusFilter] = useState<DocumentStatus | 'ALL'>('ALL');

  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  // Active document drawer & modals
  const [selectedDocId, setSelectedDocId] = useState<string | null>(null);
  const [activeDocDetail, setActiveDocDetail] = useState<DmsDocumentDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const [createDocOpen, setCreateDocOpen] = useState(false);
  const [newVersionOpen, setNewVersionOpen] = useState(false);
  const [publishModalOpen, setPublishModalOpen] = useState(false);
  const [aclModalOpen, setAclModalOpen] = useState(false);

  const loadFolders = useCallback(async () => {
    try {
      const res = await apiFetch<DmsFoldersResponse>('/dms/folders');
      setFolderTree(res.tree ?? []);
      setFlatFolders(res.folders ?? []);
    } catch (err: any) {
      setFeedback({
        type: 'error',
        message: err.message || 'Failed to load DMS folder hierarchy',
      });
    }
  }, []);

  const loadDocuments = useCallback(async () => {
    setLoadingDocs(true);
    try {
      const params = new URLSearchParams();
      if (selectedFolderId) params.set('folderId', selectedFolderId);
      if (categoryFilter !== 'ALL') params.set('category', categoryFilter);
      if (statusFilter !== 'ALL') params.set('status', statusFilter);
      if (searchQuery.trim()) params.set('search', searchQuery.trim());

      const qs = params.toString();
      const list = await apiFetch<DmsDocumentItem[]>(
        `/dms/documents${qs ? `?${qs}` : ''}`,
      );
      setDocuments(list);
    } catch (err: any) {
      setDocuments([]);
      setFeedback({
        type: 'error',
        message: err.message || 'Failed to load DMS documents',
      });
    } finally {
      setLoadingDocs(false);
    }
  }, [selectedFolderId, categoryFilter, statusFilter, searchQuery]);

  const loadDocumentDetail = useCallback(async (docId: string) => {
    setSelectedDocId(docId);
    setLoadingDetail(true);
    try {
      const detail = await apiFetch<DmsDocumentDetail>(`/dms/documents/${docId}`);
      setActiveDocDetail(detail);
    } catch (err: any) {
      setSelectedDocId(null);
      setActiveDocDetail(null);
      setFeedback({
        type: 'error',
        message: err.message || 'Access denied or failed to load document details',
      });
    } finally {
      setLoadingDetail(false);
    }
  }, []);

  useEffect(() => {
    void loadFolders();
  }, [loadFolders]);

  useEffect(() => {
    void loadDocuments();
  }, [loadDocuments]);

  const refreshAll = async (reopenDocId?: string | null) => {
    await Promise.all([loadFolders(), loadDocuments()]);
    const target = reopenDocId !== undefined ? reopenDocId : selectedDocId;
    if (target) {
      await loadDocumentDetail(target);
    }
  };

  // Folder handlers
  const handleCreateFolder = async (payload: {
    name: string;
    parentId?: string | null;
    department?: string;
    description?: string;
  }) => {
    try {
      await apiFetch('/dms/folders', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setFeedback({ type: 'success', message: `Created folder "${payload.name}".` });
      await loadFolders();
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Failed to create folder' });
    }
  };

  const handleRenameFolder = async (
    folderId: string,
    payload: { name: string; department?: string | null; description?: string | null },
  ) => {
    try {
      await apiFetch(`/dms/folders/${folderId}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      setFeedback({ type: 'success', message: 'Folder updated.' });
      await refreshAll();
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Failed to update folder' });
    }
  };

  const handleDeleteFolder = async (folderId: string, folderName: string) => {
    if (!window.confirm(`Delete folder "${folderName}"? Documents inside will move to Unfiled.`)) {
      return;
    }
    try {
      await apiFetch(`/dms/folders/${folderId}`, { method: 'DELETE' });
      if (selectedFolderId === folderId) {
        setSelectedFolderId(null);
      }
      setFeedback({ type: 'success', message: `Deleted folder "${folderName}".` });
      await refreshAll();
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Failed to delete folder' });
    }
  };

  const handleDeleteDocument = async (docId: string) => {
    if (!window.confirm('Soft-delete this document and all of its versions?')) {
      return;
    }
    try {
      await apiFetch(`/dms/documents/${docId}`, { method: 'DELETE' });
      setSelectedDocId(null);
      setActiveDocDetail(null);
      setFeedback({ type: 'success', message: 'Document deleted.' });
      await Promise.all([loadFolders(), loadDocuments()]);
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Failed to delete document' });
    }
  };

  const activeFolderLabel =
    selectedFolderId === null
      ? 'All Permitted Documents'
      : selectedFolderId === 'root'
        ? 'Unfiled (Root)'
        : flatFolders.find((f) => f.id === selectedFolderId)?.path || 'Selected Folder';

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight">
              Document Management System (DMS)
            </h1>
            <Badge variant="outline" className="gap-1">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
              Per-Document ACL Enforced
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            Hierarchical folders, MinIO S3 multi-versioning (v1.0, v2.0...), inline Markdown/PDF preview, and official compliance publishing.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => void refreshAll()}
            disabled={loadingDocs}
          >
            <RefreshCw className={`h-4 w-4 ${loadingDocs ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
          {canWrite && (
            <Button size="sm" onClick={() => setCreateDocOpen(true)}>
              <FilePlus2 className="h-4 w-4" />
              New Document
            </Button>
          )}
        </div>
      </div>

      {feedback && (
        <Alert variant={feedback.type === 'error' ? 'destructive' : 'success'}>
          {feedback.type === 'error' ? (
            <AlertCircle className="h-4 w-4" />
          ) : (
            <CheckCircle2 className="h-4 w-4" />
          )}
          <AlertDescription className="flex items-center justify-between">
            <span>{feedback.message}</span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="ml-3 text-xs underline opacity-80 hover:opacity-100"
            >
              Dismiss
            </button>
          </AlertDescription>
        </Alert>
      )}

      {/* Main Split Workspace: Folder Tree Sidebar + Document Explorer */}
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="lg:col-span-4 xl:col-span-3">
          <FolderTreeSidebar
            tree={folderTree}
            folders={flatFolders}
            selectedFolderId={selectedFolderId}
            canWrite={canWrite}
            onSelectFolder={setSelectedFolderId}
            onCreateFolder={handleCreateFolder}
            onRenameFolder={handleRenameFolder}
            onDeleteFolder={handleDeleteFolder}
          />
        </div>

        <div className="space-y-4 lg:col-span-8 xl:col-span-9">
          {/* Filter & Search Bar */}
          <Card>
            <CardContent className="p-4">
              <div className="grid gap-3 sm:grid-cols-12">
                <div className="relative sm:col-span-6">
                  <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search title, document code, description, or tag..."
                    className="pl-9"
                  />
                </div>

                <div className="sm:col-span-3">
                  <select
                    value={categoryFilter}
                    onChange={(e) =>
                      setCategoryFilter(e.target.value as DocumentCategory | 'ALL')
                    }
                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm"
                    aria-label="Filter by category"
                  >
                    <option value="ALL">All Categories</option>
                    {DOCUMENT_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-3">
                  <select
                    value={statusFilter}
                    onChange={(e) =>
                      setStatusFilter(e.target.value as DocumentStatus | 'ALL')
                    }
                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm"
                    aria-label="Filter by status"
                  >
                    <option value="ALL">All Statuses</option>
                    {DOCUMENT_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Documents List */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
              <div className="flex items-center gap-2">
                <FolderOpen className="h-4 w-4 text-primary" />
                <CardTitle className="text-base">{activeFolderLabel}</CardTitle>
                <Badge variant="secondary">{documents.length}</Badge>
              </div>
            </CardHeader>

            <CardContent>
              {loadingDocs ? (
                <div className="flex items-center gap-2 py-10 text-sm text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Loading permitted documents...
                </div>
              ) : documents.length === 0 ? (
                <div className="rounded-xl border border-dashed py-12 text-center">
                  <FileText className="mx-auto h-9 w-9 text-muted-foreground" />
                  <p className="mt-2 text-sm font-medium">No documents match this view</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Only documents you own or have been granted explicit `DOCUMENT` / `FOLDER` ACL access to appear here.
                  </p>
                  {canWrite && (
                    <Button
                      size="sm"
                      className="mt-4"
                      onClick={() => setCreateDocOpen(true)}
                    >
                      <FilePlus2 className="h-4 w-4" />
                      Create First Document
                    </Button>
                  )}
                </div>
              ) : (
                <div className="divide-y">
                  {documents.map((doc) => {
                    const latestVer = doc.versions?.[0];
                    return (
                      <div
                        key={doc.id}
                        className="flex flex-col justify-between gap-3 py-4 transition hover:bg-muted/20 sm:flex-row sm:items-center sm:px-2"
                      >
                        <div
                          onClick={() => void loadDocumentDetail(doc.id)}
                          className="min-w-0 flex-1 cursor-pointer space-y-1"
                        >
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-xs text-muted-foreground">
                              {doc.code}
                            </span>
                            <Badge variant="outline" className="text-[10px]">
                              {doc.category}
                            </Badge>
                            <Badge variant={statusBadgeVariant(doc.status)}>
                              {doc.status}
                            </Badge>
                            <Badge variant="secondary" className="font-mono text-[11px]">
                              {doc.currentVersionLabel}
                            </Badge>
                            {latestVer?.isOfficial && (
                              <Badge variant="success" className="text-[10px]">
                                Official
                              </Badge>
                            )}
                          </div>

                          <h3 className="truncate text-sm font-semibold text-foreground hover:text-primary">
                            {doc.title}
                          </h3>

                          {doc.description && (
                            <p className="line-clamp-1 text-xs text-muted-foreground">
                              {doc.description}
                            </p>
                          )}

                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
                            <span>Owner: {doc.owner?.fullName || 'Unknown'}</span>
                            {doc.folder && (
                              <span className="font-mono text-[10px]">
                                {doc.folder.path}
                              </span>
                            )}
                            <span>
                              Updated {new Date(doc.updatedAt).toLocaleDateString()}
                            </span>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-2">
                          {(isAdmin || doc.ownerId === user?.id) && (
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={async () => {
                                await loadDocumentDetail(doc.id);
                                setAclModalOpen(true);
                              }}
                              title="Share / Manage Document ACL"
                            >
                              <Share2 className="h-3.5 w-3.5" />
                              Share
                            </Button>
                          )}
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => void loadDocumentDetail(doc.id)}
                          >
                            <Eye className="h-3.5 w-3.5" />
                            Inspect & Preview
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Document Detail Drawer (Inline Markdown/PDF Preview + Version History Timeline) */}
      {(selectedDocId || loadingDetail) && (
        <DocumentDetailDrawer
          document={activeDocDetail}
          loading={loadingDetail}
          canWrite={canWrite}
          canPublish={canPublish}
          canManage={canManage}
          currentUserId={user?.id}
          isAdmin={isAdmin}
          onClose={() => {
            setSelectedDocId(null);
            setActiveDocDetail(null);
          }}
          onOpenNewVersion={() => setNewVersionOpen(true)}
          onOpenPublish={() => setPublishModalOpen(true)}
          onOpenAcl={() => setAclModalOpen(true)}
          onDeleteDocument={handleDeleteDocument}
        />
      )}

      {/* Create New Document Modal */}
      <CreateDocumentModal
        open={createDocOpen}
        folders={flatFolders}
        defaultFolderId={selectedFolderId}
        onClose={() => setCreateDocOpen(false)}
        onCreated={async (createdId) => {
          setFeedback({
            type: 'success',
            message: 'Document created (v1.0) with owner ADMIN ACL.',
          });
          await refreshAll(createdId);
        }}
      />

      {/* Upload New Version Modal */}
      <UploadNewVersionModal
        open={newVersionOpen}
        document={activeDocDetail}
        onClose={() => setNewVersionOpen(false)}
        onUploaded={async () => {
          setFeedback({
            type: 'success',
            message: 'Uploaded new document version to MinIO S3.',
          });
          await refreshAll();
        }}
      />

      {/* Publish Official Version Modal */}
      <PublishDocumentModal
        open={publishModalOpen}
        document={activeDocDetail}
        onClose={() => setPublishModalOpen(false)}
        onPublishedRequest={async () => {
          setFeedback({
            type: 'success',
            message:
              'Submitted document version to Approval Engine (`DOCUMENT` workflow). Status is now PENDING_APPROVAL.',
          });
          await refreshAll();
        }}
      />

      {/* Per-Document ACL Sharing Modal */}
      <DocumentAclModal
        open={aclModalOpen}
        document={activeDocDetail}
        onClose={() => setAclModalOpen(false)}
        onChanged={async () => {
          await refreshAll();
        }}
      />
    </div>
  );
}
