'use client';

import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Folder,
  FolderOpen,
  FolderPlus,
  Layers,
  Lock,
  Pencil,
  Trash2,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { DmsFolderFlat, DmsFolderNode } from '../types';

interface FolderTreeSidebarProps {
  tree: DmsFolderNode[];
  folders: DmsFolderFlat[];
  selectedFolderId: string | null;
  canWrite: boolean;
  onSelectFolder: (folderId: string | null) => void;
  onCreateFolder: (payload: {
    name: string;
    parentId?: string | null;
    department?: string;
    description?: string;
  }) => Promise<void>;
  onRenameFolder: (
    folderId: string,
    payload: { name: string; department?: string | null; description?: string | null },
  ) => Promise<void>;
  onDeleteFolder: (folderId: string, folderName: string) => Promise<void>;
}

export function FolderTreeSidebar({
  tree,
  folders,
  selectedFolderId,
  canWrite,
  onSelectFolder,
  onCreateFolder,
  onRenameFolder,
  onDeleteFolder,
}: FolderTreeSidebarProps) {
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [folderDialog, setFolderDialog] = useState<{
    mode: 'create' | 'edit';
    folderId?: string;
    parentId?: string | null;
    name: string;
    department: string;
    description: string;
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const toggleExpand = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setExpandedIds((prev) => ({ ...prev, [id]: !(prev[id] ?? true) }));
  };

  const openCreateModal = (parentId: string | null = null, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setFolderDialog({
      mode: 'create',
      parentId,
      name: '',
      department: '',
      description: '',
    });
  };

  const openEditModal = (node: DmsFolderNode, e: React.MouseEvent) => {
    e.stopPropagation();
    setFolderDialog({
      mode: 'edit',
      folderId: node.id,
      parentId: node.parentId,
      name: node.name,
      department: node.department ?? '',
      description: node.description ?? '',
    });
  };

  const handleSaveFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!folderDialog || !folderDialog.name.trim()) return;
    setSubmitting(true);
    try {
      if (folderDialog.mode === 'create') {
        await onCreateFolder({
          name: folderDialog.name.trim(),
          parentId: folderDialog.parentId || undefined,
          department: folderDialog.department.trim() || undefined,
          description: folderDialog.description.trim() || undefined,
        });
      } else if (folderDialog.folderId) {
        await onRenameFolder(folderDialog.folderId, {
          name: folderDialog.name.trim(),
          department: folderDialog.department.trim() || null,
          description: folderDialog.description.trim() || null,
        });
      }
      setFolderDialog(null);
    } finally {
      setSubmitting(false);
    }
  };

  const renderNode = (node: DmsFolderNode, depth = 0) => {
    const isExpanded = expandedIds[node.id] ?? true;
    const isSelected = selectedFolderId === node.id;
    const hasChildren = node.children && node.children.length > 0;

    return (
      <div key={node.id} className="select-none">
        <div
          onClick={() => onSelectFolder(node.id)}
          style={{ paddingLeft: `${depth * 14 + 8}px` }}
          className={`group flex cursor-pointer items-center justify-between rounded-md py-1.5 pr-2 text-sm transition-colors ${
            isSelected
              ? 'bg-primary/10 font-medium text-primary'
              : 'text-foreground/85 hover:bg-muted'
          }`}
          title={node.path}
        >
          <div className="flex min-w-0 flex-1 items-center gap-1.5">
            {hasChildren ? (
              <button
                type="button"
                onClick={(e) => toggleExpand(node.id, e)}
                className="rounded p-0.5 text-muted-foreground hover:bg-background"
                aria-label="Toggle folder"
              >
                {isExpanded ? (
                  <ChevronDown className="h-3.5 w-3.5" />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5" />
                )}
              </button>
            ) : (
              <span className="w-4" />
            )}

            {isSelected ? (
              <FolderOpen className="h-4 w-4 shrink-0 text-primary" />
            ) : (
              <Folder className="h-4 w-4 shrink-0 text-amber-500" />
            )}

            <span className="truncate">{node.name}</span>
            {node.isSystem && (
              <span title="System folder">
                <Lock className="h-3 w-3 shrink-0 text-muted-foreground" />
              </span>
            )}
          </div>

          <div className="ml-1 flex items-center gap-1">
            {canWrite && (
              <div className="hidden items-center gap-0.5 group-hover:flex">
                <button
                  type="button"
                  onClick={(e) => openCreateModal(node.id, e)}
                  className="rounded p-1 text-muted-foreground hover:bg-background hover:text-foreground"
                  title="New subfolder"
                >
                  <FolderPlus className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={(e) => openEditModal(node, e)}
                  className="rounded p-1 text-muted-foreground hover:bg-background hover:text-foreground"
                  title="Rename / edit folder"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </button>
                {!node.isSystem && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void onDeleteFolder(node.id, node.name);
                    }}
                    className="rounded p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                    title="Delete folder"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            )}

            <Badge variant="secondary" className="h-5 px-1.5 text-[10px]">
              {node.documentCount}
            </Badge>
          </div>
        </div>

        {hasChildren && isExpanded && (
          <div className="mt-0.5 space-y-0.5">
            {node.children.map((child) => renderNode(child, depth + 1))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="flex h-full flex-col rounded-xl border bg-card p-3 shadow-sm">
      <div className="mb-3 flex items-center justify-between px-1">
        <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Folder Hierarchy
        </span>
        {canWrite && (
          <Button
            size="sm"
            variant="outline"
            className="h-7 px-2 text-xs"
            onClick={() => openCreateModal(null)}
          >
            <FolderPlus className="h-3.5 w-3.5" />
            New Folder
          </Button>
        )}
      </div>

      <div className="space-y-0.5 overflow-y-auto">
        <div
          onClick={() => onSelectFolder(null)}
          className={`flex cursor-pointer items-center justify-between rounded-md px-2.5 py-1.5 text-sm transition-colors ${
            selectedFolderId === null
              ? 'bg-primary/10 font-medium text-primary'
              : 'text-foreground/85 hover:bg-muted'
          }`}
        >
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 shrink-0" />
            <span>All Permitted Documents</span>
          </div>
        </div>

        <div
          onClick={() => onSelectFolder('root')}
          className={`flex cursor-pointer items-center justify-between rounded-md px-2.5 py-1.5 text-sm transition-colors ${
            selectedFolderId === 'root'
              ? 'bg-primary/10 font-medium text-primary'
              : 'text-foreground/85 hover:bg-muted'
          }`}
        >
          <div className="flex items-center gap-2">
            <Folder className="h-4 w-4 shrink-0 text-slate-400" />
            <span>Unfiled (Root)</span>
          </div>
        </div>

        <div className="my-2 border-t" />

        {tree.length === 0 ? (
          <p className="px-2 py-4 text-xs text-muted-foreground">
            No folders created yet.
          </p>
        ) : (
          tree.map((node) => renderNode(node, 0))
        )}
      </div>

      {/* Create / Rename Folder Modal */}
      {folderDialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-xl border bg-card p-6 shadow-xl">
            <h3 className="text-lg font-semibold">
              {folderDialog.mode === 'create'
                ? folderDialog.parentId
                  ? 'Create Subfolder'
                  : 'Create Root Folder'
                : 'Rename / Update Folder'}
            </h3>
            {folderDialog.mode === 'create' && folderDialog.parentId && (
              <p className="mt-1 text-xs text-muted-foreground">
                Parent:{' '}
                <code className="rounded bg-muted px-1 py-0.5">
                  {folders.find((f) => f.id === folderDialog.parentId)?.path || '/'}
                </code>
              </p>
            )}

            <form onSubmit={handleSaveFolder} className="mt-4 space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="dms-folder-name">Folder Name *</Label>
                <Input
                  id="dms-folder-name"
                  value={folderDialog.name}
                  onChange={(e) =>
                    setFolderDialog({ ...folderDialog, name: e.target.value })
                  }
                  placeholder="e.g. SOC2 Type II Evidence"
                  required
                  autoFocus
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="dms-folder-dept">Department (Optional)</Label>
                <Input
                  id="dms-folder-dept"
                  value={folderDialog.department}
                  onChange={(e) =>
                    setFolderDialog({ ...folderDialog, department: e.target.value })
                  }
                  placeholder="e.g. Security & Governance"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="dms-folder-desc">Description (Optional)</Label>
                <Input
                  id="dms-folder-desc"
                  value={folderDialog.description}
                  onChange={(e) =>
                    setFolderDialog({ ...folderDialog, description: e.target.value })
                  }
                  placeholder="Brief summary of documents stored here"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setFolderDialog(null)}
                  disabled={submitting}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={submitting || !folderDialog.name.trim()}>
                  {submitting
                    ? 'Saving...'
                    : folderDialog.mode === 'create'
                      ? 'Create Folder'
                      : 'Save Changes'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
