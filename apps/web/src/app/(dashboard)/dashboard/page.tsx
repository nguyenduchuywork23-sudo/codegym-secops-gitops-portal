'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  ArrowUpRight,
  CheckSquare,
  FileDiff,
  FileText,
  FolderKanban,
  KeyRound,
  Loader2,
  Lock,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useAuth } from '@/context/auth-context';
import { apiFetch } from '@/lib/api-client';
import { cn } from '@/lib/utils';
import {
  AuditDiffModal,
  AuditLogEntry,
  summarizeAuditDiff,
} from '../audit-logs/json-diff-viewer';
import { HiringFunnelWidget } from './hiring-funnel-widget';
import { PendingApprovalsWidget } from './pending-approvals-widget';
import { SlaSeverityCharts } from './sla-severity-charts';
import { DashboardSummaryPayload } from './types';

const EMPTY_SUMMARY: Omit<DashboardSummaryPayload, 'user' | 'generatedAt'> = {
  metrics: {
    openJobsCount: 0,
    candidatesCount: 0,
    activeProjectsCount: 0,
    openVulnsCount: 0,
    documentsCount: 0,
    publishedDocsCount: 0,
    pendingApprovalsCount: 0,
    activeSessionsCount: 1,
  },
  slaSummary: {
    overdueCount: 0,
    dueSoonCount: 0,
    onTrackCount: 0,
    totalActiveCount: 0,
    resolvedCount: 0,
    riskAcceptedCount: 0,
    bySeverity: { CRITICAL: 0, HIGH: 0, MEDIUM: 0, LOW: 0, INFO: 0 },
    byStatus: {},
    overdueItems: [],
    upcomingItems: [],
  },
  approvalsSummary: {
    pendingCount: 0,
    approvedCount: 0,
    rejectedCount: 0,
    cancelledCount: 0,
    byEntityType: { OFFER: 0, DOCUMENT: 0, VULN_EXCEPTION: 0, DEPLOYMENT: 0 },
    pendingByEntityType: { OFFER: 0, DOCUMENT: 0, VULN_EXCEPTION: 0, DEPLOYMENT: 0 },
    recentPending: [],
  },
  hiringFunnel: {
    APPLIED: 0,
    SCREENING: 0,
    INTERVIEW: 0,
    OFFER_PENDING: 0,
    OFFER: 0,
    OFFERED: 0,
    HIRED: 0,
    REJECTED: 0,
    openJobsCount: 0,
    totalCandidates: 0,
  },
  dmsSummary: {
    totalCount: 0,
    publishedCount: 0,
    pendingApprovalCount: 0,
    draftCount: 0,
  },
  recentAuditLogs: [],
};

export default function DashboardOverviewPage() {
  const { user, hasPermission } = useAuth();
  const [data, setData] = useState<DashboardSummaryPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedAuditLog, setSelectedAuditLog] = useState<AuditLogEntry | null>(null);

  const loadSummary = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<DashboardSummaryPayload>('/dashboard/summary');
      setData(res);
    } catch {
      // Keep graceful empty defaults if offline
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSummary();
  }, [loadSummary]);

  if (!user) return null;

  const metrics = data?.metrics ?? EMPTY_SUMMARY.metrics;
  const slaSummary = data?.slaSummary ?? EMPTY_SUMMARY.slaSummary;
  const approvalsSummary = data?.approvalsSummary ?? EMPTY_SUMMARY.approvalsSummary;
  const hiringFunnel = data?.hiringFunnel ?? EMPTY_SUMMARY.hiringFunnel;
  const dmsSummary = data?.dmsSummary ?? EMPTY_SUMMARY.dmsSummary!;
  const recentAuditLogs = data?.recentAuditLogs ?? [];

  const canReadVulns = hasPermission('vuln:read');
  const canReadAts = hasPermission('ats:read');
  const canReadDms = hasPermission('dms:read');
  const canReadApprovals = hasPermission('approvals:read');
  const canDecideApprovals = hasPermission('approvals:decide');
  const canReadAudit = hasPermission('audit:read');

  const kpiCards = [
    {
      title: 'Open Vulnerabilities',
      value: metrics.openVulnsCount,
      sub:
        slaSummary.overdueCount > 0
          ? `${slaSummary.overdueCount} SLA overdue • ${slaSummary.bySeverity.CRITICAL} Critical`
          : `${slaSummary.dueSoonCount} due ≤72h • ${slaSummary.onTrackCount} within SLA`,
      icon: ShieldAlert,
      accent:
        slaSummary.overdueCount > 0
          ? 'text-rose-600 dark:text-rose-400 bg-rose-500/10'
          : 'text-orange-600 dark:text-orange-400 bg-orange-500/10',
      href: canReadVulns ? '/vulns' : '/dashboard',
    },
    {
      title: 'Pentest Engagements',
      value: metrics.activeProjectsCount,
      sub: 'ACL-isolated security assessments',
      icon: FolderKanban,
      accent: 'text-blue-600 dark:text-blue-400 bg-blue-500/10',
      href: canReadVulns ? '/vulns' : '/dashboard',
    },
    {
      title: 'Pending Approvals',
      value: metrics.pendingApprovalsCount,
      sub: `${approvalsSummary.approvedCount} approved • ${approvalsSummary.rejectedCount} rejected`,
      icon: CheckSquare,
      accent:
        metrics.pendingApprovalsCount > 0
          ? 'text-amber-600 dark:text-amber-400 bg-amber-500/10'
          : 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/10',
      href: canReadApprovals ? '/approvals' : '/dashboard',
    },
    {
      title: 'ATS Talent Pipeline',
      value: metrics.candidatesCount,
      sub: `${metrics.openJobsCount} open jobs • ${hiringFunnel.HIRED} onboarded`,
      icon: Users,
      accent: 'text-indigo-600 dark:text-indigo-400 bg-indigo-500/10',
      href: canReadAts ? '/ats' : '/dashboard',
    },
    {
      title: 'DMS Controlled Docs',
      value: metrics.documentsCount,
      sub: `${dmsSummary.publishedCount} published • ${dmsSummary.pendingApprovalCount} in review`,
      icon: FileText,
      accent: 'text-sky-600 dark:text-sky-400 bg-sky-500/10',
      href: canReadDms ? '/dms' : '/dashboard',
    },
    {
      title: 'Active Sessions',
      value: metrics.activeSessionsCount,
      sub: user.totpEnabled ? 'TOTP 2FA Enforced' : 'Enable TOTP 2FA in settings',
      icon: KeyRound,
      accent: user.totpEnabled
        ? 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/10'
        : 'text-slate-600 dark:text-slate-400 bg-slate-500/10',
      href: '/settings/sessions',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Executive Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight">
              Executive SecOps & Compliance Command Center
            </h1>
            {user.totpEnabled ? (
              <Badge variant="success" className="gap-1 text-[11px]">
                <ShieldCheck className="h-3 w-3" />
                MFA Verified
              </Badge>
            ) : user.isPrivileged ? (
              <Link href="/settings/sessions">
                <Badge variant="warning" className="gap-1 text-[11px] cursor-pointer">
                  <Lock className="h-3 w-3" />
                  Privileged Role — Setup 2FA
                </Badge>
              </Link>
            ) : null}
          </div>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Welcome back, <strong>{user.fullName}</strong> — Real-time SLA posture, approval workflows, recruitment funnel, and immutable audit telemetry.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {data?.generatedAt && (
            <span className="hidden font-mono text-[11px] text-muted-foreground xl:inline">
              Synced {new Date(data.generatedAt).toLocaleTimeString()}
            </span>
          )}
          <Button variant="outline" size="sm" onClick={loadSummary} disabled={loading}>
            <RefreshCw className={cn('h-3.5 w-3.5', loading && 'animate-spin')} />
            Refresh Telemetry
          </Button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        {kpiCards.map((item) => {
          const Icon = item.icon;
          return (
            <Link key={item.title} href={item.href}>
              <Card className="h-full transition hover:border-primary/50 hover:shadow-md">
                <CardContent className="p-4">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-medium text-muted-foreground">{item.title}</p>
                    <div className={cn('flex h-7 w-7 items-center justify-center rounded-md', item.accent)}>
                      <Icon className="h-4 w-4" />
                    </div>
                  </div>
                  <div className="mt-2 flex items-baseline gap-2">
                    <span className="font-mono text-2xl font-extrabold tracking-tight">
                      {loading && !data ? '—' : item.value}
                    </span>
                  </div>
                  <p className="mt-1 truncate text-[11px] text-muted-foreground">{item.sub}</p>
                </CardContent>
              </Card>
            </Link>
          );
        })}
      </div>

      {/* Main Executive Row: SLA/Severity Charts (7 cols) + Pending Approvals Quick-Action (5 cols) */}
      <div className="grid gap-6 xl:grid-cols-12">
        <div className="xl:col-span-7">
          <SlaSeverityCharts slaSummary={slaSummary} canViewVulns={canReadVulns} />
        </div>
        <div className="xl:col-span-5">
          <PendingApprovalsWidget
            approvalsSummary={approvalsSummary}
            userRoles={user.roles}
            canDecideApprovals={canDecideApprovals}
            onActionComplete={loadSummary}
          />
        </div>
      </div>

      {/* Secondary Row: Hiring Funnel (6 cols) + DMS & Effective RBAC Posture (6 cols) */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-6">
          <HiringFunnelWidget hiringFunnel={hiringFunnel} canViewAts={canReadAts} />
        </div>

        <div className="lg:col-span-6">
          <Card className="flex h-full flex-col justify-between">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-base">
                    Document Governance & Effective RBAC Scope
                  </CardTitle>
                  <CardDescription>
                    Controlled DMS lifecycle status & dynamically resolved session permissions
                  </CardDescription>
                </div>
                {canReadDms && (
                  <Link
                    href="/dms"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline dark:text-blue-400"
                  >
                    DMS Vault
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </Link>
                )}
              </div>
            </CardHeader>

            <CardContent className="space-y-5">
              {/* DMS Lifecycle Pills */}
              <div className="grid grid-cols-3 gap-2.5">
                <div className="rounded-lg border bg-emerald-500/[0.06] p-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Published Official
                  </p>
                  <p className="mt-1 font-mono text-xl font-bold text-emerald-600 dark:text-emerald-400">
                    {dmsSummary.publishedCount}
                  </p>
                </div>
                <div className="rounded-lg border bg-amber-500/[0.06] p-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Pending Sign-Off
                  </p>
                  <p className="mt-1 font-mono text-xl font-bold text-amber-600 dark:text-amber-400">
                    {dmsSummary.pendingApprovalCount}
                  </p>
                </div>
                <div className="rounded-lg border bg-slate-500/[0.06] p-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Working Drafts
                  </p>
                  <p className="mt-1 font-mono text-xl font-bold">
                    {dmsSummary.draftCount}
                  </p>
                </div>
              </div>

              {/* Active RBAC Identity */}
              <div className="space-y-2.5 rounded-xl border bg-slate-50/70 p-3.5 dark:bg-slate-900/40">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Assigned Roles
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {user.roles.map((r) => (
                      <Badge key={r} className="font-mono text-[10px]">
                        {r}
                      </Badge>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5 border-t pt-2.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Granted Permission Scopes ({user.permissions.length})
                  </p>
                  <div className="flex max-h-28 flex-wrap gap-1 overflow-y-auto">
                    {user.permissions.map((perm) => (
                      <Badge
                        key={perm}
                        variant="secondary"
                        className="font-mono text-[10px] px-1.5 py-0"
                      >
                        {perm}
                      </Badge>
                    ))}
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Live Global Audit Log Feed + Side-by-Side JSON Diff Viewer Trigger */}
      <Card>
        <CardHeader className="flex flex-row items-start justify-between pb-3">
          <div>
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              <CardTitle className="text-base">Live Immutable Audit Stream</CardTitle>
              <Badge variant="outline" className="font-mono text-[10px]">
                Latest 15 Mutations
              </Badge>
            </div>
            <CardDescription>
              Real-time <code className="font-mono">POST / PUT / PATCH / DELETE</code> activity with side-by-side <code className="font-mono">oldValue</code> vs <code className="font-mono">newValue</code> JSON diff inspection
            </CardDescription>
          </div>

          {canReadAudit && (
            <Link
              href="/audit-logs"
              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline dark:text-blue-400"
            >
              Full Audit Explorer
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          )}
        </CardHeader>

        <CardContent>
          {!canReadAudit ? (
            <div className="flex items-center gap-3 rounded-lg border border-dashed p-4 text-xs text-muted-foreground">
              <Lock className="h-4 w-4 shrink-0 text-slate-400" />
              <span>
                Global audit log telemetry requires the <code className="font-mono">audit:read</code> permission (granted to <code className="font-mono">SECURITY_LEAD</code> and <code className="font-mono">ADMIN</code>).
              </span>
            </div>
          ) : loading && !data ? (
            <div className="flex items-center justify-center gap-2 py-8 text-xs text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Streaming recent audit records...
            </div>
          ) : recentAuditLogs.length === 0 ? (
            <p className="py-6 text-center text-xs text-muted-foreground">
              No mutating API transactions recorded yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b text-[11px] uppercase tracking-wider text-muted-foreground">
                  <tr>
                    <th className="py-2 pr-4">Time</th>
                    <th className="py-2 pr-4">Action</th>
                    <th className="py-2 pr-4">Entity</th>
                    <th className="py-2 pr-4">Actor</th>
                    <th className="py-2 pr-4">IP</th>
                    <th className="py-2 pr-4">Changes</th>
                    <th className="py-2 text-right">JSON Diff</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {recentAuditLogs.map((log) => {
                    const diff = summarizeAuditDiff(log.oldValue, log.newValue);
                    return (
                      <tr
                        key={log.id}
                        onClick={() => setSelectedAuditLog(log)}
                        className="cursor-pointer transition-colors hover:bg-slate-50 dark:hover:bg-slate-900/50"
                      >
                        <td className="whitespace-nowrap py-2.5 pr-4 font-mono text-[11px] text-muted-foreground">
                          {new Date(log.createdAt).toLocaleTimeString()}
                        </td>
                        <td className="py-2.5 pr-4 font-mono font-medium">
                          {log.action}
                        </td>
                        <td className="whitespace-nowrap py-2.5 pr-4">
                          <Badge variant="secondary" className="font-mono text-[10px]">
                            {log.entityType}
                          </Badge>
                        </td>
                        <td className="py-2.5 pr-4">
                          {log.actor?.email || log.actorId || 'System'}
                        </td>
                        <td className="whitespace-nowrap py-2.5 pr-4 font-mono text-[11px] text-muted-foreground">
                          {log.ip || '—'}
                        </td>
                        <td className="whitespace-nowrap py-2.5 pr-4 font-mono text-[10px]">
                          <div className="flex items-center gap-1">
                            {diff.added > 0 && (
                              <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 font-semibold text-emerald-700 dark:text-emerald-300">
                                +{diff.added}
                              </span>
                            )}
                            {diff.changed > 0 && (
                              <span className="rounded bg-amber-500/15 px-1.5 py-0.5 font-semibold text-amber-700 dark:text-amber-300">
                                ~{diff.changed}
                              </span>
                            )}
                            {diff.removed > 0 && (
                              <span className="rounded bg-rose-500/15 px-1.5 py-0.5 font-semibold text-rose-700 dark:text-rose-300">
                                -{diff.removed}
                              </span>
                            )}
                            {diff.redacted > 0 && (
                              <span className="rounded bg-purple-500/15 px-1.5 py-0.5 font-semibold text-purple-700 dark:text-purple-300">
                                REDACTED
                              </span>
                            )}
                            {diff.added === 0 && diff.changed === 0 && diff.removed === 0 && (
                              <span className="text-muted-foreground">Snapshot</span>
                            )}
                          </div>
                        </td>
                        <td className="whitespace-nowrap py-2.5 text-right">
                          <Button
                            variant="outline"
                            size="sm"
                            className="h-7 px-2.5 text-[11px]"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedAuditLog(log);
                            }}
                          >
                            <FileDiff className="h-3 w-3" />
                            Diff
                          </Button>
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

      <AuditDiffModal log={selectedAuditLog} onClose={() => setSelectedAuditLog(null)} />
    </div>
  );
}
