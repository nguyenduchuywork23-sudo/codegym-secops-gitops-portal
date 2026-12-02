'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowUpRight,
  Building2,
  FolderGit2,
  GitFork,
  Loader2,
  RefreshCw,
  Search,
  Server,
  ShieldCheck,
  Users,
} from 'lucide-react';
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
import { apiFetch } from '@/lib/api-client';
import { cn } from '@/lib/utils';

interface DirectoryDepartment {
  id: string;
  code: string;
  name: string;
  slug: string;
  workspacePath: string;
  giteaOrgName: string;
  description?: string | null;
  headUser?: {
    id: string;
    email: string;
    fullName: string;
    jobTitle?: string | null;
    giteaUsername?: string | null;
  } | null;
  members: Array<{
    id: string;
    memberRole: string;
    isPrimary: boolean;
    user: {
      id: string;
      email: string;
      fullName: string;
      jobTitle?: string | null;
      giteaUsername?: string | null;
      totpEnabled: boolean;
      roles: string[];
    };
  }>;
  gitRepositories: Array<{
    id: string;
    name: string;
    fullName: string;
    slug: string;
    repoKind: string;
    primaryLanguage?: string | null;
    defaultBranch: string;
    latestCommitSha?: string | null;
    latestBuildStatus: string;
  }>;
  managedSystems: Array<{
    id: string;
    code: string;
    name: string;
    environment: string;
    syncStatus: string;
    healthStatus: string;
    liveCommitSha: string;
    desiredCommitSha: string;
    endpointUrl?: string | null;
    owner?: { fullName: string; email: string } | null;
    governingRepo?: { fullName: string } | null;
  }>;
}

interface DirectoryEmployee {
  id: string;
  employeeCode?: string | null;
  email: string;
  fullName: string;
  jobTitle?: string | null;
  departmentLabel?: string | null;
  primaryDepartment?: {
    code: string;
    name: string;
    workspacePath: string;
  } | null;
  departmentCodes: string[];
  memberRole: string;
  giteaUsername?: string | null;
  isActive: boolean;
  totpEnabled: boolean;
  roles: string[];
}

interface DirectoryPayload {
  generatedAt: string;
  totals: {
    departmentsCount: number;
    employeesCount: number;
    repositoriesCount: number;
    managedSystemsCount: number;
    healthySystemsCount: number;
    syncedSystemsCount: number;
  };
  departments: DirectoryDepartment[];
  employees: DirectoryEmployee[];
  managedSystems: Array<
    DirectoryDepartment['managedSystems'][number] & {
      department: { code: string; name: string; workspacePath: string };
    }
  >;
  gitRepositories: Array<
    DirectoryDepartment['gitRepositories'][number] & {
      department: { code: string; name: string; workspacePath: string };
    }
  >;
}

const DEPT_LANDING_MAP: Record<string, string> = {
  'EXEC-GRC': '/ws/exec/cockpit',
  'ENG-PROD': '/ws/eng/repos',
  'CYBER-SEC': '/ws/sec/overview',
  'INFRA-SRE': '/ws/infra/systems',
  'QA-REL': '/ws/qa/releases',
  'PEOPLE-OPS': '/ws/people/requisitions',
};

export default function CorporateDirectoryPage() {
  const [data, setData] = useState<DirectoryPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [deptFilter, setDeptFilter] = useState<string>('ALL');
  const [roleFilter, setRoleFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [assetTab, setAssetTab] = useState<'systems' | 'repos'>('systems');

  const loadDirectory = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await apiFetch<DirectoryPayload>('/exec/directory');
      setData(res);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to load Corporate Directory');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDirectory();
  }, [loadDirectory]);

  const allRoleNames = useMemo(() => {
    const set = new Set<string>();
    for (const emp of data?.employees ?? []) {
      for (const r of emp.roles) set.add(r);
    }
    return Array.from(set).sort();
  }, [data]);

  const filteredEmployees = useMemo(() => {
    return (data?.employees ?? []).filter((emp) => {
      if (deptFilter !== 'ALL') {
        const inDept =
          emp.primaryDepartment?.code === deptFilter ||
          emp.departmentCodes.includes(deptFilter);
        if (!inDept) return false;
      }
      if (roleFilter !== 'ALL' && !emp.roles.includes(roleFilter)) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const hay = [
          emp.fullName,
          emp.email,
          emp.jobTitle,
          emp.giteaUsername,
          emp.departmentLabel,
          emp.primaryDepartment?.code,
          ...emp.roles,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data, deptFilter, roleFilter, searchQuery]);

  const filteredSystems = useMemo(() => {
    return (data?.managedSystems ?? []).filter(
      (s) => deptFilter === 'ALL' || s.department.code === deptFilter,
    );
  }, [data, deptFilter]);

  const filteredRepos = useMemo(() => {
    return (data?.gitRepositories ?? []).filter(
      (r) => deptFilter === 'ALL' || r.department.code === deptFilter,
    );
  }, [data, deptFilter]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Corporate 6-Department Org Chart & Asset Directory
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Enterprise topology mapping all 6 Corporate Divisions, Gitea Organizations, Employee IAM profiles, and Owned Systems.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => void loadDirectory()}
          disabled={loading}
        >
          <RefreshCw className={cn('h-4 w-4', loading && 'animate-spin')} />
          Refresh Directory
        </Button>
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-600 dark:text-rose-400">
          {errorMsg}
        </div>
      )}

      {/* Totals Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Corporate Departments</p>
              <p className="mt-1 font-mono text-2xl font-bold">
                {data?.totals.departmentsCount ?? 6}
              </p>
            </div>
            <div className="rounded-lg bg-blue-500/10 p-2.5 text-blue-600 dark:text-blue-400">
              <Building2 className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Active Employees</p>
              <p className="mt-1 font-mono text-2xl font-bold">
                {data?.totals.employeesCount ?? 0}
              </p>
            </div>
            <div className="rounded-lg bg-purple-500/10 p-2.5 text-purple-600 dark:text-purple-400">
              <Users className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Gitea Repositories</p>
              <p className="mt-1 font-mono text-2xl font-bold">
                {data?.totals.repositoriesCount ?? 0}
              </p>
            </div>
            <div className="rounded-lg bg-indigo-500/10 p-2.5 text-indigo-600 dark:text-indigo-400">
              <FolderGit2 className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Managed Prod Systems</p>
              <p className="mt-1 font-mono text-2xl font-bold">
                {data?.totals.managedSystemsCount ?? 0}
              </p>
            </div>
            <div className="rounded-lg bg-emerald-500/10 p-2.5 text-emerald-600 dark:text-emerald-400">
              <Server className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {loading && !data ? (
        <div className="flex items-center justify-center gap-2 py-14 text-sm text-muted-foreground">
          <Loader2 className="h-5 w-5 animate-spin" />
          Loading 6-department org chart...
        </div>
      ) : data ? (
        <>
          {/* 6-Department Org Chart Grid */}
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {data.departments.map((dept) => {
              const isSelected = deptFilter === dept.code;
              const wsHref = DEPT_LANDING_MAP[dept.code] || dept.workspacePath;

              return (
                <Card
                  key={dept.id}
                  data-testid={`dept-card-${dept.code}`}
                  className={cn(
                    'flex flex-col justify-between transition hover:border-blue-500/50',
                    isSelected && 'border-blue-600 ring-1 ring-blue-600/30',
                  )}
                >
                  <CardHeader className="pb-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <Badge className="font-mono text-[11px]">{dept.code}</Badge>
                          <span className="inline-flex items-center gap-1 rounded bg-muted px-2 py-0.5 font-mono text-[11px] text-muted-foreground">
                            <GitFork className="h-3 w-3" />@{dept.giteaOrgName}
                          </span>
                        </div>
                        <CardTitle className="mt-2 text-base">{dept.name}</CardTitle>
                      </div>
                    </div>
                    {dept.description && (
                      <CardDescription className="line-clamp-2 text-xs">
                        {dept.description}
                      </CardDescription>
                    )}
                  </CardHeader>

                  <CardContent className="space-y-3 pt-0 text-xs">
                    <div className="rounded-lg border bg-muted/30 p-2.5">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                        Department Head
                      </p>
                      {dept.headUser ? (
                        <div className="mt-0.5 flex items-center justify-between gap-2">
                          <span className="font-semibold">{dept.headUser.fullName}</span>
                          <span className="font-mono text-[11px] text-muted-foreground">
                            {dept.headUser.email}
                          </span>
                        </div>
                      ) : (
                        <span className="text-muted-foreground">Unassigned</span>
                      )}
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-center">
                      <div className="rounded border bg-background p-2">
                        <p className="font-mono text-sm font-bold">{dept.members.length}</p>
                        <p className="text-[10px] text-muted-foreground">Members</p>
                      </div>
                      <div className="rounded border bg-background p-2">
                        <p className="font-mono text-sm font-bold">
                          {dept.gitRepositories.length}
                        </p>
                        <p className="text-[10px] text-muted-foreground">Git Repos</p>
                      </div>
                      <div className="rounded border bg-background p-2">
                        <p className="font-mono text-sm font-bold">
                          {dept.managedSystems.length}
                        </p>
                        <p className="text-[10px] text-muted-foreground">Systems</p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1">
                      <Button
                        type="button"
                        variant={isSelected ? 'default' : 'ghost'}
                        size="sm"
                        className="h-7 text-xs"
                        onClick={() =>
                          setDeptFilter((prev) => (prev === dept.code ? 'ALL' : dept.code))
                        }
                      >
                        {isSelected ? 'Clear Dept Filter' : `Filter ${dept.code}`}
                      </Button>

                      <Button variant="outline" size="sm" asChild className="h-7 text-xs">
                        <Link href={wsHref}>
                          Workspace
                          <ArrowUpRight className="h-3 w-3" />
                        </Link>
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>

          {/* Employee Directory Lookup */}
          <Card>
            <CardHeader className="space-y-3 pb-3">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <CardTitle className="text-base">
                    Employee & IAM Identity Lookup ({filteredEmployees.length})
                  </CardTitle>
                  <CardDescription>
                    Filter corporate personnel by department, RBAC role, or Gitea identity.
                  </CardDescription>
                </div>
              </div>

              <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search name, corporate email, @gitea username, or title..."
                    className="pl-9 text-xs"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="Filter by Department"
                    value={deptFilter}
                    onChange={(e) => setDeptFilter(e.target.value)}
                    className="h-9 rounded-md border border-input bg-background px-3 font-mono text-xs"
                  >
                    <option value="ALL">All 6 Departments</option>
                    {data.departments.map((d) => (
                      <option key={d.code} value={d.code}>
                        {d.code} — {d.name}
                      </option>
                    ))}
                  </select>

                  <select
                    aria-label="Filter by Role"
                    value={roleFilter}
                    onChange={(e) => setRoleFilter(e.target.value)}
                    className="h-9 rounded-md border border-input bg-background px-3 font-mono text-xs"
                  >
                    <option value="ALL">All RBAC Roles</option>
                    {allRoleNames.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </CardHeader>

            <CardContent className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b text-[11px] uppercase tracking-wider text-muted-foreground">
                  <tr>
                    <th className="py-2.5 pr-4">Employee</th>
                    <th className="py-2.5 pr-4">Department</th>
                    <th className="py-2.5 pr-4">Gitea Handle</th>
                    <th className="py-2.5 pr-4">RBAC Roles</th>
                    <th className="py-2.5 text-right">2FA Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {filteredEmployees.map((emp) => (
                    <tr key={emp.id} className="hover:bg-muted/30">
                      <td className="py-3 pr-4">
                        <div className="font-semibold">{emp.fullName}</div>
                        <div className="font-mono text-[11px] text-muted-foreground">
                          {emp.email} {emp.jobTitle ? `• ${emp.jobTitle}` : ''}
                        </div>
                      </td>
                      <td className="py-3 pr-4">
                        <div className="flex flex-wrap items-center gap-1">
                          {emp.primaryDepartment ? (
                            <Badge variant="outline" className="font-mono text-[10px]">
                              {emp.primaryDepartment.code}
                            </Badge>
                          ) : (
                            <span className="text-muted-foreground">
                              {emp.departmentLabel || '—'}
                            </span>
                          )}
                          <span className="font-mono text-[10px] text-muted-foreground">
                            ({emp.memberRole})
                          </span>
                        </div>
                      </td>
                      <td className="py-3 pr-4 font-mono text-[11px]">
                        {emp.giteaUsername ? `@${emp.giteaUsername}` : '—'}
                      </td>
                      <td className="py-3 pr-4">
                        <div className="flex flex-wrap gap-1">
                          {emp.roles.map((r) => (
                            <Badge key={r} variant="secondary" className="font-mono text-[10px]">
                              {r}
                            </Badge>
                          ))}
                        </div>
                      </td>
                      <td className="py-3 text-right">
                        {emp.totpEnabled ? (
                          <Badge variant="success" className="gap-1 text-[10px]">
                            <ShieldCheck className="h-3 w-3" />
                            2FA Active
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="text-[10px]">
                            Standard
                          </Badge>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>

          {/* Owned Managed Systems & Git Repositories Table */}
          <Card>
            <CardHeader className="flex flex-col gap-3 pb-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle className="text-base">
                  Owned Managed Systems & Corporate Git Repositories
                </CardTitle>
                <CardDescription>
                  Cross-department inventory linking live production systems to governing Gitea repositories.
                </CardDescription>
              </div>

              <div className="inline-flex rounded-lg bg-muted p-1">
                <button
                  type="button"
                  onClick={() => setAssetTab('systems')}
                  className={cn(
                    'rounded-md px-3 py-1.5 text-xs font-medium transition',
                    assetTab === 'systems'
                      ? 'bg-background text-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  Managed Systems ({filteredSystems.length})
                </button>
                <button
                  type="button"
                  onClick={() => setAssetTab('repos')}
                  className={cn(
                    'rounded-md px-3 py-1.5 text-xs font-medium transition',
                    assetTab === 'repos'
                      ? 'bg-background text-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  Git Repositories ({filteredRepos.length})
                </button>
              </div>
            </CardHeader>

            <CardContent className="overflow-x-auto">
              {assetTab === 'systems' ? (
                <table className="w-full text-left text-xs">
                  <thead className="border-b text-[11px] uppercase tracking-wider text-muted-foreground">
                    <tr>
                      <th className="py-2.5 pr-4">System</th>
                      <th className="py-2.5 pr-4">Department</th>
                      <th className="py-2.5 pr-4">Governing Git Repo</th>
                      <th className="py-2.5 pr-4">Live / Desired SHA</th>
                      <th className="py-2.5 pr-4">Sync & Health</th>
                      <th className="py-2.5 text-right">Owner</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {filteredSystems.map((sys) => (
                      <tr key={sys.id} className="hover:bg-muted/30">
                        <td className="py-3 pr-4">
                          <div className="font-mono font-bold">{sys.code}</div>
                          <div className="text-muted-foreground">{sys.name}</div>
                        </td>
                        <td className="py-3 pr-4">
                          <Badge variant="outline" className="font-mono text-[10px]">
                            {sys.department.code}
                          </Badge>
                        </td>
                        <td className="py-3 pr-4 font-mono text-[11px]">
                          {sys.governingRepo?.fullName || '—'}
                        </td>
                        <td className="py-3 pr-4 font-mono text-[11px]">
                          {sys.liveCommitSha.slice(0, 7)} → {sys.desiredCommitSha.slice(0, 7)}
                        </td>
                        <td className="py-3 pr-4">
                          <div className="flex items-center gap-1.5">
                            <Badge
                              variant={sys.syncStatus === 'SYNCED' ? 'success' : 'warning'}
                              className="font-mono text-[10px]"
                            >
                              {sys.syncStatus}
                            </Badge>
                            <Badge
                              variant={sys.healthStatus === 'HEALTHY' ? 'success' : 'destructive'}
                              className="font-mono text-[10px]"
                            >
                              {sys.healthStatus}
                            </Badge>
                          </div>
                        </td>
                        <td className="py-3 text-right">
                          {sys.owner?.fullName || sys.owner?.email || '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <table className="w-full text-left text-xs">
                  <thead className="border-b text-[11px] uppercase tracking-wider text-muted-foreground">
                    <tr>
                      <th className="py-2.5 pr-4">Repository</th>
                      <th className="py-2.5 pr-4">Department</th>
                      <th className="py-2.5 pr-4">Kind</th>
                      <th className="py-2.5 pr-4">Language</th>
                      <th className="py-2.5 pr-4">HEAD Commit</th>
                      <th className="py-2.5 text-right">Build Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {filteredRepos.map((repo) => (
                      <tr key={repo.id} className="hover:bg-muted/30">
                        <td className="py-3 pr-4 font-mono font-semibold">{repo.fullName}</td>
                        <td className="py-3 pr-4">
                          <Badge variant="outline" className="font-mono text-[10px]">
                            {repo.department.code}
                          </Badge>
                        </td>
                        <td className="py-3 pr-4">
                          <Badge variant="secondary" className="font-mono text-[10px]">
                            {repo.repoKind}
                          </Badge>
                        </td>
                        <td className="py-3 pr-4">{repo.primaryLanguage || 'Markdown/YAML'}</td>
                        <td className="py-3 pr-4 font-mono text-[11px]">
                          {repo.latestCommitSha ? repo.latestCommitSha.slice(0, 8) : '—'}
                        </td>
                        <td className="py-3 text-right">
                          <Badge
                            variant={
                              repo.latestBuildStatus === 'SUCCESS' ? 'success' : 'warning'
                            }
                            className="font-mono text-[10px]"
                          >
                            {repo.latestBuildStatus}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </CardContent>
          </Card>
        </>
      ) : null}
    </div>
  );
}
