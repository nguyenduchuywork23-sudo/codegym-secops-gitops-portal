'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Edit3,
  ExternalLink,
  FileUp,
  FolderKanban,
  Loader2,
  MessageSquare,
  Paperclip,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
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
import { useAuth } from '@/context/auth-context';
import { apiFetch } from '@/lib/api-client';
import { cn } from '@/lib/utils';
import {
  CreateProjectModal,
  ExportReportModal,
  ManageMembersModal,
} from './project-modals';
import { VulnDetailDrawer } from './vuln-detail-drawer';
import { VulnFormModal } from './vuln-form-modal';
import {
  computeSlaCountdown,
  DirectoryUserItem,
  ExportReportResponse,
  formatStatusLabel,
  severityBadgeClass,
  statusBadgeClass,
  VulnerabilitySummaryItem,
  VulnProjectItem,
  VulnSeverity,
  VulnStatus,
} from './vuln-types';

const SEVERITY_FILTERS: Array<'ALL' | VulnSeverity> = [
  'ALL',
  'CRITICAL',
  'HIGH',
  'MEDIUM',
  'LOW',
  'INFO',
];

const STATUS_FILTERS: Array<'ALL' | VulnStatus> = [
  'ALL',
  'OPEN',
  'IN_PROGRESS',
  'READY_FOR_RETEST',
  'DRAFT',
  'CLOSED',
  'RISK_ACCEPTED',
];

function VulnerabilityTrackerContent() {
  const { user, hasPermission } = useAuth();
  const searchParams = useSearchParams();
  const urlProjectId = searchParams.get('projectId');

  const [projects, setProjects] = useState<VulnProjectItem[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [activeProject, setActiveProject] = useState<VulnProjectItem | null>(null);
  const [directoryUsers, setDirectoryUsers] = useState<DirectoryUserItem[]>([]);

  const [loadingProjects, setLoadingProjects] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [severityFilter, setSeverityFilter] = useState<'ALL' | VulnSeverity>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | VulnStatus>('ALL');

  // Modals & Drawers
  const [projectModalOpen, setProjectModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<VulnProjectItem | null>(null);
  const [membersModalOpen, setMembersModalOpen] = useState(false);
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [vulnModalOpen, setVulnModalOpen] = useState(false);
  const [editingVuln, setEditingVuln] = useState<VulnerabilitySummaryItem | null>(
    null,
  );
  const [activeVulnId, setActiveVulnId] = useState<string | null>(null);

  // Export result banner
  const [exportedBanner, setExportedBanner] = useState<ExportReportResponse | null>(
    null,
  );

  // Live SLA clock tick (updates every 30s)
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);

  const canManageProjects = hasPermission('vuln:manage');
  const canWriteVuln = hasPermission('vuln:write');
  const canExportReport = hasPermission('vuln:export');
  const canReadIamUsers = hasPermission('iam:read');

  const loadProjects = useCallback(
    async (preferredId?: string) => {
      setLoadingProjects(true);
      try {
        const list = await apiFetch<VulnProjectItem[]>('/vulns/projects');
        setProjects(list);
        setSelectedProjectId((prev) => {
          if (urlProjectId) return urlProjectId;
          const target = preferredId ?? prev;
          if (target && list.some((p) => p.id === target)) return target;
          return list[0]?.id ?? null;
        });
      } catch (err: any) {
        setError(err.message || 'Failed to load pentest projects');
      } finally {
        setLoadingProjects(false);
      }
    },
    [urlProjectId],
  );

  const loadProjectDetails = useCallback(async (projectId: string) => {
    setLoadingDetail(true);
    setError(null);
    try {
      const detail = await apiFetch<VulnProjectItem>(`/vulns/projects/${projectId}`);
      setActiveProject(detail);
    } catch (err: any) {
      const prefix = err?.status === 403 ? '403 Forbidden (IDOR Blocked): ' : '';
      setError(`${prefix}${err.message || 'Failed to load project vulnerabilities'}`);
      setActiveProject(null);
    } finally {
      setLoadingDetail(false);
    }
  }, []);

  useEffect(() => {
    void loadProjects();
  }, [loadProjects]);

  useEffect(() => {
    if (selectedProjectId) {
      void loadProjectDetails(selectedProjectId);
    } else {
      setActiveProject(null);
    }
  }, [selectedProjectId, loadProjectDetails]);

  useEffect(() => {
    if (!canReadIamUsers) return;
    apiFetch<DirectoryUserItem[]>('/rbac/users')
      .then((users) => setDirectoryUsers(users))
      .catch(() => {
        // Non-IAM roles rely on project member lists
      });
  }, [canReadIamUsers]);

  const refreshAll = useCallback(async () => {
    await loadProjects(selectedProjectId ?? undefined);
    if (selectedProjectId) {
      await loadProjectDetails(selectedProjectId);
    }
  }, [loadProjects, loadProjectDetails, selectedProjectId]);

  const handleDeleteProject = async () => {
    if (!activeProject) return;
    if (
      !window.confirm(
        `Soft-delete pentest project "${activeProject.name}" (${activeProject.code})?`,
      )
    ) {
      return;
    }
    try {
      await apiFetch(`/vulns/projects/${activeProject.id}`, { method: 'DELETE' });
      setActiveProject(null);
      setSelectedProjectId(null);
      await loadProjects();
    } catch (err: any) {
      setError(err.message || 'Failed to delete project');
    }
  };

  const handleQuickStatusChange = async (
    vuln: VulnerabilitySummaryItem,
    nextStatus: VulnStatus,
  ) => {
    if (nextStatus === vuln.status) return;
    setError(null);
    try {
      await apiFetch(`/vulns/${vuln.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      await refreshAll();
    } catch (err: any) {
      setError(err.message || 'Status update blocked');
    }
  };

  const filteredVulns = useMemo(() => {
    const list = activeProject?.vulnerabilities ?? [];
    return list.filter((v) => {
      if (severityFilter !== 'ALL' && v.severity !== severityFilter) return false;
      if (statusFilter !== 'ALL' && v.status !== statusFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const hay = [v.code, v.title, v.affectedAsset, v.cweId, v.owaspCategory]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [activeProject, severityFilter, statusFilter, searchQuery]);

  if (!user) return null;

  const hasProjectWrite =
    activeProject?.myAccessLevel === 'WRITE' ||
    activeProject?.myAccessLevel === 'ADMIN';
  const hasProjectAdmin = activeProject?.myAccessLevel === 'ADMIN';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Vulnerability Tracker & Remediation SLA
          </h1>
          <p className="text-sm text-muted-foreground">
            Resource-ACL isolated pentest engagements, CVSS v3.1 scoring, risk acceptance workflows, and DMS report publishing.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => void refreshAll()}
            disabled={loadingProjects || loadingDetail}
          >
            <RefreshCw
              className={cn(
                'h-4 w-4',
                (loadingProjects || loadingDetail) && 'animate-spin',
              )}
            />
            Refresh
          </Button>

          {canManageProjects && (
            <Button
              size="sm"
              onClick={() => {
                setEditingProject(null);
                setProjectModalOpen(true);
              }}
            >
              <Plus className="h-4 w-4" />
              New Pentest Project
            </Button>
          )}
        </div>
      </div>

      {/* Feedback & DMS Export Toast Banner */}
      {error && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {exportedBanner && (
        <Alert variant="success">
          <CheckCircle2 className="h-4 w-4" />
          <AlertTitle className="flex flex-wrap items-center gap-2">
            <span>Executive Pentest Report Published to DMS</span>
            <Badge variant="success" className="font-mono">
              {exportedBanner.version.versionLabel}
            </Badge>
          </AlertTitle>
          <AlertDescription className="mt-1 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span>
              Document <strong>{exportedBanner.document.title}</strong> (
              <code>{exportedBanner.document.code}</code>) saved in{' '}
              <code>{exportedBanner.folder.path}</code> with per-document ACLs synced to project members.
            </span>
            <div className="flex items-center gap-3">
              <Link
                href="/dms"
                className="inline-flex items-center gap-1 font-semibold underline underline-offset-4"
              >
                View in DMS
                <ExternalLink className="h-3.5 w-3.5" />
              </Link>
              <button
                type="button"
                onClick={() => setExportedBanner(null)}
                className="text-xs opacity-70 hover:opacity-100"
              >
                Dismiss
              </button>
            </div>
          </AlertDescription>
        </Alert>
      )}

      {/* Project Selector Cards */}
      {loadingProjects ? (
        <div className="flex items-center gap-2 py-8 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading authorized pentest projects...
        </div>
      ) : projects.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12 text-center">
            <FolderKanban className="mb-3 h-10 w-10 text-muted-foreground" />
            <h3 className="text-base font-semibold">
              No Accessible Pentest Projects
            </h3>
            <p className="mt-1 max-w-md text-xs text-muted-foreground">
              Projects are isolated via `PROJECT` Resource ACLs. Ask a Security Lead or Admin to grant you membership, or create a new project if you have `vuln:manage`.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {projects.map((proj) => {
            const isSelected = proj.id === selectedProjectId;
            return (
              <button
                key={proj.id}
                type="button"
                onClick={() => setSelectedProjectId(proj.id)}
                className={cn(
                  'flex flex-col justify-between rounded-xl border p-4 text-left transition-all',
                  isSelected
                    ? 'border-primary bg-primary/5 ring-2 ring-primary/25 shadow-sm'
                    : 'bg-card hover:border-primary/40 hover:bg-accent/30',
                )}
              >
                <div className="w-full space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-muted-foreground">
                      {proj.code}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <Badge variant="outline" className="text-[10px]">
                        {proj.status}
                      </Badge>
                      <Badge variant="secondary" className="font-mono text-[10px]">
                        ACL: {proj.myAccessLevel}
                      </Badge>
                    </div>
                  </div>
                  <h3 className="line-clamp-1 text-sm font-bold">{proj.name}</h3>
                  <p className="line-clamp-1 text-xs text-muted-foreground">
                    {proj.clientName || 'Internal Platform'} • Lead:{' '}
                    {proj.lead?.fullName}
                  </p>
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t pt-2.5 text-xs">
                  <div className="flex flex-wrap items-center gap-1">
                    {proj.stats.bySeverity.CRITICAL > 0 && (
                      <Badge className={cn('px-1.5 py-0 text-[10px]', severityBadgeClass('CRITICAL'))}>
                        {proj.stats.bySeverity.CRITICAL} CRIT
                      </Badge>
                    )}
                    {proj.stats.bySeverity.HIGH > 0 && (
                      <Badge className={cn('px-1.5 py-0 text-[10px]', severityBadgeClass('HIGH'))}>
                        {proj.stats.bySeverity.HIGH} HIGH
                      </Badge>
                    )}
                    {proj.stats.bySeverity.MEDIUM > 0 && (
                      <Badge className={cn('px-1.5 py-0 text-[10px]', severityBadgeClass('MEDIUM'))}>
                        {proj.stats.bySeverity.MEDIUM} MED
                      </Badge>
                    )}
                    {proj.stats.total === 0 && (
                      <span className="text-[11px] text-muted-foreground">
                        0 findings
                      </span>
                    )}
                  </div>

                  {proj.stats.overdueCount > 0 ? (
                    <span className="font-semibold text-red-600 dark:text-red-400">
                      {proj.stats.overdueCount} Overdue
                    </span>
                  ) : (
                    <span className="text-[11px] text-muted-foreground">
                      {proj.members.length} member(s)
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Selected Project Workspace */}
      {activeProject && (
        <Card>
          <CardHeader className="space-y-4 border-b pb-5">
            <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-start">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <CardTitle className="text-xl">{activeProject.name}</CardTitle>
                  <Badge variant="outline" className="font-mono">
                    {activeProject.code}
                  </Badge>
                  <code
                    data-testid="active-project-id"
                    className="rounded bg-muted px-2 py-0.5 font-mono text-[11px] text-muted-foreground"
                  >
                    {activeProject.id}
                  </code>
                  <Badge variant="secondary">{activeProject.status}</Badge>
                  {activeProject.exportedReports?.[0] && (
                    <Link href="/dms">
                      <Badge variant="success" className="cursor-pointer gap-1">
                        <ShieldCheck className="h-3 w-3" />
                        DMS Report {activeProject.exportedReports[0].currentVersionLabel}
                      </Badge>
                    </Link>
                  )}
                </div>
                <CardDescription>
                  {activeProject.description ||
                    'Scoped security assessment with per-project ACL isolation and CVSS v3.1 SLA tracking.'}
                </CardDescription>
                {Array.isArray(activeProject.scopeAssets) &&
                  activeProject.scopeAssets.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      <span className="text-[11px] font-medium text-muted-foreground">
                        Scope:
                      </span>
                      {activeProject.scopeAssets.map((asset) => (
                        <code
                          key={asset}
                          className="rounded bg-muted px-2 py-0.5 font-mono text-[11px]"
                        >
                          {asset}
                        </code>
                      ))}
                    </div>
                  )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {canManageProjects && hasProjectAdmin && (
                  <>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setMembersModalOpen(true)}
                    >
                      <Users className="h-4 w-4" />
                      Members & ACL ({activeProject.members.length})
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setEditingProject(activeProject);
                        setProjectModalOpen(true);
                      }}
                    >
                      <Edit3 className="h-4 w-4" />
                      Edit Project
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={handleDeleteProject}
                      title="Soft-delete project"
                    >
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </>
                )}

                {canExportReport && hasProjectWrite && (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setExportModalOpen(true)}
                  >
                    <FileUp className="h-4 w-4 text-primary" />
                    Push Executive Report to DMS
                  </Button>
                )}

                {canWriteVuln && hasProjectWrite && (
                  <Button
                    size="sm"
                    onClick={() => {
                      setEditingVuln(null);
                      setVulnModalOpen(true);
                    }}
                  >
                    <Plus className="h-4 w-4" />
                    Log Vulnerability
                  </Button>
                )}
              </div>
            </div>

            {/* KPI Strip */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-6">
              <div className="rounded-lg border bg-muted/20 px-3 py-2">
                <p className="text-[11px] text-muted-foreground">Total Findings</p>
                <p className="text-lg font-bold">{activeProject.stats.total}</p>
              </div>
              <div className="rounded-lg border border-red-500/25 bg-red-500/5 px-3 py-2">
                <p className="text-[11px] text-red-700 dark:text-red-300">Critical</p>
                <p className="text-lg font-bold text-red-700 dark:text-red-300">
                  {activeProject.stats.bySeverity.CRITICAL}
                </p>
              </div>
              <div className="rounded-lg border border-orange-500/25 bg-orange-500/5 px-3 py-2">
                <p className="text-[11px] text-orange-700 dark:text-orange-300">High</p>
                <p className="text-lg font-bold text-orange-700 dark:text-orange-300">
                  {activeProject.stats.bySeverity.HIGH}
                </p>
              </div>
              <div className="rounded-lg border border-amber-500/25 bg-amber-500/5 px-3 py-2">
                <p className="text-[11px] text-amber-700 dark:text-amber-300">Medium</p>
                <p className="text-lg font-bold text-amber-700 dark:text-amber-300">
                  {activeProject.stats.bySeverity.MEDIUM}
                </p>
              </div>
              <div className="rounded-lg border border-red-500/35 bg-red-500/10 px-3 py-2">
                <p className="text-[11px] font-medium text-red-700 dark:text-red-300">
                  SLA Overdue
                </p>
                <p className="text-lg font-bold text-red-700 dark:text-red-300">
                  {activeProject.stats.overdueCount}
                </p>
              </div>
              <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/5 px-3 py-2">
                <p className="text-[11px] text-emerald-700 dark:text-emerald-300">
                  Closed / Accepted
                </p>
                <p className="text-lg font-bold text-emerald-700 dark:text-emerald-300">
                  {activeProject.stats.byStatus.CLOSED +
                    activeProject.stats.byStatus.RISK_ACCEPTED}
                </p>
              </div>
            </div>

            {/* Filters Bar */}
            <div className="flex flex-col justify-between gap-3 pt-1 lg:flex-row lg:items-center">
              <div className="relative w-full lg:max-w-xs">
                <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter by code, title, asset, CWE..."
                  className="pl-8 text-xs"
                />
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {SEVERITY_FILTERS.map((sev) => (
                  <button
                    key={sev}
                    type="button"
                    onClick={() => setSeverityFilter(sev)}
                    className={cn(
                      'rounded-md border px-2.5 py-1 text-xs font-medium transition-colors',
                      severityFilter === sev
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'border-border bg-background text-muted-foreground hover:bg-accent',
                    )}
                  >
                    {sev}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {STATUS_FILTERS.map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={cn(
                    'rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors',
                    statusFilter === st
                      ? 'border-foreground bg-foreground text-background'
                      : 'border-border bg-muted/30 text-muted-foreground hover:bg-accent',
                  )}
                >
                  {st === 'ALL' ? 'ALL STATUSES' : formatStatusLabel(st)}
                </button>
              ))}
            </div>
          </CardHeader>

          <CardContent className="p-0">
            {loadingDetail ? (
              <div className="flex items-center justify-center py-12 text-sm text-muted-foreground">
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Loading vulnerabilities...
              </div>
            ) : filteredVulns.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-center">
                <ShieldAlert className="mb-2 h-8 w-8 text-muted-foreground" />
                <p className="text-sm font-medium">No matching vulnerabilities</p>
                <p className="text-xs text-muted-foreground">
                  Adjust filters or log a new vulnerability finding for this project.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b bg-muted/35 text-xs uppercase text-muted-foreground">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Finding</th>
                      <th className="px-4 py-3 font-semibold">Severity / CVSS</th>
                      <th className="px-4 py-3 font-semibold">Live SLA Countdown</th>
                      <th className="px-4 py-3 font-semibold">Lifecycle Status</th>
                      <th className="px-4 py-3 font-semibold">Assignee</th>
                      <th className="px-4 py-3 text-right font-semibold">Evidence</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {filteredVulns.map((v) => {
                      const sla = computeSlaCountdown(v.slaDeadline, v.status, nowMs);
                      return (
                        <tr
                          key={v.id}
                          onClick={() => setActiveVulnId(v.id)}
                          className="cursor-pointer transition-colors hover:bg-muted/30"
                        >
                          <td className="px-4 py-3.5">
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-xs font-semibold text-muted-foreground">
                                {v.code}
                              </span>
                              {v.cweId && (
                                <Badge variant="outline" className="px-1.5 py-0 text-[10px]">
                                  {v.cweId}
                                </Badge>
                              )}
                            </div>
                            <p className="mt-0.5 font-medium text-foreground">
                              {v.title}
                            </p>
                            {v.affectedAsset && (
                              <p className="mt-0.5 font-mono text-[11px] text-muted-foreground">
                                {v.affectedAsset}
                              </p>
                            )}
                          </td>

                          <td className="px-4 py-3.5">
                            <Badge
                              className={cn(
                                'font-mono text-xs font-bold',
                                severityBadgeClass(v.severity),
                              )}
                            >
                              {v.severity} • {v.cvssScore.toFixed(1)}
                            </Badge>
                          </td>

                          <td className="px-4 py-3.5">
                            <Badge className={cn('gap-1 text-xs', sla.className)}>
                              <Clock className="h-3 w-3" />
                              {sla.label}
                            </Badge>
                          </td>

                          <td
                            className="px-4 py-3.5"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {canWriteVuln && v.status !== 'RISK_ACCEPTED' ? (
                              <select
                                value={v.status}
                                onChange={(e) =>
                                  void handleQuickStatusChange(
                                    v,
                                    e.target.value as VulnStatus,
                                  )
                                }
                                className={cn(
                                  'rounded-md border px-2 py-1 text-xs font-semibold focus:outline-none',
                                  statusBadgeClass(v.status),
                                )}
                              >
                                <option value="DRAFT" disabled={!hasProjectWrite}>
                                  DRAFT
                                </option>
                                <option value="OPEN">OPEN</option>
                                <option value="IN_PROGRESS">IN PROGRESS</option>
                                <option value="READY_FOR_RETEST">
                                  READY FOR RETEST
                                </option>
                                <option value="CLOSED" disabled={!hasProjectWrite}>
                                  CLOSED
                                </option>
                              </select>
                            ) : (
                              <Badge className={cn('text-xs', statusBadgeClass(v.status))}>
                                {formatStatusLabel(v.status)}
                              </Badge>
                            )}
                            {v.approvalRequest?.status === 'PENDING' && (
                              <p className="mt-1 text-[10px] font-medium text-amber-600 dark:text-amber-400">
                                Exception Pending ({v.approvalRequest.currentStep}/
                                {v.approvalRequest.totalSteps})
                              </p>
                            )}
                          </td>

                          <td className="px-4 py-3.5 text-xs">
                            {v.assignedTo ? (
                              <span>{v.assignedTo.fullName}</span>
                            ) : (
                              <span className="text-muted-foreground">Unassigned</span>
                            )}
                          </td>

                          <td className="px-4 py-3.5 text-right text-xs text-muted-foreground">
                            <div className="inline-flex items-center gap-3">
                              <span
                                className="inline-flex items-center gap-1"
                                title="PoC files"
                              >
                                <Paperclip className="h-3.5 w-3.5" />
                                {v.pocCount ?? 0}
                              </span>
                              <span
                                className="inline-flex items-center gap-1"
                                title="Comments"
                              >
                                <MessageSquare className="h-3.5 w-3.5" />
                                {v.commentCount ?? 0}
                              </span>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Modals & Detail Drawer */}
      {projectModalOpen && (
        <CreateProjectModal
          open={projectModalOpen}
          onClose={() => {
            setProjectModalOpen(false);
            setEditingProject(null);
          }}
          directoryUsers={directoryUsers}
          currentUserId={user.id}
          editingProject={editingProject}
          onSaved={(saved) => {
            void loadProjects(saved.id);
            void loadProjectDetails(saved.id);
          }}
        />
      )}

      {membersModalOpen && activeProject && (
        <ManageMembersModal
          open={membersModalOpen}
          onClose={() => setMembersModalOpen(false)}
          project={activeProject}
          directoryUsers={
            directoryUsers.length > 0
              ? directoryUsers
              : activeProject.members.map((m) => m.user)
          }
          onUpdated={refreshAll}
        />
      )}

      {exportModalOpen && activeProject && (
        <ExportReportModal
          open={exportModalOpen}
          onClose={() => setExportModalOpen(false)}
          project={activeProject}
          onExported={(res) => {
            setExportedBanner(res);
            void refreshAll();
          }}
        />
      )}

      {vulnModalOpen && activeProject && (
        <VulnFormModal
          open={vulnModalOpen}
          onClose={() => {
            setVulnModalOpen(false);
            setEditingVuln(null);
          }}
          projectId={activeProject.id}
          projectMembers={activeProject.members}
          editingVuln={editingVuln}
          onSaved={() => {
            void refreshAll();
          }}
        />
      )}

      <VulnDetailDrawer
        vulnId={activeVulnId}
        projectAccessLevel={activeProject?.myAccessLevel ?? 'READ'}
        canWriteVuln={canWriteVuln}
        nowMs={nowMs}
        onClose={() => setActiveVulnId(null)}
        onEditClick={(detail) => {
          setActiveVulnId(null);
          setEditingVuln(detail);
          setVulnModalOpen(true);
        }}
        onChanged={refreshAll}
      />
    </div>
  );
}

export default function VulnerabilityTrackerPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Loading...</div>}>
      <VulnerabilityTrackerContent />
    </Suspense>
  );
}
