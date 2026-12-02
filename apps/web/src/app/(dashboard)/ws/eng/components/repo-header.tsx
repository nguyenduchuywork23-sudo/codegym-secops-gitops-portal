'use client';

import React from 'react';
import Link from 'next/link';
import {
  Code2,
  FolderGit2,
  GitBranch,
  GitPullRequest,
  PlayCircle,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

interface RepoHeaderProps {
  repoSlug: string;
  fullName: string;
  defaultBranch?: string;
  openPrCount?: number;
  openVulnCount?: number;
  criticalVulnCount?: number;
  activeTab: 'code' | 'pulls';
  actions?: React.ReactNode;
}

export function RepoHeader({
  repoSlug,
  fullName,
  defaultBranch = 'main',
  openPrCount = 0,
  openVulnCount = 0,
  criticalVulnCount = 0,
  activeTab,
  actions,
}: RepoHeaderProps) {
  return (
    <div className="space-y-3 border-b pb-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <Link
              href="/ws/eng/repos"
              className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
            >
              <FolderGit2 className="h-3.5 w-3.5" />
              ENG-PROD Repositories
            </Link>
            <span>/</span>
            <span className="font-mono font-semibold text-foreground">
              {fullName}
            </span>
            <Badge variant="outline" className="font-mono text-[10px]">
              <GitBranch className="mr-1 h-3 w-3" />
              {defaultBranch}
            </Badge>
            {openVulnCount > 0 ? (
              <Badge variant={criticalVulnCount > 0 ? 'destructive' : 'warning'}>
                <ShieldAlert className="mr-1 h-3 w-3" />
                {openVulnCount} Active Vuln(s)
              </Badge>
            ) : (
              <Badge variant="success">
                <ShieldCheck className="mr-1 h-3 w-3" />
                Gate Clean
              </Badge>
            )}
          </div>
          <h1 className="mt-1 text-2xl font-bold tracking-tight">{fullName}</h1>
        </div>

        {actions}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant={activeTab === 'code' ? 'default' : 'outline'}
          size="sm"
          asChild
        >
          <Link href={`/ws/eng/repos/${encodeURIComponent(repoSlug)}/code`}>
            <Code2 className="h-4 w-4" />
            Code
          </Link>
        </Button>
        <Button
          variant={activeTab === 'pulls' ? 'default' : 'outline'}
          size="sm"
          asChild
        >
          <Link href={`/ws/eng/repos/${encodeURIComponent(repoSlug)}/pulls`}>
            <GitPullRequest className="h-4 w-4" />
            Pull Requests ({openPrCount})
          </Link>
        </Button>
        <Button variant="outline" size="sm" asChild>
          <Link href={`/ws/eng/pipelines?repo=${encodeURIComponent(repoSlug)}`}>
            <PlayCircle className="h-4 w-4" />
            Pipelines
          </Link>
        </Button>
      </div>
    </div>
  );
}
