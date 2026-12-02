'use client';

import React from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  ShieldAlert,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { DashboardSummaryPayload, SlaFindingItem, VulnSeverityKey } from './types';

const SEVERITY_META: Array<{
  key: VulnSeverityKey;
  label: string;
  barClass: string;
  badgeClass: string;
  slaHint: string;
}> = [
  {
    key: 'CRITICAL',
    label: 'Critical',
    barClass: 'bg-rose-600',
    badgeClass: 'border-rose-500/40 bg-rose-500/15 text-rose-700 dark:text-rose-300',
    slaHint: '72h SLA',
  },
  {
    key: 'HIGH',
    label: 'High',
    barClass: 'bg-orange-500',
    badgeClass: 'border-orange-500/40 bg-orange-500/15 text-orange-700 dark:text-orange-300',
    slaHint: '7d SLA',
  },
  {
    key: 'MEDIUM',
    label: 'Medium',
    barClass: 'bg-amber-500',
    badgeClass: 'border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300',
    slaHint: '30d SLA',
  },
  {
    key: 'LOW',
    label: 'Low',
    barClass: 'bg-sky-500',
    badgeClass: 'border-sky-500/40 bg-sky-500/15 text-sky-700 dark:text-sky-300',
    slaHint: '90d SLA',
  },
  {
    key: 'INFO',
    label: 'Informational',
    barClass: 'bg-slate-400',
    badgeClass: 'border-slate-500/30 bg-slate-500/15 text-slate-700 dark:text-slate-300',
    slaHint: 'Advisory',
  },
];

function formatDurationHours(hours: number): string {
  if (hours >= 48) {
    const days = Math.floor(hours / 24);
    const remHours = Math.round(hours % 24);
    return remHours > 0 ? `${days}d ${remHours}h` : `${days}d`;
  }
  return `${Math.max(1, Math.round(hours))}h`;
}

interface SlaSeverityChartsProps {
  slaSummary: DashboardSummaryPayload['slaSummary'];
  canViewVulns: boolean;
}

export function SlaSeverityCharts({ slaSummary, canViewVulns }: SlaSeverityChartsProps) {
  const totalActive = slaSummary.totalActiveCount;
  const complianceRate =
    totalActive === 0
      ? 100
      : Math.round(((totalActive - slaSummary.overdueCount) / totalActive) * 100);

  // SVG Donut math (r = 52 -> circumference = 2 * pi * 52 = 326.7256)
  const radius = 52;
  const circumference = 2 * Math.PI * radius;

  const segments = [
    {
      label: 'Overdue Breach',
      count: slaSummary.overdueCount,
      stroke: '#e11d48', // rose-600
      dot: 'bg-rose-600',
    },
    {
      label: 'Due Soon (≤72h)',
      count: slaSummary.dueSoonCount,
      stroke: '#f59e0b', // amber-500
      dot: 'bg-amber-500',
    },
    {
      label: 'On Track',
      count: slaSummary.onTrackCount,
      stroke: '#10b981', // emerald-500
      dot: 'bg-emerald-500',
    },
  ];

  let cumulativeFraction = 0;
  const computedArcs = segments.map((seg) => {
    const fraction = totalActive > 0 ? seg.count / totalActive : seg.label === 'On Track' ? 1 : 0;
    const dashLength = fraction * circumference;
    const dashOffset = -cumulativeFraction * circumference;
    cumulativeFraction += fraction;
    return { ...seg, fraction, dashLength, dashOffset };
  });

  const maxSeverityCount = Math.max(
    1,
    ...SEVERITY_META.map((m) => slaSummary.bySeverity[m.key] ?? 0),
  );

  const combinedFindings: Array<{ item: SlaFindingItem; isOverdue: boolean }> = [
    ...slaSummary.overdueItems.map((item) => ({ item, isOverdue: true })),
    ...slaSummary.upcomingItems.map((item) => ({ item, isOverdue: false })),
  ].slice(0, 6);

  return (
    <Card className="flex flex-col">
      <CardHeader className="flex flex-row items-start justify-between pb-3">
        <div>
          <div className="flex items-center gap-2">
            <CardTitle className="text-base">
              Vulnerability Posture & SLA Compliance Telemetry
            </CardTitle>
            {slaSummary.overdueCount > 0 ? (
              <Badge variant="destructive" className="gap-1 text-[10px]">
                <AlertTriangle className="h-3 w-3" />
                {slaSummary.overdueCount} SLA Overdue
              </Badge>
            ) : (
              <Badge variant="success" className="gap-1 text-[10px]">
                <CheckCircle2 className="h-3 w-3" />
                Zero Breaches
              </Badge>
            )}
          </div>
          <CardDescription>
            Live severity exposure across active findings, SLA countdown health, and remediation velocity
          </CardDescription>
        </div>

        {canViewVulns && (
          <Link
            href="/vulns"
            className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline dark:text-blue-400"
          >
            Vuln Tracker
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        )}
      </CardHeader>

      <CardContent className="space-y-6">
        <div className="grid gap-6 md:grid-cols-12">
          {/* SVG Donut Chart */}
          <div className="flex flex-col items-center justify-center rounded-xl border bg-slate-50/60 p-4 dark:bg-slate-900/40 md:col-span-5">
            <div className="relative flex items-center justify-center">
              <svg width="144" height="144" viewBox="0 0 144 144" className="-rotate-90">
                <circle
                  cx="72"
                  cy="72"
                  r={radius}
                  fill="transparent"
                  stroke="currentColor"
                  strokeWidth="16"
                  className="text-slate-200 dark:text-slate-800"
                />
                {computedArcs.map((arc) =>
                  arc.dashLength > 0 ? (
                    <circle
                      key={arc.label}
                      cx="72"
                      cy="72"
                      r={radius}
                      fill="transparent"
                      stroke={arc.stroke}
                      strokeWidth="16"
                      strokeDasharray={`${arc.dashLength} ${circumference}`}
                      strokeDashoffset={arc.dashOffset}
                      strokeLinecap="butt"
                      className="transition-all duration-500"
                    />
                  ) : null,
                )}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-2xl font-extrabold tracking-tight">
                  {complianceRate}%
                </span>
                <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Within SLA
                </span>
              </div>
            </div>

            <div className="mt-3 w-full space-y-1.5 text-xs">
              {segments.map((seg) => (
                <div key={seg.label} className="flex items-center justify-between">
                  <span className="flex items-center gap-2 text-muted-foreground">
                    <span className={cn('h-2.5 w-2.5 rounded-full', seg.dot)} />
                    {seg.label}
                  </span>
                  <span className="font-mono font-semibold">{seg.count}</span>
                </div>
              ))}
              <div className="flex items-center justify-between border-t pt-1.5 text-[11px] text-muted-foreground">
                <span>Closed / Risk Accepted</span>
                <span className="font-mono font-semibold">
                  {slaSummary.resolvedCount} / {slaSummary.riskAcceptedCount}
                </span>
              </div>
            </div>
          </div>

          {/* Severity Distribution Bar Chart */}
          <div className="flex flex-col justify-between space-y-3 md:col-span-7">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Active Severity Distribution ({totalActive} Findings)
              </p>
              <span className="text-[11px] text-muted-foreground">CVSS v3.1 Scoped</span>
            </div>

            <div className="space-y-3">
              {SEVERITY_META.map((sev) => {
                const count = slaSummary.bySeverity[sev.key] ?? 0;
                const widthPct = totalActive === 0 ? 0 : Math.max(count > 0 ? 8 : 0, Math.round((count / maxSeverityCount) * 100));
                const sharePct = totalActive === 0 ? 0 : Math.round((count / totalActive) * 100);

                return (
                  <div key={sev.key} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2">
                        <span
                          className={cn(
                            'inline-flex w-24 justify-center rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold',
                            sev.badgeClass,
                          )}
                        >
                          {sev.key}
                        </span>
                        <span className="text-[11px] text-muted-foreground">{sev.slaHint}</span>
                      </div>
                      <div className="font-mono text-xs">
                        <span className="font-bold">{count}</span>
                        <span className="ml-1 text-[11px] text-muted-foreground">({sharePct}%)</span>
                      </div>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                      <div
                        className={cn('h-full rounded-full transition-all duration-500', sev.barClass)}
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Overdue & Upcoming SLA Alert List */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              {slaSummary.overdueItems.length > 0
                ? 'Priority SLA Breaches & Upcoming Deadlines'
                : 'Active SLA Watchlist (Project-Scoped)'}
            </p>
            <span className="text-[11px] text-muted-foreground">
              Sorted by earliest deadline
            </span>
          </div>

          {!canViewVulns ? (
            <div className="rounded-lg border border-dashed p-4 text-xs text-muted-foreground">
              Detailed vulnerability records are restricted to roles with <code className="font-mono">vuln:read</code> and active Project ACLs.
            </div>
          ) : combinedFindings.length === 0 ? (
            <div className="flex items-center gap-2 rounded-lg border border-emerald-500/25 bg-emerald-500/10 p-3.5 text-xs text-emerald-800 dark:text-emerald-300">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              No active SLA-tracked vulnerabilities require immediate escalation across your accessible projects.
            </div>
          ) : (
            <div className="divide-y rounded-lg border">
              {combinedFindings.map(({ item, isOverdue }) => {
                const sevMeta =
                  SEVERITY_META.find((s) => s.key === item.severity) ?? SEVERITY_META[2];
                const isDueSoon = !isOverdue && item.hoursRemaining <= 72;

                return (
                  <div
                    key={item.id}
                    className={cn(
                      'flex flex-col gap-2 px-3.5 py-2.5 text-xs sm:flex-row sm:items-center sm:justify-between',
                      isOverdue && 'bg-rose-500/[0.06]',
                      isDueSoon && 'bg-amber-500/[0.05]',
                    )}
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={cn(
                            'rounded border px-1.5 py-0.2 font-mono text-[10px] font-bold',
                            sevMeta.badgeClass,
                          )}
                        >
                          {item.severity} • {item.cvssScore.toFixed(1)}
                        </span>
                        <span className="font-mono text-[11px] font-semibold text-muted-foreground">
                          {item.code}
                        </span>
                        <span className="truncate font-medium text-slate-900 dark:text-slate-100">
                          {item.title}
                        </span>
                      </div>
                      <p className="text-[11px] text-muted-foreground">
                        Project: <span className="font-mono">{item.project.code}</span> ({item.project.name})
                        {item.assignedTo ? ` • Assignee: ${item.assignedTo.fullName}` : ''}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      {isOverdue ? (
                        <span className="inline-flex items-center gap-1 rounded-md border border-rose-500/40 bg-rose-500/15 px-2 py-1 font-mono text-[11px] font-bold text-rose-700 dark:text-rose-300">
                          <ShieldAlert className="h-3 w-3" />
                          OVERDUE {formatDurationHours(item.hoursOverdue)}
                        </span>
                      ) : (
                        <span
                          className={cn(
                            'inline-flex items-center gap-1 rounded-md border px-2 py-1 font-mono text-[11px] font-semibold',
                            isDueSoon
                              ? 'border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                              : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
                          )}
                        >
                          <Clock className="h-3 w-3" />
                          {formatDurationHours(item.hoursRemaining)} left
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
