'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  CheckCircle2,
  FileDiff,
  KeyRound,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  Save,
  Shield,
  ShieldCheck,
  Trash2,
  Users,
} from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/context/auth-context';
import { ApiError, apiFetch } from '@/lib/api-client';
import { cn } from '@/lib/utils';

interface PermissionItem {
  id: string;
  code: string;
  module: string;
  action: string;
  description?: string | null;
}

interface RoleItem {
  id: string;
  name: string;
  displayName: string;
  description?: string | null;
  defaultDepartmentCode?: string | null;
  isSystem: boolean;
  isPrivileged: boolean;
  assignedUsersCount?: number;
  rolePermissions: Array<{
    permission: PermissionItem;
  }>;
}

interface MatrixDepartment {
  id: string;
  code: string;
  name: string;
  slug: string;
  workspacePath: string;
  giteaOrgName: string;
}

interface MatrixUser {
  id: string;
  email: string;
  fullName: string;
  jobTitle?: string | null;
  department?: string | null;
  primaryDepartment?: { id: string; code: string; name: string } | null;
  departmentCodes: string[];
  totpEnabled: boolean;
  roles: string[];
}

interface ResourceAclRow {
  id: string;
  resourceType: string;
  resourceId: string;
  resourceLabel: string;
  userId: string;
  accessLevel: 'READ' | 'WRITE' | 'ADMIN';
  expiresAt?: string | null;
  createdAt: string;
  user: {
    id: string;
    email: string;
    fullName: string;
  };
  grantedBy?: {
    id: string;
    email: string;
    fullName: string;
  } | null;
}

interface KnownResourceOption {
  id: string;
  label: string;
}

interface ExecIamMatrixPayload {
  roles: RoleItem[];
  permissions: PermissionItem[];
  departments: MatrixDepartment[];
  users: MatrixUser[];
  resourceAcls: ResourceAclRow[];
  knownResources: {
    PROJECT: KnownResourceOption[];
    DOCUMENT: KnownResourceOption[];
    FOLDER: KnownResourceOption[];
  };
}

export default function ExecIamAndAclMatrixPage() {
  const { hasPermission, refreshProfile } = useAuth();
  const canManageRoles = hasPermission('roles:manage');
  const canManageAcl = hasPermission('acl:manage');

  const [data, setData] = useState<ExecIamMatrixPayload | null>(null);
  const [selectedRoleId, setSelectedRoleId] = useState<string>('');
  const [draftPermsByRole, setDraftPermsByRole] = useState<Record<string, Set<string>>>({});
  const [activeTab, setActiveTab] = useState<'matrix' | 'acls' | 'users'>('matrix');

  const [loading, setLoading] = useState(true);
  const [forbiddenMsg, setForbiddenMsg] = useState<string | null>(null);
  const [savingRoleId, setSavingRoleId] = useState<string | null>(null);
  const [savingUserId, setSavingUserId] = useState<string | null>(null);
  const [busyAcl, setBusyAcl] = useState(false);

  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
    showAuditLink?: boolean;
  } | null>(null);

  // Create custom role state
  const [showCreateRole, setShowCreateRole] = useState(false);
  const [newRoleName, setNewRoleName] = useState('');
  const [newRoleDisplay, setNewRoleDisplay] = useState('');
  const [newRoleDesc, setNewRoleDesc] = useState('');

  // Resource ACL Editor state
  const [aclResourceType, setAclResourceType] = useState<'PROJECT' | 'DOCUMENT' | 'FOLDER'>(
    'PROJECT',
  );
  const [aclResourceId, setAclResourceId] = useState('');
  const [aclUserId, setAclUserId] = useState('');
  const [aclLevel, setAclLevel] = useState<'READ' | 'WRITE' | 'ADMIN'>('READ');
  const [aclFilterType, setAclFilterType] = useState<'ALL' | 'PROJECT' | 'DOCUMENT' | 'FOLDER'>(
    'ALL',
  );

  const loadMatrix = useCallback(async () => {
    setLoading(true);
    setForbiddenMsg(null);
    try {
      const res = await apiFetch<ExecIamMatrixPayload>('/exec/iam-matrix');
      setData(res);

      const map: Record<string, Set<string>> = {};
      for (const r of res.roles) {
        map[r.id] = new Set(r.rolePermissions.map((rp) => rp.permission.code));
      }
      setDraftPermsByRole(map);
      setSelectedRoleId((prev) =>
        prev && res.roles.some((r) => r.id === prev) ? prev : res.roles[0]?.id ?? '',
      );
      setAclUserId((prev) => prev || res.users[0]?.id || '');
      setAclResourceId((prev) => prev || res.knownResources.PROJECT[0]?.id || '');
    } catch (err: any) {
      if (err instanceof ApiError && err.status === 403) {
        setForbiddenMsg(
          err.message ||
            'Access restricted to EXEC-GRC department members, EXEC_AUDITOR, and Enterprise Administrators.',
        );
      } else {
        setFeedback({
          type: 'error',
          message: err?.message || 'Failed to load IAM & ACL governance matrix',
        });
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadMatrix();
  }, [loadMatrix]);

  const roles = data?.roles ?? [];
  const permissions = data?.permissions ?? [];

  const permissionsByModule = useMemo(() => {
    const grouped = new Map<string, PermissionItem[]>();
    for (const p of permissions) {
      const list = grouped.get(p.module) ?? [];
      list.push(p);
      grouped.set(p.module, list);
    }
    return Array.from(grouped.entries());
  }, [permissions]);

  const selectedRole = useMemo(
    () => roles.find((r) => r.id === selectedRoleId) ?? null,
    [roles, selectedRoleId],
  );

  const isRoleDirty = useCallback(
    (role: RoleItem) => {
      const draft = draftPermsByRole[role.id];
      if (!draft) return false;
      const orig = new Set(role.rolePermissions.map((rp) => rp.permission.code));
      if (draft.size !== orig.size) return true;
      return Array.from(draft).some((c) => !orig.has(c));
    },
    [draftPermsByRole],
  );

  const togglePermission = (roleId: string, code: string) => {
    if (!canManageRoles) return;
    setDraftPermsByRole((prev) => {
      const nextSet = new Set(prev[roleId] ?? []);
      if (nextSet.has(code)) {
        nextSet.delete(code);
      } else {
        nextSet.add(code);
      }
      return { ...prev, [roleId]: nextSet };
    });
  };

  const handleSaveRolePermissions = async (role: RoleItem) => {
    if (!canManageRoles) return;
    const codes = Array.from(draftPermsByRole[role.id] ?? []).sort();
    setSavingRoleId(role.id);
    setFeedback(null);
    try {
      await apiFetch(`/rbac/roles/${role.id}/permissions`, {
        method: 'PUT',
        body: JSON.stringify({ permissionCodes: codes }),
      });
      await loadMatrix();
      await refreshProfile();
      setFeedback({
        type: 'success',
        message: `Updated permissions for role ${role.name} (${codes.length} granted). Live RBAC & audit diff persisted.`,
        showAuditLink: true,
      });
    } catch (err: any) {
      setFeedback({
        type: 'error',
        message: err?.message || 'Failed to update role permissions',
      });
    } finally {
      setSavingRoleId(null);
    }
  };

  const handleCreateRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRoleName.trim() || !newRoleDisplay.trim()) return;
    setSavingRoleId('create');
    setFeedback(null);
    try {
      const created = await apiFetch<RoleItem>('/rbac/roles', {
        method: 'POST',
        body: JSON.stringify({
          name: newRoleName.trim().toUpperCase(),
          displayName: newRoleDisplay.trim(),
          description: newRoleDesc.trim() || undefined,
          permissionCodes: ['dms:read'],
        }),
      });
      setNewRoleName('');
      setNewRoleDisplay('');
      setNewRoleDesc('');
      setShowCreateRole(false);
      await loadMatrix();
      setSelectedRoleId(created.id);
      setFeedback({
        type: 'success',
        message: `Created custom RBAC role ${created.name}.`,
        showAuditLink: true,
      });
    } catch (err: any) {
      setFeedback({ type: 'error', message: err?.message || 'Failed to create role' });
    } finally {
      setSavingRoleId(null);
    }
  };

  const handleAssignUserRole = async (userId: string, roleName: string) => {
    if (!canManageRoles) return;
    setSavingUserId(userId);
    setFeedback(null);
    try {
      await apiFetch(`/rbac/users/${userId}/roles`, {
        method: 'PUT',
        body: JSON.stringify({ roleNames: [roleName] }),
      });
      await loadMatrix();
      await refreshProfile();
      setFeedback({
        type: 'success',
        message: `Assigned role ${roleName} and updated live permissions.`,
        showAuditLink: true,
      });
    } catch (err: any) {
      setFeedback({ type: 'error', message: err?.message || 'Failed to assign user role' });
    } finally {
      setSavingUserId(null);
    }
  };

  const handleGrantAcl = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aclResourceId.trim() || !aclUserId) return;
    setBusyAcl(true);
    setFeedback(null);
    try {
      await apiFetch('/rbac/acls', {
        method: 'POST',
        body: JSON.stringify({
          resourceType: aclResourceType,
          resourceId: aclResourceId.trim(),
          userId: aclUserId,
          accessLevel: aclLevel,
        }),
      });
      await loadMatrix();
      setFeedback({
        type: 'success',
        message: `Granted ${aclLevel} access on ${aclResourceType} policy.`,
        showAuditLink: true,
      });
    } catch (err: any) {
      setFeedback({ type: 'error', message: err?.message || 'Failed to grant resource ACL' });
    } finally {
      setBusyAcl(false);
    }
  };

  const handleRevokeAcl = async (row: ResourceAclRow) => {
    if (!canManageAcl) return;
    setBusyAcl(true);
    setFeedback(null);
    try {
      await apiFetch('/rbac/acls', {
        method: 'DELETE',
        body: JSON.stringify({
          resourceType: row.resourceType,
          resourceId: row.resourceId,
          userId: row.userId,
        }),
      });
      await loadMatrix();
      setFeedback({
        type: 'success',
        message: `Revoked ${row.user.email} access from ${row.resourceLabel}.`,
        showAuditLink: true,
      });
    } catch (err: any) {
      setFeedback({ type: 'error', message: err?.message || 'Failed to revoke resource ACL' });
    } finally {
      setBusyAcl(false);
    }
  };

  if (forbiddenMsg) {
    return (
      <div className="mx-auto max-w-3xl space-y-4 py-8">
        <Alert variant="destructive">
          <Lock className="h-4 w-4" />
          <AlertTitle>HTTP 403 Forbidden — Cross-Department Boundary Enforced</AlertTitle>
          <AlertDescription>{forbiddenMsg}</AlertDescription>
        </Alert>
      </div>
    );
  }

  const knownOptionsForType = data?.knownResources?.[aclResourceType] ?? [];
  const filteredAcls = (data?.resourceAcls ?? []).filter(
    (a) => aclFilterType === 'ALL' || a.resourceType === aclFilterType,
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge className="bg-blue-600 font-mono text-xs text-white">EXEC-GRC</Badge>
            <h1 className="text-2xl font-bold tracking-tight">
              Dynamic Role–Permission–Department & ACL Matrix
            </h1>
            <Badge variant="outline" className="gap-1">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
              Live Zero-Restart Enforcement
            </Badge>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Govern RBAC roles (`roles`, `role_permissions`), 6-Department scopes (`user_roles`), and object-level `resource_acls` (`PROJECT`, `DOCUMENT`, `FOLDER`).
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => void loadMatrix()}
            disabled={loading}
          >
            <RefreshCw className={cn('h-4 w-4', loading && 'animate-spin')} />
            Refresh
          </Button>
          {canManageRoles && (
            <Button size="sm" onClick={() => setShowCreateRole((v) => !v)}>
              <Plus className="h-4 w-4" />
              New Role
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
          <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
            <span>{feedback.message}</span>
            {feedback.showAuditLink && (
              <Link
                href="/ws/exec/audit-logs"
                className="inline-flex items-center gap-1 font-semibold underline underline-offset-4"
              >
                <FileDiff className="h-3.5 w-3.5" />
                Inspect Audit JSON Diff →
              </Link>
            )}
          </AlertDescription>
        </Alert>
      )}

      {/* Custom Role Form */}
      {showCreateRole && canManageRoles && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Create Custom RBAC Role</CardTitle>
            <CardDescription>
              Create a new role code and assign granular permissions across modules.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreateRole} className="grid gap-3 sm:grid-cols-4">
              <div className="space-y-1">
                <Label htmlFor="exec-role-code">Role Code *</Label>
                <Input
                  id="exec-role-code"
                  value={newRoleName}
                  onChange={(e) => setNewRoleName(e.target.value)}
                  placeholder="SOC_ANALYST"
                  required
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="exec-role-display">Display Name *</Label>
                <Input
                  id="exec-role-display"
                  value={newRoleDisplay}
                  onChange={(e) => setNewRoleDisplay(e.target.value)}
                  placeholder="SOC Analyst"
                  required
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="exec-role-desc">Description</Label>
                <Input
                  id="exec-role-desc"
                  value={newRoleDesc}
                  onChange={(e) => setNewRoleDesc(e.target.value)}
                  placeholder="Optional scope summary"
                />
              </div>
              <div className="flex items-end">
                <Button type="submit" disabled={savingRoleId === 'create'} className="w-full">
                  Create Role
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Navigation Tabs */}
      <div className="inline-flex flex-wrap gap-1 rounded-lg bg-muted p-1">
        <button
          type="button"
          onClick={() => setActiveTab('matrix')}
          className={cn(
            'inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-medium transition',
            activeTab === 'matrix'
              ? 'bg-background text-foreground shadow-sm'
              : 'text-muted-foreground hover:text-foreground',
          )}
        >
          <Shield className="h-3.5 w-3.5" />
          Role–Permission Matrix ({roles.length} Roles × {permissions.length} Scopes)
        </button>

        <button
          type="button"
          data-testid="tab-resource-acls"
          onClick={() => setActiveTab('acls')}
          className={cn(
            'inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-medium transition',
            activeTab === 'acls'
              ? 'bg-background text-foreground shadow-sm'
              : 'text-muted-foreground hover:text-foreground',
          )}
        >
          <KeyRound className="h-3.5 w-3.5" />
          Resource ACL Policy Editor ({data?.resourceAcls.length ?? 0})
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('users')}
          className={cn(
            'inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-medium transition',
            activeTab === 'users'
              ? 'bg-background text-foreground shadow-sm'
              : 'text-muted-foreground hover:text-foreground',
          )}
        >
          <Users className="h-3.5 w-3.5" />
          Department & User Role Assignments ({data?.users.length ?? 0})
        </button>
      </div>

      {loading && !data ? (
        <div className="flex items-center justify-center gap-2 py-12 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading IAM matrix & resource ACL policies...
        </div>
      ) : activeTab === 'matrix' ? (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Left Role Selector */}
          <Card className="lg:col-span-4">
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Corporate RBAC Roles</CardTitle>
              <CardDescription>
                Select a role to inspect or toggle its granular module permissions.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-1.5">
              {roles.map((r) => {
                const selected = r.id === selectedRoleId;
                const dirty = isRoleDirty(r);
                const count = draftPermsByRole[r.id]?.size ?? r.rolePermissions.length;

                return (
                  <button
                    key={r.id}
                    type="button"
                    data-testid={`role-selector-${r.name}`}
                    onClick={() => setSelectedRoleId(r.id)}
                    className={cn(
                      'flex w-full items-center justify-between rounded-lg border px-3 py-2.5 text-left transition',
                      selected
                        ? 'border-blue-600 bg-blue-600/10 ring-1 ring-blue-500/30'
                        : 'hover:bg-muted/50',
                    )}
                  >
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-xs font-bold">{r.name}</span>
                        {r.isPrivileged && (
                          <Badge variant="warning" className="px-1.5 py-0 text-[9px]">
                            2FA
                          </Badge>
                        )}
                        {dirty && (
                          <Badge variant="default" className="px-1.5 py-0 text-[9px]">
                            Unsaved
                          </Badge>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground">{r.displayName}</p>
                    </div>

                    <Badge variant="secondary" className="font-mono text-[10px]">
                      {count}
                    </Badge>
                  </button>
                );
              })}
            </CardContent>
          </Card>

          {/* Right Interactive Permission Checkboxes */}
          <Card className="lg:col-span-8">
            {selectedRole ? (
              <>
                <CardHeader className="flex flex-col justify-between gap-3 border-b pb-4 sm:flex-row sm:items-center">
                  <div>
                    <div className="flex items-center gap-2">
                      <CardTitle className="font-mono text-lg">{selectedRole.name}</CardTitle>
                      <Badge variant="outline">
                        {draftPermsByRole[selectedRole.id]?.size ?? 0} / {permissions.length} scopes
                      </Badge>
                    </div>
                    <CardDescription className="mt-1">
                      {selectedRole.description || selectedRole.displayName}
                    </CardDescription>
                  </div>

                  {canManageRoles && (
                    <Button
                      size="sm"
                      data-testid="save-role-permissions-btn"
                      disabled={savingRoleId === selectedRole.id}
                      onClick={() => handleSaveRolePermissions(selectedRole)}
                    >
                      {savingRoleId === selectedRole.id ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Save className="h-4 w-4" />
                      )}
                      Save Role Permissions
                    </Button>
                  )}
                </CardHeader>

                <CardContent className="space-y-5 pt-5">
                  {permissionsByModule.map(([mod, modPerms]) => (
                    <div key={mod} className="space-y-2">
                      <h4 className="font-mono text-xs font-bold uppercase tracking-wider text-muted-foreground">
                        Module: {mod}
                      </h4>
                      <div className="grid gap-2 sm:grid-cols-2">
                        {modPerms.map((perm) => {
                          const checked = Boolean(
                            draftPermsByRole[selectedRole.id]?.has(perm.code),
                          );
                          return (
                            <label
                              key={perm.id}
                              data-testid={`perm-toggle-${perm.code}`}
                              className={cn(
                                'flex cursor-pointer items-start gap-2.5 rounded-lg border p-2.5 text-xs transition',
                                checked
                                  ? 'border-blue-500/40 bg-blue-500/[0.06]'
                                  : 'border-border bg-background hover:bg-muted/30',
                              )}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                disabled={!canManageRoles}
                                onChange={() => togglePermission(selectedRole.id, perm.code)}
                                className="mt-0.5 rounded"
                              />
                              <div className="min-w-0">
                                <div className="font-mono font-semibold">{perm.code}</div>
                                {perm.description && (
                                  <p className="text-[11px] text-muted-foreground">
                                    {perm.description}
                                  </p>
                                )}
                              </div>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </CardContent>
              </>
            ) : null}
          </Card>
        </div>
      ) : activeTab === 'acls' ? (
        <div className="space-y-6">
          {/* Grant ACL Form */}
          {canManageAcl && (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">
                  Grant or Update Object-Level Resource ACL (`/api/rbac/acls`)
                </CardTitle>
                <CardDescription>
                  Enforced by `@CheckResourceAcl` guard to prevent cross-project / cross-document IDOR.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleGrantAcl} className="grid gap-3 md:grid-cols-5">
                  <div className="space-y-1">
                    <Label htmlFor="acl-type">Resource Type</Label>
                    <select
                      id="acl-type"
                      value={aclResourceType}
                      onChange={(e) => {
                        const nextType = e.target.value as 'PROJECT' | 'DOCUMENT' | 'FOLDER';
                        setAclResourceType(nextType);
                        const first = data?.knownResources?.[nextType]?.[0]?.id ?? '';
                        setAclResourceId(first);
                      }}
                      className="flex h-9 w-full rounded-md border border-input bg-background px-3 font-mono text-xs"
                    >
                      <option value="PROJECT">PROJECT (Pentest)</option>
                      <option value="DOCUMENT">DOCUMENT (DMS)</option>
                      <option value="FOLDER">FOLDER (DMS)</option>
                    </select>
                  </div>

                  <div className="space-y-1 md:col-span-2">
                    <Label htmlFor="acl-resource-id">Target Resource</Label>
                    {knownOptionsForType.length > 0 ? (
                      <select
                        id="acl-resource-id"
                        value={aclResourceId}
                        onChange={(e) => setAclResourceId(e.target.value)}
                        className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-xs"
                      >
                        {knownOptionsForType.map((opt) => (
                          <option key={opt.id} value={opt.id}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <Input
                        id="acl-resource-id"
                        value={aclResourceId}
                        onChange={(e) => setAclResourceId(e.target.value)}
                        placeholder="Resource UUID"
                        required
                      />
                    )}
                  </div>

                  <div className="space-y-1">
                    <Label htmlFor="acl-user-id">Target User</Label>
                    <select
                      id="acl-user-id"
                      value={aclUserId}
                      onChange={(e) => setAclUserId(e.target.value)}
                      className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-xs"
                    >
                      {(data?.users ?? []).map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.fullName} ({u.email})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex items-end gap-2">
                    <div className="flex-1 space-y-1">
                      <Label htmlFor="acl-level">Level</Label>
                      <select
                        id="acl-level"
                        value={aclLevel}
                        onChange={(e) =>
                          setAclLevel(e.target.value as 'READ' | 'WRITE' | 'ADMIN')
                        }
                        className="flex h-9 w-full rounded-md border border-input bg-background px-2 font-mono text-xs"
                      >
                        <option value="READ">READ</option>
                        <option value="WRITE">WRITE</option>
                        <option value="ADMIN">ADMIN</option>
                      </select>
                    </div>
                    <Button type="submit" size="sm" className="h-9" disabled={busyAcl}>
                      Grant
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          )}

          {/* Active ACL Policies Table */}
          <Card>
            <CardHeader className="flex flex-col justify-between gap-3 pb-3 sm:flex-row sm:items-center">
              <div>
                <CardTitle className="text-base">
                  Active Per-Resource ACL Bindings ({filteredAcls.length})
                </CardTitle>
                <CardDescription>
                  Live `resource_acls` entries isolating pentest projects and controlled DMS documents.
                </CardDescription>
              </div>

              <div className="flex gap-1.5">
                {(['ALL', 'PROJECT', 'DOCUMENT', 'FOLDER'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setAclFilterType(t)}
                    className={cn(
                      'rounded-md border px-2.5 py-1 font-mono text-[11px] font-medium',
                      aclFilterType === t
                        ? 'border-blue-600 bg-blue-600 text-white'
                        : 'border-border bg-background text-muted-foreground',
                    )}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </CardHeader>

            <CardContent>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b text-[11px] uppercase tracking-wider text-muted-foreground">
                    <tr>
                      <th className="py-2.5 pr-4">Resource Type</th>
                      <th className="py-2.5 pr-4">Protected Resource</th>
                      <th className="py-2.5 pr-4">Principal User</th>
                      <th className="py-2.5 pr-4">Access Level</th>
                      <th className="py-2.5 pr-4">Granted By</th>
                      <th className="py-2.5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {filteredAcls.map((row) => (
                      <tr key={row.id} className="hover:bg-muted/30">
                        <td className="whitespace-nowrap py-3 pr-4">
                          <Badge variant="outline" className="font-mono text-[10px]">
                            {row.resourceType}
                          </Badge>
                        </td>
                        <td className="py-3 pr-4">
                          <div className="font-medium">{row.resourceLabel}</div>
                          <div className="font-mono text-[10px] text-muted-foreground">
                            {row.resourceId}
                          </div>
                        </td>
                        <td className="py-3 pr-4">
                          <div className="font-semibold">{row.user.fullName}</div>
                          <div className="font-mono text-[11px] text-muted-foreground">
                            {row.user.email}
                          </div>
                        </td>
                        <td className="whitespace-nowrap py-3 pr-4">
                          <Badge
                            variant={
                              row.accessLevel === 'ADMIN'
                                ? 'default'
                                : row.accessLevel === 'WRITE'
                                  ? 'warning'
                                  : 'secondary'
                            }
                            className="font-mono text-[10px]"
                          >
                            {row.accessLevel}
                          </Badge>
                        </td>
                        <td className="whitespace-nowrap py-3 pr-4 text-muted-foreground">
                          {row.grantedBy?.fullName ?? 'System Seed'}
                        </td>
                        <td className="whitespace-nowrap py-3 text-right">
                          {canManageAcl && (
                            <Button
                              variant="ghost"
                              size="sm"
                              disabled={busyAcl}
                              onClick={() => handleRevokeAcl(row)}
                              className="text-destructive hover:text-destructive"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Revoke
                            </Button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </div>
      ) : (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">
              Corporate User–Department–Role Assignments
            </CardTitle>
            <CardDescription>
              Inspect each employee&apos;s primary Corporate Department and assign dynamic RBAC roles.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b text-[11px] uppercase tracking-wider text-muted-foreground">
                  <tr>
                    <th className="py-2.5 pr-4">Employee</th>
                    <th className="py-2.5 pr-4">Corporate Department</th>
                    <th className="py-2.5 pr-4">Assigned Roles</th>
                    <th className="py-2.5 text-right">Change Primary Role</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {(data?.users ?? []).map((u) => (
                    <tr key={u.id} className="hover:bg-muted/30">
                      <td className="py-3 pr-4">
                        <div className="font-semibold">{u.fullName}</div>
                        <div className="font-mono text-[11px] text-muted-foreground">
                          {u.email}
                        </div>
                      </td>
                      <td className="whitespace-nowrap py-3 pr-4">
                        {u.primaryDepartment ? (
                          <Badge variant="outline" className="font-mono text-[10px]">
                            {u.primaryDepartment.code}
                          </Badge>
                        ) : (
                          <span className="text-muted-foreground">{u.department || '—'}</span>
                        )}
                      </td>
                      <td className="py-3 pr-4">
                        <div className="flex flex-wrap gap-1">
                          {u.roles.map((r) => (
                            <Badge key={r} variant="secondary" className="font-mono text-[10px]">
                              {r}
                            </Badge>
                          ))}
                        </div>
                      </td>
                      <td className="whitespace-nowrap py-3 text-right">
                        <select
                          aria-label={`Assign role to ${u.email}`}
                          disabled={!canManageRoles || savingUserId === u.id}
                          value={u.roles[0] ?? ''}
                          onChange={(e) => {
                            if (e.target.value) {
                              void handleAssignUserRole(u.id, e.target.value);
                            }
                          }}
                          className="h-8 rounded-md border border-input bg-background px-2 font-mono text-xs"
                        >
                          {roles.map((r) => (
                            <option key={r.id} value={r.name}>
                              {r.name}
                            </option>
                          ))}
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
