'use client';

import React, { useState } from 'react';
import {
  FileUp,
  Loader2,
  Shield,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { apiFetch } from '@/lib/api-client';
import {
  DirectoryUserItem,
  ExportReportResponse,
  VulnProjectItem,
  VulnProjectRole,
  VulnProjectStatus,
} from './vuln-types';

const ROLE_ACL_HINT: Record<VulnProjectRole, string> = {
  LEAD: 'ADMIN ACL (Manage members, verify & export)',
  PENTESTER: 'WRITE ACL (Log vulns, attach PoCs & export)',
  DEVELOPER: 'READ ACL (View project & remediate assigned vulns)',
  VIEWER: 'READ ACL (Read-only stakeholder access)',
};

// ============================================================================
// CREATE / EDIT PROJECT MODAL
// ============================================================================

interface CreateProjectModalProps {
  open: boolean;
  onClose: () => void;
  directoryUsers: DirectoryUserItem[];
  currentUserId: string;
  editingProject?: VulnProjectItem | null;
  onSaved: (project: VulnProjectItem) => void;
}

export function CreateProjectModal({
  open,
  onClose,
  directoryUsers,
  currentUserId,
  editingProject,
  onSaved,
}: CreateProjectModalProps) {
  const [name, setName] = useState(editingProject?.name ?? '');
  const [code, setCode] = useState(editingProject?.code ?? '');
  const [clientName, setClientName] = useState(editingProject?.clientName ?? '');
  const [description, setDescription] = useState(editingProject?.description ?? '');
  const [scopeInput, setScopeInput] = useState(
    Array.isArray(editingProject?.scopeAssets)
      ? editingProject!.scopeAssets!.join('\n')
      : '',
  );
  const [status, setStatus] = useState<VulnProjectStatus>(
    editingProject?.status ?? 'ACTIVE',
  );
  const [leadId, setLeadId] = useState(editingProject?.leadId ?? currentUserId);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const scopeAssets = scopeInput
        .split(/[\n,]/)
        .map((s) => s.trim())
        .filter(Boolean);

      if (editingProject) {
        const updated = await apiFetch<VulnProjectItem>(
          `/vulns/projects/${editingProject.id}`,
          {
            method: 'PATCH',
            body: JSON.stringify({
              name,
              clientName: clientName || undefined,
              description: description || undefined,
              scopeAssets,
              status,
              leadId: leadId || undefined,
            }),
          },
        );
        onSaved(updated);
      } else {
        const created = await apiFetch<VulnProjectItem>('/vulns/projects', {
          method: 'POST',
          body: JSON.stringify({
            name,
            code: code.trim() || undefined,
            clientName: clientName || undefined,
            description: description || undefined,
            scopeAssets,
            status,
            leadId: leadId || currentUserId,
          }),
        });
        onSaved(created);
      }
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to save pentest project');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs">
      <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-xl border bg-background p-6 shadow-xl">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold">
              {editingProject ? 'Edit Pentest Project' : 'New Pentest Project'}
            </h2>
            <p className="text-xs text-muted-foreground">
              Projects are strictly isolated using per-resource ACLs (`PROJECT`).
            </p>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose}>
            <X className="h-4 w-4" />
          </Button>
        </div>

        <Separator className="my-4" />

        {error && (
          <Alert variant="destructive" className="mb-4">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="prj-name">Project Name *</Label>
              <Input
                id="prj-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Core Checkout API Q1 Pentest"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="prj-code">Project Code</Label>
              <Input
                id="prj-code"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="Auto (PRJ-YYYY-NNN)"
                disabled={Boolean(editingProject)}
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="prj-client">Client / Business Unit</Label>
              <Input
                id="prj-client"
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                placeholder="Internal Platform / FinTech"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="prj-status">Assessment Status</Label>
              <select
                id="prj-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as VulnProjectStatus)}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <option value="PLANNING">PLANNING</option>
                <option value="ACTIVE">ACTIVE</option>
                <option value="RETESTING">RETESTING</option>
                <option value="COMPLETED">COMPLETED</option>
                <option value="ARCHIVED">ARCHIVED</option>
              </select>
            </div>
          </div>

          {directoryUsers.length > 0 && (
            <div className="space-y-1.5">
              <Label htmlFor="prj-lead">Assessment Lead (Provisioned ADMIN ACL)</Label>
              <select
                id="prj-lead"
                value={leadId}
                onChange={(e) => setLeadId(e.target.value)}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {directoryUsers.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.fullName} ({u.email})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="prj-scope">In-Scope Assets (one URL / CIDR / repo per line)</Label>
            <textarea
              id="prj-scope"
              rows={3}
              value={scopeInput}
              onChange={(e) => setScopeInput(e.target.value)}
              placeholder={'https://api-staging.secops.local\nhttps://pay-staging.secops.local'}
              className="flex w-full rounded-md border border-input bg-background px-3 py-2 font-mono text-xs shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="prj-desc">Executive Scope Summary</Label>
            <textarea
              id="prj-desc"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Grey-box offensive security review covering OWASP Top 10 & API Security..."
              className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}
              {editingProject ? 'Save Changes' : 'Create Project'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ============================================================================
// MANAGE PROJECT MEMBERS & RESOURCE ACL MODAL
// ============================================================================

interface ManageMembersModalProps {
  open: boolean;
  onClose: () => void;
  project: VulnProjectItem;
  directoryUsers: DirectoryUserItem[];
  onUpdated: () => Promise<void>;
}

export function ManageMembersModal({
  open,
  onClose,
  project,
  directoryUsers,
  onUpdated,
}: ManageMembersModalProps) {
  const [selectedUserId, setSelectedUserId] = useState(
    directoryUsers[0]?.id ?? '',
  );
  const [selectedRole, setSelectedRole] = useState<VulnProjectRole>('PENTESTER');
  const [busy, setBusy] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleUpsertMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUserId) return;
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/vulns/projects/${project.id}/members`, {
        method: 'POST',
        body: JSON.stringify({
          userId: selectedUserId,
          projectRole: selectedRole,
        }),
      });
      await onUpdated();
    } catch (err: any) {
      setError(err.message || 'Failed to update project member');
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveMember = async (memberUserId: string) => {
    setRemovingId(memberUserId);
    setError(null);
    try {
      await apiFetch(`/vulns/projects/${project.id}/members/${memberUserId}`, {
        method: 'DELETE',
      });
      await onUpdated();
    } catch (err: any) {
      setError(err.message || 'Failed to revoke member access');
    } finally {
      setRemovingId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs">
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border bg-background p-6 shadow-xl">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Users className="h-5 w-5 text-primary" />
            <div>
              <h2 className="text-lg font-semibold">
                Project Members & Resource ACLs
              </h2>
              <p className="text-xs text-muted-foreground">
                {project.code} — {project.name}. Non-members receive `403 Forbidden` (IDOR protected).
              </p>
            </div>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose}>
            <X className="h-4 w-4" />
          </Button>
        </div>

        <Separator className="my-4" />

        {error && (
          <Alert variant="destructive" className="mb-4">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        <form
          onSubmit={handleUpsertMember}
          className="space-y-3 rounded-lg border bg-muted/30 p-4"
        >
          <div className="grid gap-3 sm:grid-cols-12">
            <div className="space-y-1 sm:col-span-6">
              <Label htmlFor="member-user">User Account</Label>
              <select
                id="member-user"
                value={selectedUserId}
                onChange={(e) => setSelectedUserId(e.target.value)}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm"
                required
              >
                <option value="">Select user...</option>
                {directoryUsers.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.fullName} ({u.email})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1 sm:col-span-4">
              <Label htmlFor="member-role">Project Role</Label>
              <select
                id="member-role"
                value={selectedRole}
                onChange={(e) => setSelectedRole(e.target.value as VulnProjectRole)}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm"
              >
                <option value="LEAD">LEAD (ADMIN ACL)</option>
                <option value="PENTESTER">PENTESTER (WRITE ACL)</option>
                <option value="DEVELOPER">DEVELOPER (READ ACL)</option>
                <option value="VIEWER">VIEWER (READ ACL)</option>
              </select>
            </div>

            <div className="flex items-end sm:col-span-2">
              <Button type="submit" className="w-full" disabled={busy || !selectedUserId}>
                {busy ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <UserPlus className="h-4 w-4" />
                )}
                Grant
              </Button>
            </div>
          </div>
          <p className="text-[11px] text-muted-foreground">
            <Shield className="mr-1 inline h-3 w-3 text-primary" />
            {ROLE_ACL_HINT[selectedRole]}
          </p>
        </form>

        <div className="mt-4 divide-y rounded-lg border">
          {project.members.map((m) => {
            const isPrimaryLead = m.userId === project.leadId;
            const mappedAcl =
              m.projectRole === 'LEAD'
                ? 'ADMIN'
                : m.projectRole === 'PENTESTER'
                  ? 'WRITE'
                  : 'READ';

            return (
              <div
                key={m.id}
                className="flex flex-col justify-between gap-2 px-4 py-3 sm:flex-row sm:items-center"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium">{m.user.fullName}</span>
                    {isPrimaryLead && (
                      <Badge variant="default" className="text-[10px]">
                        Primary Lead
                      </Badge>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {m.user.email}
                    {m.user.jobTitle ? ` • ${m.user.jobTitle}` : ''}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <Badge variant="secondary">{m.projectRole}</Badge>
                  <Badge variant="outline" className="font-mono text-[11px]">
                    ACL: {mappedAcl}
                  </Badge>
                  {!isPrimaryLead && (
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => handleRemoveMember(m.userId)}
                      disabled={removingId === m.userId}
                      title="Revoke member & ACL"
                    >
                      {removingId === m.userId ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Trash2 className="h-4 w-4 text-destructive" />
                      )}
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-4 flex justify-end">
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// PUSH EXECUTIVE REPORT TO DMS MODAL
// ============================================================================

interface ExportReportModalProps {
  open: boolean;
  onClose: () => void;
  project: VulnProjectItem;
  onExported: (result: ExportReportResponse) => void;
}

export function ExportReportModal({
  open,
  onClose,
  project,
  onExported,
}: ExportReportModalProps) {
  const existingLatest = project.exportedReports?.[0];
  const [title, setTitle] = useState(
    existingLatest?.title || `${project.name} — Executive Penetration Test Report`,
  );
  const [changeNote, setChangeNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleExport = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await apiFetch<ExportReportResponse>(
        `/vulns/projects/${project.id}/export-report`,
        {
          method: 'POST',
          body: JSON.stringify({
            title: title.trim() || undefined,
            changeNote: changeNote.trim() || undefined,
          }),
        },
      );
      onExported(res);
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to push report to DMS');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs">
      <div className="w-full max-w-lg rounded-xl border bg-background p-6 shadow-xl">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FileUp className="h-5 w-5 text-primary" />
            <div>
              <h2 className="text-lg font-semibold">Push Executive Report to DMS</h2>
              <p className="text-xs text-muted-foreground">
                Generates a full Executive & Technical Markdown Pentest Report and publishes it to `/security-assessments`.
              </p>
            </div>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose}>
            <X className="h-4 w-4" />
          </Button>
        </div>

        <Separator className="my-4" />

        {existingLatest && (
          <Alert className="mb-4">
            <AlertDescription className="text-xs">
              Existing DMS report detected (<strong>{existingLatest.code}</strong> at{' '}
              <Badge variant="outline" className="mx-1 font-mono text-[11px]">
                {existingLatest.currentVersionLabel}
              </Badge>
              ). Exporting again will automatically publish the next version (e.g. `v2.0`, `v3.0`) and sync member ACLs!
            </AlertDescription>
          </Alert>
        )}

        {error && (
          <Alert variant="destructive" className="mb-4">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        <form onSubmit={handleExport} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="rpt-title">DMS Report Document Title</Label>
            <Input
              id="rpt-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="rpt-note">Version Release / Change Note</Label>
            <Input
              id="rpt-note"
              value={changeNote}
              onChange={(e) => setChangeNote(e.target.value)}
              placeholder="e.g. Initial Q4 executive report / Post-retest verification update"
            />
          </div>

          <div className="rounded-lg border bg-muted/30 p-3 text-xs text-muted-foreground">
            Includes: Executive risk posture, scope assets, CVSS severity distribution, live SLA status, and {project.stats.total} technical finding(s) with remediation steps & PoC inventory. Grants `DOCUMENT` ACLs to all {project.members.length} project member(s).
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <FileUp className="h-4 w-4" />
              )}
              Generate & Push to DMS
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
