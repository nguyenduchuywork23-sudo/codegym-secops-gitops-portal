'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  CheckCircle2,
  FileDiff,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  Shield,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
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
import { apiFetch } from '@/lib/api-client';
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
  isSystem: boolean;
  isPrivileged: boolean;
  rolePermissions: Array<{
    permission: PermissionItem;
  }>;
}

interface DirectoryUser {
  id: string;
  email: string;
  fullName: string;
  department?: string | null;
  jobTitle?: string | null;
  totpEnabled: boolean;
  roles: string[];
}

export default function IamRoleMatrixPage() {
  const { hasPermission, refreshProfile } = useAuth();
  const canReadRoles = hasPermission('roles:read');
  const canManageRoles = hasPermission('roles:manage');
  const canReadUsers = hasPermission('iam:read');

  const [roles, setRoles] = useState<RoleItem[]>([]);
  const [permissions, setPermissions] = useState<PermissionItem[]>([]);
  const [users, setUsers] = useState<DirectoryUser[]>([]);
  const [selectedRoleId, setSelectedRoleId] = useState<string>('');
  const [draftPermsByRole, setDraftPermsByRole] = useState<Record<string, Set<string>>>({});
  const [activeTab, setActiveTab] = useState<'matrix' | 'users'>('matrix');

  const [loading, setLoading] = useState(true);
  const [savingRoleId, setSavingRoleId] = useState<string | null>(null);
  const [savingUserId, setSavingUserId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
    showAuditLink?: boolean;
  } | null>(null);

  // Create custom role form
  const [showCreateRole, setShowCreateRole] = useState(false);
  const [newRoleName, setNewRoleName] = useState('');
  const [newRoleDisplay, setNewRoleDisplay] = useState('');
  const [newRoleDesc, setNewRoleDesc] = useState('');

  const loadIamData = useCallback(async () => {
    if (!canReadRoles) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [rolesRes, permsRes] = await Promise.all([
        apiFetch<RoleItem[]>('/rbac/roles'),
        apiFetch<PermissionItem[]>('/rbac/permissions'),
      ]);
      setRoles(rolesRes);
      setPermissions(permsRes);

      const map: Record<string, Set<string>> = {};
      for (const r of rolesRes) {
        map[r.id] = new Set(r.rolePermissions.map((rp) => rp.permission.code));
      }
      setDraftPermsByRole(map);
      setSelectedRoleId((prev) =>
        prev && rolesRes.some((r) => r.id === prev) ? prev : rolesRes[0]?.id ?? '',
      );

      if (canReadUsers) {
        const usersRes = await apiFetch<DirectoryUser[]>('/rbac/users').catch(() => []);
        setUsers(usersRes);
      }
    } catch (err: any) {
      setFeedback({
        type: 'error',
        message: err.message || 'Failed to load IAM roles & permissions',
      });
    } finally {
      setLoading(false);
    }
  }, [canReadRoles, canReadUsers]);

  useEffect(() => {
    void loadIamData();
  }, [loadIamData]);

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
      await loadIamData();
      // Immediately refresh signed-in user's permissions so Sidebar & UI guards update live
      await refreshProfile();
      setFeedback({
        type: 'success',
        message: `Updated permissions for role ${role.name} (${codes.length} granted). Live RBAC & Sidebar updated immediately.`,
        showAuditLink: true,
      });
    } catch (err: any) {
      setFeedback({
        type: 'error',
        message: err.message || 'Failed to update role permissions',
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
      await loadIamData();
      setSelectedRoleId(created.id);
      setFeedback({
        type: 'success',
        message: `Created custom role ${created.name}.`,
        showAuditLink: true,
      });
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Failed to create role' });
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
      await loadIamData();
      await refreshProfile();
      setFeedback({
        type: 'success',
        message: `Updated user role assignment to ${roleName}.`,
        showAuditLink: true,
      });
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Failed to assign role' });
    } finally {
      setSavingUserId(null);
    }
  };

  if (!canReadRoles) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-bold tracking-tight">IAM & Dynamic Role Matrix</h1>
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>
            Access denied: your account requires the <code>roles:read</code> permission.
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight">IAM & Dynamic Role Matrix</h1>
            <Badge variant="outline" className="gap-1">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
              Zero-Restart Live RBAC
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            Toggle permissions per role — changes take effect immediately across API guards, sidebar navigation, and immutable audit diffs.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => void loadIamData()} disabled={loading}>
            <RefreshCw className={cn('h-4 w-4', loading && 'animate-spin')} />
            Refresh
          </Button>
          {canManageRoles && (
            <Button size="sm" onClick={() => setShowCreateRole((v) => !v)}>
              <Plus className="h-4 w-4" />
              New Custom Role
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
            {feedback.showAuditLink && hasPermission('audit:read') && (
              <Link
                href="/audit-logs"
                className="inline-flex items-center gap-1 font-semibold underline underline-offset-4"
              >
                <FileDiff className="h-3.5 w-3.5" />
                Inspect Audit JSON Diff →
              </Link>
            )}
          </AlertDescription>
        </Alert>
      )}

      {showCreateRole && canManageRoles && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Create Custom RBAC Role</CardTitle>
            <CardDescription>
              Define a new role code and configure its granular permissions in the matrix below.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreateRole} className="grid gap-3 sm:grid-cols-4">
              <div className="space-y-1">
                <Label htmlFor="new-role-code">Role Code *</Label>
                <Input
                  id="new-role-code"
                  value={newRoleName}
                  onChange={(e) => setNewRoleName(e.target.value)}
                  placeholder="COMPLIANCE_AUDITOR"
                  required
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="new-role-display">Display Name *</Label>
                <Input
                  id="new-role-display"
                  value={newRoleDisplay}
                  onChange={(e) => setNewRoleDisplay(e.target.value)}
                  placeholder="Compliance Auditor"
                  required
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="new-role-desc">Description</Label>
                <Input
                  id="new-role-desc"
                  value={newRoleDesc}
                  onChange={(e) => setNewRoleDesc(e.target.value)}
                  placeholder="Read-only compliance review"
                />
              </div>
              <div className="flex items-end gap-2">
                <Button type="submit" disabled={savingRoleId === 'create'}>
                  Create Role
                </Button>
                <Button type="button" variant="ghost" onClick={() => setShowCreateRole(false)}>
                  Cancel
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Mode Tabs */}
      <div className="flex gap-2 border-b pb-2">
        <Button
          variant={activeTab === 'matrix' ? 'default' : 'ghost'}
          size="sm"
          onClick={() => setActiveTab('matrix')}
        >
          <Shield className="h-4 w-4" />
          Role-Permission Matrix ({roles.length} Roles × {permissions.length} Scopes)
        </Button>
        {canReadUsers && (
          <Button
            variant={activeTab === 'users' ? 'default' : 'ghost'}
            size="sm"
            onClick={() => setActiveTab('users')}
          >
            <Users className="h-4 w-4" />
            Directory User Roles ({users.length})
          </Button>
        )}
      </div>

      {loading ? (
        <div className="flex items-center gap-2 py-12 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading RBAC role-permission matrix...
        </div>
      ) : activeTab === 'matrix' ? (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Role Selector Column */}
          <div className="space-y-2.5 lg:col-span-4">
            {roles.map((role) => {
              const selected = role.id === selectedRoleId;
              const dirty = isRoleDirty(role);
              const count = draftPermsByRole[role.id]?.size ?? 0;
              return (
                <button
                  key={role.id}
                  type="button"
                  data-testid={`role-selector-${role.name}`}
                  onClick={() => setSelectedRoleId(role.id)}
                  className={cn(
                    'w-full rounded-xl border p-4 text-left transition-all',
                    selected
                      ? 'border-primary bg-primary/5 ring-2 ring-primary/20'
                      : 'bg-card hover:border-primary/40',
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-sm font-bold">{role.name}</span>
                    <div className="flex items-center gap-1.5">
                      {dirty && <Badge variant="warning">Unsaved</Badge>}
                      {role.isPrivileged && <Badge variant="outline">Privileged</Badge>}
                      <Badge variant="secondary">{count} perms</Badge>
                    </div>
                  </div>
                  <p className="mt-1 text-xs font-medium">{role.displayName}</p>
                  {role.description && (
                    <p className="mt-0.5 line-clamp-2 text-[11px] text-muted-foreground">
                      {role.description}
                    </p>
                  )}
                </button>
              );
            })}
          </div>

          {/* Selected Role Permission Checkboxes */}
          <div className="lg:col-span-8">
            {selectedRole && (
              <Card>
                <CardHeader className="flex flex-col gap-3 border-b sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <div className="flex items-center gap-2">
                      <CardTitle className="text-lg">
                        {selectedRole.displayName} ({selectedRole.name})
                      </CardTitle>
                      {isRoleDirty(selectedRole) && (
                        <Badge variant="warning">Modified</Badge>
                      )}
                    </div>
                    <CardDescription>
                      {canManageRoles
                        ? 'Check or uncheck permission scopes below and click Save Role Permissions.'
                        : 'Read-only view (requires roles:manage to edit).'}
                    </CardDescription>
                  </div>

                  {canManageRoles && (
                    <Button
                      data-testid="save-role-permissions-btn"
                      onClick={() => void handleSaveRolePermissions(selectedRole)}
                      disabled={savingRoleId === selectedRole.id || !isRoleDirty(selectedRole)}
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
                          const lockedAdminCore =
                            selectedRole.name === 'ADMIN' &&
                            (perm.code === 'roles:read' || perm.code === 'roles:manage');
                          return (
                            <label
                              key={perm.id}
                              data-testid={`perm-toggle-${perm.code}`}
                              className={cn(
                                'flex cursor-pointer items-start gap-2.5 rounded-lg border p-3 text-xs transition-colors',
                                checked
                                  ? 'border-primary/40 bg-primary/5'
                                  : 'border-border bg-background hover:bg-muted/40',
                                (!canManageRoles || lockedAdminCore) && 'cursor-not-allowed opacity-70',
                              )}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                disabled={!canManageRoles || lockedAdminCore}
                                onChange={() => togglePermission(selectedRole.id, perm.code)}
                                className="mt-0.5 h-4 w-4 rounded border-input accent-blue-600"
                              />
                              <div className="min-w-0 flex-1">
                                <div className="font-mono font-semibold text-foreground">
                                  {perm.code}
                                </div>
                                {perm.description && (
                                  <div className="mt-0.5 text-[11px] text-muted-foreground">
                                    {perm.description}
                                  </div>
                                )}
                              </div>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Directory Users & Assigned RBAC Roles</CardTitle>
            <CardDescription>
              Reassigning a user&apos;s role immediately updates their live API & sidebar access.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="divide-y">
              {users.map((u) => (
                <div
                  key={u.id}
                  className="flex flex-col justify-between gap-3 py-3.5 sm:flex-row sm:items-center"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold">{u.fullName}</span>
                      {u.totpEnabled && <Badge variant="success">2FA</Badge>}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {u.email} {u.department ? `• ${u.department}` : ''}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <select
                      aria-label={`Assign role for ${u.email}`}
                      value={u.roles[0] ?? 'DEVELOPER'}
                      disabled={!canManageRoles || savingUserId === u.id}
                      onChange={(e) => void handleAssignUserRole(u.id, e.target.value)}
                      className="h-8 rounded-md border border-input bg-background px-2.5 font-mono text-xs"
                    >
                      {roles.map((r) => (
                        <option key={r.id} value={r.name}>
                          {r.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
