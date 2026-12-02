'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowUpRight, Briefcase, UserCheck, Users } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { CandidateStageKey, DashboardSummaryPayload } from './types';

const FUNNEL_STAGES: Array<{
  key: CandidateStageKey;
  label: string;
  barColor: string;
  pillColor: string;
}> = [
  {
    key: 'APPLIED',
    label: 'Applied',
    barColor: 'bg-slate-600 dark:bg-slate-400',
    pillColor: 'bg-slate-500/15 text-slate-700 dark:text-slate-300',
  },
  {
    key: 'SCREENING',
    label: 'Recruiter Screen',
    barColor: 'bg-sky-500',
    pillColor: 'bg-sky-500/15 text-sky-700 dark:text-sky-300',
  },
  {
    key: 'INTERVIEW',
    label: 'Technical Panel',
    barColor: 'bg-blue-600',
    pillColor: 'bg-blue-500/15 text-blue-700 dark:text-blue-300',
  },
  {
    key: 'OFFER',
    label: 'Offer Approval',
    barColor: 'bg-indigo-600',
    pillColor: 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300',
  },
  {
    key: 'HIRED',
    label: 'Hired & Onboarded',
    barColor: 'bg-emerald-600',
    pillColor: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  },
];

interface HiringFunnelWidgetProps {
  hiringFunnel: DashboardSummaryPayload['hiringFunnel'];
  canViewAts: boolean;
}

export function HiringFunnelWidget({ hiringFunnel, canViewAts }: HiringFunnelWidgetProps) {
  const activePipelineTotal = FUNNEL_STAGES.reduce(
    (sum, s) => sum + (hiringFunnel[s.key] ?? 0),
    0,
  );
  const maxStageCount = Math.max(
    1,
    ...FUNNEL_STAGES.map((s) => hiringFunnel[s.key] ?? 0),
  );

  const offerPlusHired = (hiringFunnel.OFFER ?? 0) + (hiringFunnel.HIRED ?? 0);
  const hireYield =
    hiringFunnel.totalCandidates === 0
      ? 0
      : Math.round(((hiringFunnel.HIRED ?? 0) / hiringFunnel.totalCandidates) * 100);

  return (
    <Card className="flex flex-col">
      <CardHeader className="flex flex-row items-start justify-between pb-3">
        <div>
          <div className="flex items-center gap-2">
            <CardTitle className="text-base">ATS Recruitment Funnel</CardTitle>
            <Badge variant="secondary" className="gap-1 font-mono text-[10px]">
              <Briefcase className="h-3 w-3" />
              {hiringFunnel.openJobsCount} Open Jobs
            </Badge>
          </div>
          <CardDescription>
            Candidate progression from <code className="font-mono">APPLIED → HIRED</code> with IAM onboarding conversion
          </CardDescription>
        </div>

        {canViewAts && (
          <Link
            href="/ats"
            className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline dark:text-blue-400"
          >
            Open Kanban
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        )}
      </CardHeader>

      <CardContent className="flex flex-1 flex-col justify-between space-y-5">
        {/* Funnel Bars */}
        <div className="space-y-3">
          {FUNNEL_STAGES.map((stage, idx) => {
            const count = hiringFunnel[stage.key] ?? 0;
            // Tapered visual baseline + actual volume proportion
            const visualFloor = Math.max(12, 34 - idx * 5);
            const widthPct =
              count === 0
                ? 4
                : Math.min(100, Math.max(visualFloor, Math.round((count / maxStageCount) * 100)));
            const shareOfTotal =
              hiringFunnel.totalCandidates === 0
                ? 0
                : Math.round((count / hiringFunnel.totalCandidates) * 100);

            return (
              <div key={stage.key} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-slate-100 font-mono text-[10px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      {idx + 1}
                    </span>
                    <span className="font-medium">{stage.label}</span>
                    <span className="font-mono text-[10px] text-muted-foreground">
                      ({stage.key})
                    </span>
                  </div>

                  <div className="flex items-center gap-2 font-mono">
                    <span
                      className={cn(
                        'rounded px-1.5 py-0.5 text-[11px] font-bold',
                        stage.pillColor,
                      )}
                    >
                      {count}
                    </span>
                    <span className="w-10 text-right text-[11px] text-muted-foreground">
                      {shareOfTotal}%
                    </span>
                  </div>
                </div>

                <div className="h-3 w-full overflow-hidden rounded-md bg-slate-100 dark:bg-slate-800/80">
                  <div
                    className={cn(
                      'h-full rounded-md transition-all duration-500',
                      count === 0 ? 'bg-slate-300 dark:bg-slate-700' : stage.barColor,
                    )}
                    style={{ width: `${widthPct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer Conversion Strip */}
        <div className="grid grid-cols-3 gap-2 rounded-xl border bg-slate-50/70 p-3 text-center dark:bg-slate-900/50">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              Active In-Pipe
            </p>
            <p className="mt-0.5 flex items-center justify-center gap-1 font-mono text-sm font-bold">
              <Users className="h-3.5 w-3.5 text-blue-500" />
              {activePipelineTotal}
            </p>
          </div>
          <div className="border-x">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              Offer / Hired
            </p>
            <p className="mt-0.5 flex items-center justify-center gap-1 font-mono text-sm font-bold text-emerald-600 dark:text-emerald-400">
              <UserCheck className="h-3.5 w-3.5" />
              {offerPlusHired} ({hireYield}%)
            </p>
          </div>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              Rejected / Archived
            </p>
            <p className="mt-0.5 font-mono text-sm font-bold text-rose-600 dark:text-rose-400">
              {hiringFunnel.REJECTED ?? 0}
            </p>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
