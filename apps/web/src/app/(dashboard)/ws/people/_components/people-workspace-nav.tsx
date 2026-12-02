'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Briefcase,
  FolderKanban,
  FolderLock,
  GitBranch,
  ShieldAlert,
  UserCheck,
} from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';

const NAV_ITEMS = [
  {
    href: '/ws/people/requisitions',
    label: 'Headcount Requisitions',
    icon: Briefcase,
  },
  {
    href: '/ws/people/ats',
    label: 'ATS 7-Stage Kanban',
    icon: FolderKanban,
  },
  {
    href: '/ws/people/onboarding',
    label: 'Atomic Onboarding',
    icon: UserCheck,
  },
  {
    href: '/ws/people/dms',
    label: 'Corporate DMS & Handbook',
    icon: FolderLock,
  },
];

export function PeopleWorkspaceNav() {
  const pathname = usePathname();

  return (
    <div
      className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-900/50 sm:flex-row sm:items-center sm:justify-between"
      data-testid="people-workspace-nav"
    >
      <div className="flex flex-wrap items-center gap-1.5">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = pathname === item.href || pathname?.startsWith(`${item.href}/`);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition ${
                active
                  ? 'bg-slate-900 text-white shadow-sm dark:bg-slate-100 dark:text-slate-900'
                  : 'text-slate-600 hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {item.label}
            </Link>
          );
        })}
      </div>

      <div className="flex items-center gap-2">
        <Badge variant="outline" className="font-mono text-[11px]">
          DEPT: PEOPLE-OPS
        </Badge>
        <Badge variant="secondary" className="inline-flex items-center gap-1 font-mono text-[11px]">
          <GitBranch className="h-3 w-3" />
          people-ops/employee-handbook
        </Badge>
      </div>
    </div>
  );
}

export function PeopleWorkspaceHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="space-y-4">
      <PeopleWorkspaceNav />
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
          <p className="text-sm text-muted-foreground">{subtitle}</p>
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </div>
  );
}

export function PeopleForbiddenBanner({ message }: { message: string }) {
  return (
    <Alert variant="destructive" data-testid="people-forbidden-banner">
      <ShieldAlert className="h-4 w-4" />
      <AlertDescription>
        <strong>403 Forbidden — PEOPLE-OPS Department Scope Required:</strong> {message}
      </AlertDescription>
    </Alert>
  );
}
