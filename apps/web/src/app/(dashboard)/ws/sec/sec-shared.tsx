'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Lock, Shield } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

export type VulnSeverity = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' | 'INFO';

export type VulnStatus =
  | 'DRAFT'
  | 'OPEN'
  | 'IN_PROGRESS'
  | 'READY_FOR_RETEST'
  | 'CLOSED'
  | 'RISK_ACCEPTED';

export type CvssAV = 'N' | 'A' | 'L' | 'P';
export type CvssAC = 'L' | 'H';
export type CvssPR = 'N' | 'L' | 'H';
export type CvssUI = 'N' | 'R';
export type CvssS = 'U' | 'C';
export type CvssCIA = 'N' | 'L' | 'H';

export interface CvssMetricState {
  AV: CvssAV;
  AC: CvssAC;
  PR: CvssPR;
  UI: CvssUI;
  S: CvssS;
  C: CvssCIA;
  I: CvssCIA;
  A: CvssCIA;
}

const AV_W: Record<CvssAV, number> = { N: 0.85, A: 0.62, L: 0.55, P: 0.2 };
const AC_W: Record<CvssAC, number> = { L: 0.77, H: 0.44 };
const PR_U_W: Record<CvssPR, number> = { N: 0.85, L: 0.62, H: 0.27 };
const PR_C_W: Record<CvssPR, number> = { N: 0.85, L: 0.68, H: 0.5 };
const UI_W: Record<CvssUI, number> = { N: 0.85, R: 0.62 };
const CIA_W: Record<CvssCIA, number> = { H: 0.56, L: 0.22, N: 0 };

function roundup31(val: number): number {
  const intInput = Math.round(val * 100000);
  if (intInput % 10000 === 0) return intInput / 100000;
  return (Math.floor(intInput / 10000) + 1) / 10;
}

export function severityFromCvssScore(score: number): VulnSeverity {
  if (score >= 9.0) return 'CRITICAL';
  if (score >= 7.0) return 'HIGH';
  if (score >= 4.0) return 'MEDIUM';
  if (score > 0) return 'LOW';
  return 'INFO';
}

export function parseCvssVectorSafe(vector?: string | null): CvssMetricState {
  if (!vector) {
    return { AV: 'N', AC: 'L', PR: 'L', UI: 'N', S: 'U', C: 'H', I: 'L', A: 'N' };
  }
  const map: Record<string, string> = {};
  for (const part of vector.trim().toUpperCase().split('/').slice(1)) {
    const [k, v] = part.split(':');
    if (k && v) map[k] = v;
  }
  return {
    AV: (map.AV in AV_W ? map.AV : 'N') as CvssAV,
    AC: (map.AC in AC_W ? map.AC : 'L') as CvssAC,
    PR: (map.PR in PR_U_W ? map.PR : 'L') as CvssPR,
    UI: (map.UI in UI_W ? map.UI : 'N') as CvssUI,
    S: map.S === 'C' ? 'C' : 'U',
    C: (map.C in CIA_W ? map.C : 'H') as CvssCIA,
    I: (map.I in CIA_W ? map.I : 'L') as CvssCIA,
    A: (map.A in CIA_W ? map.A : 'N') as CvssCIA,
  };
}

export function computeCvss31(m: CvssMetricState) {
  const av = AV_W[m.AV];
  const ac = AC_W[m.AC];
  const pr = m.S === 'C' ? PR_C_W[m.PR] : PR_U_W[m.PR];
  const ui = UI_W[m.UI];
  const iss = 1 - (1 - CIA_W[m.C]) * (1 - CIA_W[m.I]) * (1 - CIA_W[m.A]);
  const impact =
    m.S === 'U' ? 6.42 * iss : 7.52 * (iss - 0.029) - 3.25 * Math.pow(iss - 0.02, 15);
  const exploitability = 8.22 * av * ac * pr * ui;

  let score = 0;
  if (impact > 0) {
    score =
      m.S === 'U'
        ? roundup31(Math.min(impact + exploitability, 10))
        : roundup31(Math.min(1.08 * (impact + exploitability), 10));
  }
  const severity = severityFromCvssScore(score);
  const slaDays =
    severity === 'CRITICAL'
      ? 3
      : severity === 'HIGH'
        ? 7
        : severity === 'MEDIUM'
          ? 30
          : severity === 'LOW'
            ? 90
            : null;

  return {
    vector: `CVSS:3.1/AV:${m.AV}/AC:${m.AC}/PR:${m.PR}/UI:${m.UI}/S:${m.S}/C:${m.C}/I:${m.I}/A:${m.A}`,
    score,
    severity,
    impactSubScore: Math.max(0, Number(impact.toFixed(1))),
    exploitabilitySubScore: Number(exploitability.toFixed(1)),
    slaDays,
  };
}

export function severityBadgeClass(severity: VulnSeverity): string {
  switch (severity) {
    case 'CRITICAL':
      return 'border-red-600/40 bg-red-600/15 text-red-700 dark:text-red-300';
    case 'HIGH':
      return 'border-orange-500/40 bg-orange-500/15 text-orange-700 dark:text-orange-300';
    case 'MEDIUM':
      return 'border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300';
    case 'LOW':
      return 'border-sky-500/40 bg-sky-500/15 text-sky-700 dark:text-sky-300';
    case 'INFO':
    default:
      return 'border-slate-400/40 bg-slate-500/10 text-slate-700 dark:text-slate-300';
  }
}

export function statusBadgeClass(status: VulnStatus): string {
  switch (status) {
    case 'DRAFT':
      return 'border-slate-400/40 bg-slate-500/10 text-slate-700 dark:text-slate-300';
    case 'OPEN':
      return 'border-red-500/35 bg-red-500/10 text-red-700 dark:text-red-300';
    case 'IN_PROGRESS':
      return 'border-blue-500/35 bg-blue-500/10 text-blue-700 dark:text-blue-300';
    case 'READY_FOR_RETEST':
      return 'border-purple-500/35 bg-purple-500/10 text-purple-700 dark:text-purple-300';
    case 'CLOSED':
      return 'border-emerald-500/35 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300';
    case 'RISK_ACCEPTED':
      return 'border-amber-500/40 bg-amber-500/15 text-amber-800 dark:text-amber-300';
  }
}

export function formatSlaCountdown(
  slaDeadline?: string | null,
  status?: VulnStatus,
): { label: string; className: string } {
  if (status === 'CLOSED') {
    return {
      label: 'Remediated',
      className: 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
    };
  }
  if (status === 'RISK_ACCEPTED') {
    return {
      label: 'Exception Approved',
      className: 'border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300',
    };
  }
  if (!slaDeadline) {
    return {
      label: 'Advisory',
      className: 'border-border bg-muted/50 text-muted-foreground',
    };
  }

  const diffMs = new Date(slaDeadline).getTime() - Date.now();
  const absHours = Math.floor(Math.abs(diffMs) / 3_600_000);
  const days = Math.floor(absHours / 24);
  const hours = absHours % 24;

  if (diffMs < 0) {
    return {
      label: days >= 1 ? `OVERDUE ${days}d ${hours}h` : `OVERDUE ${Math.max(1, absHours)}h`,
      className: 'border-red-600/50 bg-red-600/15 text-red-700 dark:text-red-300 font-semibold',
    };
  }
  if (absHours <= 72) {
    return {
      label: days >= 1 ? `${days}d ${hours}h left` : `${Math.max(1, absHours)}h left`,
      className: 'border-amber-500/45 bg-amber-500/15 text-amber-800 dark:text-amber-300 font-semibold',
    };
  }
  return {
    label: `${days}d remaining`,
    className: 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  };
}

const SEC_NAV_LINKS = [
  { href: '/ws/sec/overview', label: 'Risk Overview & SLA' },
  { href: '/ws/sec/vulnerabilities', label: 'Vulnerabilities & PoCs' },
  { href: '/ws/sec/security-gates', label: 'Security Gates & Semgrep' },
  { href: '/ws/sec/reports', label: 'Assessment Reports (DMS)' },
];

export function SecWorkspaceHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle: string;
  actions?: React.ReactNode;
}) {
  const pathname = usePathname();
  return (
    <div className="space-y-4">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge className="gap-1.5 border-rose-500/35 bg-rose-500/15 text-rose-700 dark:text-rose-300">
              <Shield className="h-3 w-3" />
              CYBER-SEC
            </Badge>
            <Badge variant="outline" className="font-mono text-[11px]">
              org: cyber-sec
            </Badge>
          </div>
          <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-foreground">{title}</h1>
          <p className="text-sm text-muted-foreground">{subtitle}</p>
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>

      <div className="flex flex-wrap gap-1.5 border-b pb-3">
        {SEC_NAV_LINKS.map((item) => {
          const active = pathname === item.href || pathname?.startsWith(`${item.href}/`);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                'rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors',
                active
                  ? 'bg-primary text-primary-foreground shadow-sm'
                  : 'bg-muted/50 text-muted-foreground hover:bg-muted hover:text-foreground',
              )}
            >
              {item.label}
            </Link>
          );
        })}
      </div>
    </div>
  );
}

export function DepartmentAccessDenied({
  departmentCode,
  message,
}: {
  departmentCode: string;
  message?: string;
}) {
  return (
    <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-6">
      <div className="flex items-start gap-3">
        <Lock className="mt-0.5 h-5 w-5 text-amber-600 dark:text-amber-400" />
        <div className="space-y-1">
          <h2 className="text-base font-bold text-foreground">
            Department Scope Restricted ({departmentCode} — HTTP 403)
          </h2>
          <p className="text-xs text-muted-foreground">
            {message ||
              `Your active corporate account is not a member of ${departmentCode}. Switch to an authorized workspace or sign in as a ${departmentCode} member / Admin.`}
          </p>
        </div>
      </div>
    </div>
  );
}
