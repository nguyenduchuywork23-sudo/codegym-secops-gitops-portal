'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  AlertCircle,
  ArrowUpRight,
  Building2,
  CheckCircle2,
  CheckSquare,
  Gauge,
  GitBranch,
  Loader2,
  Lock,
  RefreshCw,
  Rocket,
  Server,
  ShieldAlert,
  ShieldCheck,
  Users,
  Workflow,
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
import { useAuth } from '@/context/auth-context';
import { ApiError, apiFetch } from '@/lib/api-client';
import { cn } from '@/lib/utils';

interface ExecCockpitPayload {
  generatedAt: string;
  kpis: {
    slaCompliancePercent: number;
    openVulnsCount: number;
    overdueVulnsCount: number;
    pipelinePassRatePercent: number;
    deploymentsLast30Days: number;
    pendingApprovalsCount: number;
    managedSystemsCount: number;
    syncedSystemsCount: number;
    candidatesCount: number;
    activeRequisitionsCount: number;
    totalDocumentsCount: number;
  };
  slaAndRisk: {
    slaCompliancePercent: number;
    totalVulns: number;
    openVulnsCount: number;
    overdueCount: number;
    dueSoonCount: number;
    withinSlaCount: number;
    closedCount: number;
    riskAcceptedCount: number;
    bySeverity: Record<string, number>;
    openBySeverity: Record<string, number>;
    overdueItems: Array<{
      id: string;
      code: string;
      title: string;
      severity: string;
      cvssScore: number;
      status: string;
      slaDeadline: string;
      repoFullName?: string | null;
    }>;
  };
  cicdAndDeployments: {
    totalPipelines: number;
    passedPipelines: number;
    failedPipelines: number;
    passRatePercent: number;
    avgDurationSeconds: number;
    totalDeployments: number;
    succeededDeployments: number;
    pendingDeployments: number;
    rolledBackDeployments: number;
    deploymentsLast7Days: number;
    deploymentsLast30Days: number;
    recentPipelines: Array<{
      id: string;
      code: string;
      branch: string;
      commitSha: string;
      status: string;
      durationSeconds?: number | null;
      repo?: { fullName: string } | null;
    }>;
  };
  hiringFunnel: {
    totalRequisitions: number;
    activeRequisitionsCount: number;
    totalHeadcountRequested: number;
    totalHeadcountFilled: number;
    openJobsCount: number;
    totalCandidates: number;
    onboardedCount: number;
    stages: Record<string, number>;
  };
  systemsHealth: {
    totalSystems: number;
    syncedCount: number;
    outOfSyncCount: number;
    healthyCount: number;
    degradedCount: number;
    systems: Array<{
      id: string;
      code: string;
      name: string;
      environment: string;
      syncStatus: string;
      healthStatus: string;
      liveCommitSha: string;
      desiredCommitSha: string;
    }>;
  };
  approvalsSummary: {
    totalCount: number;
    pendingCount: number;
    approvedCount: number;
    rejectedCount: number;
    pendingByEntityType: Record<string, number>;
    recentPending: Array<{
      id: string;
      entityType: string;
      title?: string | null;
      currentStep: number;
      totalSteps: number;
      requester?: { fullName: string } | null;
    }>;
  };
  departmentMatrix: Array<{
    id: string;
    code: string;
    name: string;
    slug: string;
    workspacePath: string;
    giteaOrgName: string;
    headUser?: { fullName: string; email: string } | null;
    membersCount: number;
    repositoriesCount: number;
    pipelinesCount: number;
    managedSystemsCount: number;
    requisitionsCount: number;
    pendingApprovalsCount: number;
    openVulnsCount: number;
    posture: 'HEALTHY' | 'ATTENTION' | 'AT_RISK';
  }>;
}

function getDeptEntryHref(slug: string): string {
  switch (slug) {
    case 'exec':
      return '/ws/exec/cockpit';
    case 'eng':
      return '/ws/eng/repos';
    case 'sec':
      return '/ws/sec/overview';
    case 'infra':
      return '/ws/infra/systems';
    case 'qa':
      return '/ws/qa/releases';
    case 'people':
      return '/ws/people/requisitions';
    default:
      return `/ws/${slug}`;
  }
}

export default function ExecutiveGrcCockpitPage() {
  const { user } = useAuth();
  const [data, setData] = useState<ExecCockpitPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [forbiddenMsg, setForbiddenMsg] = useState<string | null>(null);

  const loadCockpit = useCallback(async () => {
    setLoading(true);
    setForbiddenMsg(null);
    try {
      const res = await apiFetch<ExecCockpitPayload>('/exec/cockpit');
      setData(res);
    } catch (err: any) {
      if (err instanceof ApiError && err.status === 403) {
        setForbiddenMsg(
          err.message ||
            'Access restricted to EXEC-GRC department members, EXEC_AUDITOR, and Enterprise Administrators.',
        );
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCockpit();
  }, [loadCockpit]);

  if (!user) return null;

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

  const kpis = data?.kpis;
  const sla = data?.slaAndRisk;
  const cicd = data?.cicdAndDeployments;
  const hiring = data?.hiringFunnel;
  const approvals = data?.approvalsSummary;

  const severities: Array<{ key: string; color: string }> = [
    { key: 'CRITICAL', color: 'bg-rose-600' },
    { key: 'HIGH', color: 'bg-orange-500' },
    { key: 'MEDIUM', color: 'bg-amber-500' },
    { key: 'LOW', color: 'bg-sky-500' },
    { key: 'INFO', color: 'bg-slate-400' },
  ];

  const funnelStages = [
    { key: 'APPLIED', label: 'Applied' },
    { key: 'SCREENING', label: 'Screening' },
    { key: 'INTERVIEW', label: 'Interview' },
    { key: 'OFFER', label: 'Offer Stage' },
    { key: 'HIRED', label: 'Hired / Onboarded' },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge className="bg-blue-600 font-mono text-xs text-white">EXEC-GRC</Badge>
            <h1 className="text-2xl font-bold tracking-tight">
              Executive Governance, Risk & Compliance Cockpit
            </h1>
            {user.totpEnabled && (
              <Badge variant="success" className="gap-1 text-[11px]">
                <ShieldCheck className="h-3 w-3" />
                2FA Verified
              </Badge>
            )}
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Consolidated enterprise KPIs across all 6 Corporate Departments: SLA posture, CI/CD & GitOps sync health, polymorphic approvals, and talent funnel.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => void loadCockpit()}
            disabled={loading}
          >
            <RefreshCw className={cn('h-4 w-4', loading && 'animate-spin')} />
            Refresh Telemetry
          </Button>
        </div>
      </div>

      {/* Top 6 Enterprise KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-muted-foreground">SLA Compliance</p>
              <Gauge className="h-4 w-4 text-emerald-500" />
            </div>
            <p className="mt-2 font-mono text-2xl font-extrabold">
              {loading && !data ? '—' : `${kpis?.slaCompliancePercent ?? 100}%`}
            </p>
            <p className="mt-1 text-[11px] text-muted-foreground">
              {kpis?.overdueVulnsCount ?? 0} overdue • {kpis?.openVulnsCount ?? 0} open vulns
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-muted-foreground">CI Pass Rate</p>
              <Workflow className="h-4 w-4 text-indigo-500" />
            </div>
            <p className="mt-2 font-mono text-2xl font-extrabold">
              {loading && !data ? '—' : `${kpis?.pipelinePassRatePercent ?? 100}%`}
            </p>
            <p className="mt-1 text-[11px] text-muted-foreground">
              {cicd?.passedPipelines ?? 0}/{cicd?.totalPipelines ?? 0} pipelines green
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-muted-foreground">CD Deployments (30d)</p>
              <Rocket className="h-4 w-4 text-sky-500" />
            </div>
            <p className="mt-2 font-mono text-2xl font-extrabold">
              {loading && !data ? '—' : kpis?.deploymentsLast30Days ?? 0}
            </p>
            <p className="mt-1 text-[11px] text-muted-foreground">
              {cicd?.pendingDeployments ?? 0} gated • {cicd?.rolledBackDeployments ?? 0} rollbacks
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-muted-foreground">GitOps Systems</p>
              <Server className="h-4 w-4 text-emerald-500" />
            </div>
            <p className="mt-2 font-mono text-2xl font-extrabold">
              {loading && !data
                ? '—'
                : `${kpis?.syncedSystemsCount ?? 0}/${kpis?.managedSystemsCount ?? 0}`}
            </p>
            <p className="mt-1 text-[11px] text-muted-foreground">
              Synced production clusters
            </p>
          </CardContent>
        </Card>

        <Link href="/ws/exec/approvals">
          <Card className="h-full transition hover:border-blue-500/50">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-muted-foreground">Pending Approvals</p>
                <CheckSquare className="h-4 w-4 text-amber-500" />
              </div>
              <p className="mt-2 font-mono text-2xl font-extrabold text-amber-600 dark:text-amber-400">
                {loading && !data ? '—' : kpis?.pendingApprovalsCount ?? 0}
              </p>
              <p className="mt-1 text-[11px] text-muted-foreground">
                4 polymorphic workflows →
              </p>
            </CardContent>
          </Card>
        </Link>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-muted-foreground">Talent Pipeline</p>
              <Users className="h-4 w-4 text-purple-500" />
            </div>
            <p className="mt-2 font-mono text-2xl font-extrabold">
              {loading && !data ? '—' : kpis?.candidatesCount ?? 0}
            </p>
            <p className="mt-1 text-[11px] text-muted-foreground">
              {kpis?.activeRequisitionsCount ?? 0} active requisitions
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Row 2: SLA & CVSS Risk Summary + Polymorphic Approval Breakdown */}
      <div className="grid gap-6 xl:grid-cols-12">
        <Card className="xl:col-span-7">
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <div>
              <CardTitle className="text-base">
                CVSS v3.1 Risk Distribution & SLA Compliance Gauge
              </CardTitle>
              <CardDescription>
                Real-time vulnerability exposure across repositories & overdue remediation alerts.
              </CardDescription>
            </div>
            <Link
              href="/ws/sec/vulnerabilities"
              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline dark:text-blue-400"
            >
              CYBER-SEC
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </CardHeader>

          <CardContent className="space-y-4">
            {/* SLA Progress Bar */}
            <div className="rounded-xl border bg-muted/20 p-3.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold">Enterprise Remediation SLA Posture</span>
                <span className="font-mono font-bold">
                  {sla?.slaCompliancePercent ?? 100}% Within SLA
                </span>
              </div>
              <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                <div
                  className={cn(
                    'h-full rounded-full transition-all',
                    (sla?.overdueCount ?? 0) > 0 ? 'bg-amber-500' : 'bg-emerald-500',
                  )}
                  style={{ width: `${Math.max(8, sla?.slaCompliancePercent ?? 100)}%` }}
                />
              </div>
              <div className="mt-2 flex flex-wrap gap-4 text-[11px] text-muted-foreground">
                <span>Overdue: {sla?.overdueCount ?? 0}</span>
                <span>Due ≤72h: {sla?.dueSoonCount ?? 0}</span>
                <span>Closed: {sla?.closedCount ?? 0}</span>
                <span>Risk Accepted: {sla?.riskAcceptedCount ?? 0}</span>
              </div>
            </div>

            {/* Severity Breakdown */}
            <div className="grid grid-cols-5 gap-2">
              {severities.map((sev) => (
                <div key={sev.key} className="rounded-lg border p-2.5 text-center">
                  <div className="flex items-center justify-center gap-1.5">
                    <span className={cn('h-2 w-2 rounded-full', sev.color)} />
                    <span className="font-mono text-[10px] font-semibold">{sev.key}</span>
                  </div>
                  <p className="mt-1 font-mono text-lg font-bold">
                    {sla?.openBySeverity?.[sev.key] ?? 0}
                  </p>
                  <p className="text-[10px] text-muted-foreground">open</p>
                </div>
              ))}
            </div>

            {/* Overdue Items */}
            {(sla?.overdueItems?.length ?? 0) > 0 && (
              <div className="space-y-1.5">
                <p className="text-xs font-semibold text-rose-600 dark:text-rose-400">
                  SLA Breached Findings Requiring Escalation
                </p>
                {sla!.overdueItems.map((v) => (
                  <div
                    key={v.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-rose-500/30 bg-rose-500/5 px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <span className="font-mono font-bold text-rose-600 dark:text-rose-400">
                        {v.code}
                      </span>{' '}
                      <span className="font-medium">{v.title}</span>
                      {v.repoFullName && (
                        <span className="ml-2 font-mono text-[11px] text-muted-foreground">
                          ({v.repoFullName})
                        </span>
                      )}
                    </div>
                    <Badge variant="destructive" className="shrink-0 font-mono text-[10px]">
                      CVSS {v.cvssScore}
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Polymorphic Pending Approvals Breakdown */}
        <Card className="xl:col-span-5">
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <div>
              <CardTitle className="text-base">Polymorphic Approval Queue</CardTitle>
              <CardDescription>
                Pending decisions across `OFFER`, `DOCUMENT`, `VULN_EXCEPTION`, and `DEPLOYMENT`.
              </CardDescription>
            </div>
            <Link
              href="/ws/exec/approvals"
              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline dark:text-blue-400"
            >
              Open Inbox
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </CardHeader>

          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 gap-2.5">
              {(['DEPLOYMENT', 'VULN_EXCEPTION', 'OFFER', 'DOCUMENT'] as const).map((et) => (
                <div key={et} className="rounded-lg border bg-muted/20 p-3">
                  <p className="font-mono text-[10px] font-semibold text-muted-foreground">
                    {et}
                  </p>
                  <p className="mt-1 font-mono text-xl font-bold">
                    {approvals?.pendingByEntityType?.[et] ?? 0}
                  </p>
                  <p className="text-[10px] text-muted-foreground">pending sign-off</p>
                </div>
              ))}
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Active Multi-Step Requests
              </p>
              {(approvals?.recentPending ?? []).length === 0 ? (
                <p className="rounded-lg border border-dashed py-6 text-center text-xs text-muted-foreground">
                  All approval queues clear.
                </p>
              ) : (
                approvals!.recentPending.slice(0, 4).map((req) => (
                  <Link
                    key={req.id}
                    href="/ws/exec/approvals"
                    className="flex items-center justify-between gap-2 rounded-lg border p-2.5 text-xs transition hover:bg-muted/40"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <Badge variant="outline" className="font-mono text-[10px]">
                          {req.entityType}
                        </Badge>
                        <span className="truncate font-semibold">
                          {req.title || req.entityType}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-muted-foreground">
                        Requester: {req.requester?.fullName ?? 'System'}
                      </p>
                    </div>
                    <Badge variant="warning" className="shrink-0 font-mono text-[10px]">
                      Step {req.currentStep}/{req.totalSteps}
                    </Badge>
                  </Link>
                ))
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Row 3: CI/CD & GitOps Systems + Hiring Funnel */}
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-6">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">
              CI/CD Pipeline Runs & Managed System Sync
            </CardTitle>
            <CardDescription>
              Recent `LINT_BUILD → UNIT_TEST → SECURITY_SCAN` runs and production cluster SHA alignment.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              {(data?.systemsHealth.systems ?? []).map((sys) => (
                <div
                  key={sys.id}
                  className="flex items-center justify-between gap-2 rounded-lg border p-2.5 text-xs"
                >
                  <div>
                    <div className="font-semibold">
                      {sys.name}{' '}
                      <span className="font-mono text-[11px] text-muted-foreground">
                        ({sys.code})
                      </span>
                    </div>
                    <div className="font-mono text-[11px] text-muted-foreground">
                      live: {sys.liveCommitSha.slice(0, 8)} → desired:{' '}
                      {sys.desiredCommitSha.slice(0, 8)}
                    </div>
                  </div>
                  <Badge
                    variant={sys.syncStatus === 'SYNCED' ? 'success' : 'warning'}
                    className="font-mono text-[10px]"
                  >
                    {sys.syncStatus}
                  </Badge>
                </div>
              ))}
            </div>

            <div className="space-y-1.5 border-t pt-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Recent CI Pipelines
              </p>
              {(cicd?.recentPipelines ?? []).slice(0, 3).map((pipe) => (
                <div
                  key={pipe.id}
                  className="flex items-center justify-between text-xs py-1.5"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <GitBranch className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                    <span className="font-mono font-medium">{pipe.code}</span>
                    <span className="truncate text-muted-foreground">
                      {pipe.repo?.fullName} ({pipe.branch})
                    </span>
                  </div>
                  <Badge
                    variant={pipe.status === 'SUCCESS' ? 'success' : 'destructive'}
                    className="font-mono text-[10px]"
                  >
                    {pipe.status}
                  </Badge>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-6">
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <div>
              <CardTitle className="text-base">
                Corporate Headcount & ATS Hiring Funnel
              </CardTitle>
              <CardDescription>
                {hiring?.totalHeadcountFilled ?? 0}/{hiring?.totalHeadcountRequested ?? 0} headcount filled •{' '}
                {hiring?.openJobsCount ?? 0} open jobs • {hiring?.onboardedCount ?? 0} onboarded to IAM & Gitea
              </CardDescription>
            </div>
            <Link
              href="/ws/people/ats"
              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline dark:text-blue-400"
            >
              PEOPLE-OPS
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </CardHeader>
          <CardContent className="space-y-3">
            {funnelStages.map((st) => {
              const count =
                st.key === 'OFFER'
                  ? (hiring?.stages?.OFFER ?? 0) +
                    (hiring?.stages?.OFFERED ?? 0) +
                    (hiring?.stages?.OFFER_PENDING ?? 0)
                  : hiring?.stages?.[st.key] ?? 0;
              const pct =
                (hiring?.totalCandidates ?? 0) > 0
                  ? Math.round((count / hiring!.totalCandidates) * 100)
                  : 0;
              return (
                <div key={st.key} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium">{st.label}</span>
                    <span className="font-mono font-semibold">
                      {count} ({pct}%)
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-blue-600"
                      style={{ width: `${Math.max(count > 0 ? 10 : 0, pct)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      </div>

      {/* Row 4: 6-Department Corporate Health Matrix */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <Building2 className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                6-Department Operational & Governance Health Matrix
              </CardTitle>
              <CardDescription>
                Cross-organization posture across Engineering, AppSec, Infra/GitOps, QA Release, People Ops, and Executive GRC.
              </CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" asChild>
                <Link href="/ws/exec/iam-matrix">IAM & ACL Matrix</Link>
              </Button>
              <Button variant="outline" size="sm" asChild>
                <Link href="/ws/exec/audit-logs">Immutable Audit Trail</Link>
              </Button>
            </div>
          </div>
        </CardHeader>

        <CardContent>
          {loading && !data ? (
            <div className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Aggregating 6-department governance matrix...
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b text-[11px] uppercase tracking-wider text-muted-foreground">
                  <tr>
                    <th className="py-2.5 pr-4">Department</th>
                    <th className="py-2.5 pr-4">Gitea Org</th>
                    <th className="py-2.5 pr-4">Department Lead</th>
                    <th className="py-2.5 pr-4">Members</th>
                    <th className="py-2.5 pr-4">Repos / Systems</th>
                    <th className="py-2.5 pr-4">Open Risks / Approvals</th>
                    <th className="py-2.5 pr-4">Posture</th>
                    <th className="py-2.5 text-right">Workspace</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {(data?.departmentMatrix ?? []).map((dept) => (
                    <tr key={dept.id} className="hover:bg-muted/30">
                      <td className="py-3 pr-4">
                        <div className="font-mono font-bold">{dept.code}</div>
                        <div className="text-[11px] text-muted-foreground">{dept.name}</div>
                      </td>
                      <td className="whitespace-nowrap py-3 pr-4 font-mono text-[11px]">
                        @{dept.giteaOrgName}
                      </td>
                      <td className="whitespace-nowrap py-3 pr-4">
                        {dept.headUser?.fullName ?? '—'}
                      </td>
                      <td className="whitespace-nowrap py-3 pr-4 font-mono">
                        {dept.membersCount}
                      </td>
                      <td className="whitespace-nowrap py-3 pr-4 font-mono">
                        {dept.repositoriesCount} repos • {dept.managedSystemsCount} sys
                      </td>
                      <td className="whitespace-nowrap py-3 pr-4 font-mono">
                        {dept.openVulnsCount} vulns • {dept.pendingApprovalsCount} approvals
                      </td>
                      <td className="whitespace-nowrap py-3 pr-4">
                        <Badge
                          variant={
                            dept.posture === 'HEALTHY'
                              ? 'success'
                              : dept.posture === 'ATTENTION'
                                ? 'warning'
                                : 'destructive'
                          }
                          className="gap-1 font-mono text-[10px]"
                        >
                          {dept.posture === 'HEALTHY' ? (
                            <CheckCircle2 className="h-3 w-3" />
                          ) : dept.posture === 'ATTENTION' ? (
                            <Activity className="h-3 w-3" />
                          ) : (
                            <ShieldAlert className="h-3 w-3" />
                          )}
                          {dept.posture}
                        </Badge>
                      </td>
                      <td className="whitespace-nowrap py-3 text-right">
                        <Link
                          href={getDeptEntryHref(dept.slug)}
                          className="inline-flex items-center gap-1 font-semibold text-blue-600 hover:underline dark:text-blue-400"
                        >
                          Open
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
