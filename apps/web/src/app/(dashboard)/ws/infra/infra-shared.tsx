'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Lock, Server } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

export const INFRA_NAV_LINKS = [
  { href: '/ws/infra/systems', label: 'Managed Systems' },
  { href: '/ws/infra/gitops-repos', label: 'GitOps Manifests' },
  { href: '/ws/infra/deployments', label: 'Gated CD & Rollback' },
  { href: '/ws/infra/resources', label: 'Resource Monitor' },
];

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const exp = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const val = bytes / Math.pow(1024, exp);
  return `${val >= 10 || exp === 0 ? Math.round(val) : val.toFixed(1)} ${units[exp]}`;
}

export function syncBadgeClass(syncStatus: string): string {
  switch (syncStatus) {
    case 'SYNCED':
      return 'border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300';
    case 'OUT_OF_SYNC':
      return 'border-amber-500/45 bg-amber-500/15 text-amber-800 dark:text-amber-300';
    case 'SYNCING':
    case 'ROLLING_BACK':
      return 'border-blue-500/40 bg-blue-500/15 text-blue-700 dark:text-blue-300';
    case 'DEGRADED':
    default:
      return 'border-red-500/40 bg-red-500/15 text-red-700 dark:text-red-300';
  }
}

export const syncStatusBadgeClass = syncBadgeClass;

export function deploymentStatusBadgeClass(status: string): string {
  switch (status) {
    case 'SUCCEEDED':
      return 'border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300';
    case 'READY':
      return 'border-sky-500/40 bg-sky-500/15 text-sky-700 dark:text-sky-300';
    case 'PENDING_APPROVAL':
    case 'IN_PROGRESS':
      return 'border-amber-500/45 bg-amber-500/15 text-amber-800 dark:text-amber-300';
    case 'ROLLED_BACK':
      return 'border-purple-500/40 bg-purple-500/15 text-purple-700 dark:text-purple-300';
    case 'FAILED':
    default:
      return 'border-red-500/40 bg-red-500/15 text-red-700 dark:text-red-300';
  }
}

export function healthBadgeClass(healthStatus: string): string {
  switch (healthStatus) {
    case 'HEALTHY':
      return 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300';
    case 'WARNING':
      return 'border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300';
    case 'CRITICAL':
    case 'OFFLINE':
    default:
      return 'border-red-500/40 bg-red-500/15 text-red-700 dark:text-red-300';
  }
}

export function InfraWorkspaceHeader({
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
            <Badge className="gap-1.5 border-cyan-500/35 bg-cyan-500/15 text-cyan-700 dark:text-cyan-300">
              <Server className="h-3 w-3" />
              INFRA-SRE
            </Badge>
            <Badge variant="outline" className="font-mono text-[11px]">
              org: infra-sre
            </Badge>
          </div>
          <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-foreground">{title}</h1>
          <p className="text-sm text-muted-foreground">{subtitle}</p>
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>

      <div className="flex flex-wrap gap-1.5 border-b pb-3">
        {INFRA_NAV_LINKS.map((item) => {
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

export function InfraAccessDenied({ message }: { message?: string }) {
  return (
    <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-6">
      <div className="flex items-start gap-3">
        <Lock className="mt-0.5 h-5 w-5 text-amber-600 dark:text-amber-400" />
        <div className="space-y-1">
          <h2 className="text-base font-bold text-foreground">
            Department Scope Restricted (INFRA-SRE — HTTP 403)
          </h2>
          <p className="text-xs text-muted-foreground">
            {message ||
              'Access to Infrastructure, Cloud & GitOps controls is restricted to INFRA-SRE members and Executive Admins.'}
          </p>
        </div>
      </div>
    </div>
  );
}
