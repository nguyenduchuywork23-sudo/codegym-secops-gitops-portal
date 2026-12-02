'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  GitBranch,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { apiFetch, ApiError } from '@/lib/api-client';
import { cn } from '@/lib/utils';
import {
  DepartmentAccessDenied,
  formatSlaCountdown,
  SecWorkspaceHeader,
  severityBadgeClass,
  statusBadgeClass,
  VulnSeverity,
  VulnStatus,
} from '../sec-shared';

interface SecOverviewData {
  cvssDistribution: {
    bySeverity: Record<VulnSeverity, number>;
    total: number;
    averageScore: number;
    maxScore: number;
  };
  lifecycleCounts: {
    active: number;
    draft: number;
    closed: number;
    riskAccepted: number;
    byStatus: Record<VulnStatus, number>;
  };
  slaSummary: {
    compliancePercent: number;
    overdueCount: number;
    dueSoonCount: number;
    onTrackCount: number;
    items: Array<{
      id: string;
      code: string;
      title: string;
      severity: VulnSeverity;
      cvssScore: number;
      cvssVector: string | null;
      status: VulnStatus;
      slaDeadline: string | null;
      remainingHours: number | null;
      isOverdue: boolean;
      isDueSoon: boolean;
      commitSha: string | null;
      filePath: string | null;
      project: { id: string; code: string; name: string };
      repo: { id: string; name: string; fullName: string } | null;
      assignedTo: { id: string; fullName: string; email: string } | null;
    }>;
  };
  repositorySummary: Array<{
    repoId: string;
    name: string;
    fullName: string;
    orgName: string;
    repoKind: string;
    departmentCode: string;
    latestCommitSha: string | null;
    totalVulns: number;
    openVulns: number;
    openCritical: number;
    openHigh: number;
    openMedium: number;
    openLow: number;
    resolvedCount: number;
    gateBlocked: boolean;
  }>;
  activeGatesCount: number;
}

const SEVERITY_ORDER: Array<{
  key: VulnSeverity;
  label: string;
  barClass: string;
  slaHint: string;
}> = [
  { key: 'CRITICAL', label: 'Critical (9.0 - 10.0)', barClass: 'bg-red-600', slaHint: '3d SLA' },
  { key: 'HIGH', label: 'High (7.0 - 8.9)', barClass: 'bg-orange-500', slaHint: '7d SLA' },
  { key: 'MEDIUM', label: 'Medium (4.0 - 6.9)', barClass: 'bg-amber-500', slaHint: '30d SLA' },
  { key: 'LOW', label: 'Low (0.1 - 3.9)', barClass: 'bg-sky-500', slaHint: '90d SLA' },
  { key: 'INFO', label: 'Informational (0.0)', barClass: 'bg-slate-400', slaHint: 'Advisory' },
];

export default function CyberSecOverviewPage() {
  const [data, setData] = useState<SecOverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ status?: number; message: string } | null>(null);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<SecOverviewData>('/sec/overview');
      setData(res);
    } catch (err) {
      if (err instanceof ApiError) {
        setError({ status: err.status, message: err.message });
      } else {
        setError({ message: (err as Error).message || 'Failed to load CYBER-SEC overview' });
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  return (
    <div className="space-y-6">
      <SecWorkspaceHeader
        title="AppSec Telemetry, CVSS v3.1 Distribution & SLA Command"
        subtitle="Real-time offensive security posture, repository vulnerability exposure, and remediation SLA breach countdowns."
        actions={
          <>
            <Button variant="outline" size="sm" onClick={loadOverview} disabled={loading}>
              <RefreshCw className={cn('h-3.5 w-3.5', loading && 'animate-spin')} />
              Refresh Telemetry
            </Button>
            <Button asChild size="sm">
              <Link href="/ws/sec/vulnerabilities">
                Open Vulnerability Tracker
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
          </>
        }
      />

      {error?.status === 403 ? (
        <DepartmentAccessDenied departmentCode="CYBER-SEC" message={error.message} />
      ) : error ? (
        <div className="rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive">
          {error.message}
        </div>
      ) : loading && !data ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((n) => (
            <Card key={n} className="h-28 animate-pulse bg-muted/30" />
          ))}
        </div>
      ) : data ? (
        <>
          {/* KPI Summary Cards */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardHeader className="pb-2">
                <CardDescription className="flex items-center justify-between">
                  <span>Active Vulnerability Queue</span>
                  <ShieldAlert className="h-4 w-4 text-rose-500" />
                </CardDescription>
                <CardTitle className="text-3xl font-bold">
                  {data.lifecycleCounts.active}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">
                {data.cvssDistribution.total} total logged • Avg CVSS{' '}
                <strong className="text-foreground">
                  {data.cvssDistribution.averageScore.toFixed(1)}
                </strong>{' '}
                (Peak {data.cvssDistribution.maxScore.toFixed(1)})
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardDescription className="flex items-center justify-between">
                  <span>Department SLA Compliance</span>
                  <Clock className="h-4 w-4 text-amber-500" />
                </CardDescription>
                <CardTitle className="text-3xl font-bold">
                  {data.slaSummary.compliancePercent}%
                </CardTitle>
              </CardHeader>
              <CardContent className="flex items-center gap-2 text-xs">
                <Badge variant={data.slaSummary.overdueCount > 0 ? 'destructive' : 'success'}>
                  {data.slaSummary.overdueCount} Overdue
                </Badge>
                <span className="text-muted-foreground">
                  {data.slaSummary.dueSoonCount} due &lt; 72h
                </span>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardDescription className="flex items-center justify-between">
                  <span>Remediated &amp; Verified</span>
                  <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                </CardDescription>
                <CardTitle className="text-3xl font-bold">
                  {data.lifecycleCounts.closed}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">
                + {data.lifecycleCounts.riskAccepted} approved{' '}
                <code className="text-foreground">VULN_EXCEPTION</code> waivers
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardDescription className="flex items-center justify-between">
                  <span>Enforced CI/CD Security Gates</span>
                  <ShieldCheck className="h-4 w-4 text-primary" />
                </CardDescription>
                <CardTitle className="text-3xl font-bold">{data.activeGatesCount}</CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">
                <Link
                  href="/ws/sec/security-gates"
                  className="font-medium text-primary hover:underline"
                >
                  Manage Semgrep &amp; PR/CD policies &rarr;
                </Link>
              </CardContent>
            </Card>
          </div>

          {/* CVSS v3.1 Distribution + Repository Summary */}
          <div className="grid gap-6 lg:grid-cols-12">
            <Card className="lg:col-span-5">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Activity className="h-4 w-4 text-primary" />
                  CVSS v3.1 Severity Distribution
                </CardTitle>
                <CardDescription>
                  FIRST.org base score risk tiers &amp; corporate remediation SLA windows
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {SEVERITY_ORDER.map((tier) => {
                  const count = data.cvssDistribution.bySeverity[tier.key] ?? 0;
                  const pct =
                    data.cvssDistribution.total > 0
                      ? Math.round((count / data.cvssDistribution.total) * 100)
                      : 0;
                  return (
                    <div key={tier.key} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <div className="flex items-center gap-2">
                          <Badge className={cn('px-2 py-0 text-[10px]', severityBadgeClass(tier.key))}>
                            {tier.key}
                          </Badge>
                          <span className="font-medium text-foreground">{tier.label}</span>
                        </div>
                        <span className="font-mono text-muted-foreground">
                          <strong className="text-foreground">{count}</strong> ({pct}%) •{' '}
                          {tier.slaHint}
                        </span>
                      </div>
                      <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted">
                        <div
                          className={cn('h-full rounded-full transition-all', tier.barClass)}
                          style={{ width: `${Math.max(count > 0 ? 6 : 0, pct)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </CardContent>
            </Card>

            <Card className="lg:col-span-7">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <GitBranch className="h-4 w-4 text-primary" />
                  Per-Repository Vulnerability Exposure
                </CardTitle>
                <CardDescription>
                  Live Git repository findings mapped against active Security Gate policies
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b text-muted-foreground">
                        <th className="pb-2.5 font-medium">Repository</th>
                        <th className="pb-2.5 font-medium">HEAD SHA</th>
                        <th className="pb-2.5 text-center font-medium">Crit</th>
                        <th className="pb-2.5 text-center font-medium">High</th>
                        <th className="pb-2.5 text-center font-medium">Med/Low</th>
                        <th className="pb-2.5 text-right font-medium">Gate Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {data.repositorySummary.map((r) => (
                        <tr key={r.repoId} className="hover:bg-muted/30">
                          <td className="py-2.5 pr-3">
                            <Link
                              href={`/ws/sec/vulnerabilities?repoId=${r.repoId}`}
                              className="font-semibold text-foreground hover:text-primary hover:underline"
                            >
                              {r.fullName}
                            </Link>
                            <div className="text-[11px] text-muted-foreground">
                              {r.departmentCode} • {r.repoKind}
                            </div>
                          </td>
                          <td className="py-2.5 pr-3 font-mono text-[11px] text-muted-foreground">
                            {r.latestCommitSha ? r.latestCommitSha.slice(0, 8) : '—'}
                          </td>
                          <td className="py-2.5 text-center font-mono font-bold text-red-600 dark:text-red-400">
                            {r.openCritical}
                          </td>
                          <td className="py-2.5 text-center font-mono font-bold text-orange-600 dark:text-orange-400">
                            {r.openHigh}
                          </td>
                          <td className="py-2.5 text-center font-mono text-muted-foreground">
                            {r.openMedium + r.openLow}
                          </td>
                          <td className="py-2.5 text-right">
                            {r.gateBlocked ? (
                              <Badge variant="destructive">BLOCKED</Badge>
                            ) : (
                              <Badge variant="success">PASSING</Badge>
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

          {/* Live SLA Breach & Countdown Table */}
          <Card>
            <CardHeader>
              <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                <div>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <AlertTriangle className="h-4 w-4 text-amber-500" />
                    Live Department SLA Breach &amp; Remediation Countdown Table
                  </CardTitle>
                  <CardDescription>
                    Sorted by SLA urgency — overdue findings trigger real-time executive &amp;
                    security lead alerts
                  </CardDescription>
                </div>
                <Button asChild variant="outline" size="sm">
                  <Link href="/ws/sec/reports">Generate DMS Assessment Report</Link>
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b text-muted-foreground">
                      <th className="pb-2.5 font-medium">Code &amp; Finding</th>
                      <th className="pb-2.5 font-medium">CVSS v3.1</th>
                      <th className="pb-2.5 font-medium">Lifecycle</th>
                      <th className="pb-2.5 font-medium">Git Code Binding</th>
                      <th className="pb-2.5 font-medium">Assignee</th>
                      <th className="pb-2.5 text-right font-medium">SLA Countdown</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {data.slaSummary.items.map((item) => {
                      const sla = formatSlaCountdown(item.slaDeadline, item.status);
                      return (
                        <tr key={item.id} className="hover:bg-muted/30">
                          <td className="py-3 pr-3">
                            <Link
                              href={`/ws/sec/vulnerabilities?vulnId=${item.id}`}
                              className="font-mono font-semibold text-primary hover:underline"
                            >
                              {item.code}
                            </Link>
                            <div className="font-medium text-foreground">{item.title}</div>
                            <div className="text-[11px] text-muted-foreground">
                              {item.project.code} — {item.project.name}
                            </div>
                          </td>
                          <td className="py-3 pr-3">
                            <Badge className={severityBadgeClass(item.severity)}>
                              {item.cvssScore.toFixed(1)} • {item.severity}
                            </Badge>
                          </td>
                          <td className="py-3 pr-3">
                            <Badge className={statusBadgeClass(item.status)}>
                              {item.status.replace(/_/g, ' ')}
                            </Badge>
                          </td>
                          <td className="py-3 pr-3">
                            {item.repo ? (
                              <div>
                                <div className="font-medium text-foreground">
                                  {item.repo.fullName}
                                </div>
                                <div className="font-mono text-[11px] text-muted-foreground">
                                  {item.filePath || 'repo-root'}
                                  {item.commitSha ? ` @ ${item.commitSha.slice(0, 8)}` : ''}
                                </div>
                              </div>
                            ) : (
                              <span className="text-muted-foreground">—</span>
                            )}
                          </td>
                          <td className="py-3 pr-3 text-muted-foreground">
                            {item.assignedTo ? item.assignedTo.fullName : 'Unassigned'}
                          </td>
                          <td className="py-3 text-right">
                            <Badge className={sla.className}>{sla.label}</Badge>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </>
      ) : null}
    </div>
  );
}
