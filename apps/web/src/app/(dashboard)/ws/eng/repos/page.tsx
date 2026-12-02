'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  AlertCircle,
  Check,
  Code2,
  Copy,
  FolderGit2,
  GitBranch,
  GitCommit,
  GitPullRequest,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  X,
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
import { Label } from '@/components/ui/label';
import { useAuth } from '@/context/auth-context';
import { apiFetch } from '@/lib/api-client';
import { cn } from '@/lib/utils';
import {
  EngRepositoryItem,
  GitRepoKind,
  languageColorClass,
  pipelineBadgeVariant,
} from '../types';

const KIND_FILTERS: Array<'ALL' | GitRepoKind> = [
  'ALL',
  'APPLICATION',
  'INFRA_GITOPS',
  'SECURITY_RULES',
  'QA_AUTOMATION',
  'CORP_DOCS',
];

export default function EngRepositoriesPage() {
  const { hasPermission } = useAuth();
  const canWrite = hasPermission('git:write');

  const [repos, setRepos] = useState<EngRepositoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [scopeFilter, setScopeFilter] = useState<'ENG-PROD' | 'ALL'>('ENG-PROD');
  const [kindFilter, setKindFilter] = useState<'ALL' | GitRepoKind>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedRepoId, setCopiedRepoId] = useState<string | null>(null);

  // New Repository Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [repoName, setRepoName] = useState('');
  const [repoDesc, setRepoDesc] = useState('');
  const [repoLang, setRepoLang] = useState('TypeScript');
  const [repoBranch, setRepoBranch] = useState('main');
  const [repoKind, setRepoKind] = useState<GitRepoKind>('APPLICATION');

  const loadRepos = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      qs.set('departmentCode', scopeFilter);
      if (kindFilter !== 'ALL') {
        qs.set('repoKind', kindFilter);
      }
      const data = await apiFetch<EngRepositoryItem[]>(`/eng/repos?${qs.toString()}`);
      setRepos(Array.isArray(data) ? data : []);
    } catch (err: any) {
      setError(err?.message || 'Failed to load ENG-PROD repositories');
    } finally {
      setLoading(false);
    }
  }, [scopeFilter, kindFilter]);

  useEffect(() => {
    loadRepos();
  }, [loadRepos]);

  const filteredRepos = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return repos;
    return repos.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        r.fullName.toLowerCase().includes(q) ||
        (r.description || '').toLowerCase().includes(q) ||
        (r.primaryLanguage || '').toLowerCase().includes(q),
    );
  }, [repos, searchQuery]);

  const summary = useMemo(() => {
    return {
      totalRepos: repos.length,
      passingBuilds: repos.filter((r) => r.latestBuildStatus === 'SUCCESS').length,
      openPrs: repos.reduce((acc, r) => acc + (r.openPrCount || 0), 0),
      openVulns: repos.reduce((acc, r) => acc + (r.openVulnCount || 0), 0),
    };
  }, [repos]);

  const handleCopyClone = (repo: EngRepositoryItem) => {
    if (!repo.cloneHttpUrl) return;
    navigator.clipboard.writeText(repo.cloneHttpUrl).catch(() => undefined);
    setCopiedRepoId(repo.id);
    setTimeout(() => setCopiedRepoId(null), 1800);
  };

  const handleCreateRepository = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!repoName.trim()) return;
    setCreating(true);
    setCreateError(null);
    try {
      await apiFetch('/eng/repos', {
        method: 'POST',
        body: JSON.stringify({
          name: repoName.trim(),
          description: repoDesc.trim() || undefined,
          departmentCode: 'ENG-PROD',
          primaryLanguage: repoLang.trim() || 'TypeScript',
          defaultBranch: repoBranch.trim() || 'main',
          repoKind,
          isPrivate: false,
        }),
      });
      setCreateOpen(false);
      setRepoName('');
      setRepoDesc('');
      await loadRepos();
    } catch (err: any) {
      setCreateError(err?.message || 'Failed to create repository in Gitea');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Badge variant="outline" className="font-mono">
              ENG-PROD · Gitea Org: eng-prod
            </Badge>
            <Badge variant="secondary">GitOps Source Control</Badge>
          </div>
          <h1 className="mt-1.5 text-2xl font-bold tracking-tight">
            Product Engineering Git Repositories
          </h1>
          <p className="text-sm text-muted-foreground">
            Live Gitea repositories, language telemetry, commit lineage, Pull Requests, and CI Security Gate status.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={loadRepos} disabled={loading}>
            <RefreshCw className={cn('h-4 w-4', loading && 'animate-spin')} />
            Refresh
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href="/ws/eng/pipelines">
              <Activity className="h-4 w-4" />
              CI Pipelines
            </Link>
          </Button>
          {canWrite && (
            <Button size="sm" onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" />
              New Repository
            </Button>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Active Repositories</p>
              <p className="mt-1 text-2xl font-bold">{summary.totalRepos}</p>
            </div>
            <FolderGit2 className="h-8 w-8 text-primary/70" />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Green CI Builds</p>
              <p className="mt-1 text-2xl font-bold text-emerald-600 dark:text-emerald-400">
                {summary.passingBuilds} / {summary.totalRepos}
              </p>
            </div>
            <Activity className="h-8 w-8 text-emerald-500/70" />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Open Pull Requests</p>
              <p className="mt-1 text-2xl font-bold">{summary.openPrs}</p>
            </div>
            <GitPullRequest className="h-8 w-8 text-sky-500/70" />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Open Security Findings</p>
              <p className="mt-1 text-2xl font-bold text-amber-600 dark:text-amber-400">
                {summary.openVulns}
              </p>
            </div>
            <ShieldAlert className="h-8 w-8 text-amber-500/70" />
          </CardContent>
        </Card>
      </div>

      {/* Search & Filters */}
      <Card>
        <CardContent className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search repository name, language, or description..."
              className="pl-9"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-md border p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setScopeFilter('ENG-PROD')}
                className={cn(
                  'rounded px-2.5 py-1 font-medium transition-colors',
                  scopeFilter === 'ENG-PROD'
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                ENG-PROD Org
              </button>
              <button
                type="button"
                onClick={() => setScopeFilter('ALL')}
                className={cn(
                  'rounded px-2.5 py-1 font-medium transition-colors',
                  scopeFilter === 'ALL'
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                All Orgs
              </button>
            </div>

            <select
              value={kindFilter}
              onChange={(e) => setKindFilter(e.target.value as 'ALL' | GitRepoKind)}
              className="h-9 rounded-md border bg-background px-3 text-xs font-medium"
            >
              {KIND_FILTERS.map((k) => (
                <option key={k} value={k}>
                  {k === 'ALL' ? 'All Repo Kinds' : k}
                </option>
              ))}
            </select>
          </div>
        </CardContent>
      </Card>

      {error && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Repository Catalog Error</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {loading ? (
        <div className="flex items-center justify-center rounded-xl border bg-card py-16">
          <Loader2 className="mr-2 h-5 w-5 animate-spin text-primary" />
          <span className="text-sm text-muted-foreground">
            Loading live Gitea repositories...
          </span>
        </div>
      ) : filteredRepos.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-sm text-muted-foreground">
            No repositories match the current filter criteria.
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {filteredRepos.map((repo) => {
            const langEntries = Object.entries(repo.languageStats || {});
            return (
              <Card key={repo.id} className="flex flex-col justify-between transition-shadow hover:shadow-md">
                <CardHeader className="pb-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href={`/ws/eng/repos/${encodeURIComponent(repo.slug)}/code`}
                          className="text-base font-bold text-primary hover:underline"
                        >
                          {repo.fullName}
                        </Link>
                        <Badge variant="outline" className="text-[10px]">
                          {repo.repoKind}
                        </Badge>
                      </div>
                      <CardDescription className="line-clamp-2">
                        {repo.description || 'Enterprise GitOps managed repository'}
                      </CardDescription>
                    </div>

                    <Badge variant={pipelineBadgeVariant(repo.latestBuildStatus)}>
                      {repo.latestBuildStatus}
                    </Badge>
                  </div>
                </CardHeader>

                <CardContent className="space-y-4">
                  {/* Language Breakdown Bar & Badges */}
                  {langEntries.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="flex h-2 w-full overflow-hidden rounded-full bg-muted">
                        {langEntries.map(([lang, pct]) => (
                          <div
                            key={lang}
                            style={{ width: `${pct}%` }}
                            className={cn('h-full', languageColorClass(lang))}
                            title={`${lang}: ${pct}%`}
                          />
                        ))}
                      </div>
                      <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                        {langEntries.map(([lang, pct]) => (
                          <span key={lang} className="inline-flex items-center gap-1.5">
                            <span
                              className={cn(
                                'inline-block h-2 w-2 rounded-full',
                                languageColorClass(lang),
                              )}
                            />
                            <span className="font-medium text-foreground">{lang}</span>
                            <span>{pct}%</span>
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Latest Commit & Clone URL */}
                  <div className="rounded-lg border bg-muted/30 p-3 text-xs space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 font-mono text-muted-foreground">
                        <GitBranch className="h-3.5 w-3.5 text-primary" />
                        <span>{repo.defaultBranch}</span>
                        <span>·</span>
                        <GitCommit className="h-3.5 w-3.5" />
                        <span className="font-semibold text-foreground">
                          {repo.latestCommitSha ? repo.latestCommitSha.slice(0, 8) : 'HEAD'}
                        </span>
                      </div>
                      {repo.criticalVulnCount > 0 ? (
                        <span className="inline-flex items-center gap-1 font-medium text-rose-600">
                          <ShieldAlert className="h-3.5 w-3.5" />
                          {repo.criticalVulnCount} Critical
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 font-medium text-emerald-600 dark:text-emerald-400">
                          <ShieldCheck className="h-3.5 w-3.5" />
                          {repo.openVulnCount} Open Findings
                        </span>
                      )}
                    </div>
                    {repo.latestCommitMsg && (
                      <p className="truncate text-muted-foreground">{repo.latestCommitMsg}</p>
                    )}

                    {repo.cloneHttpUrl && (
                      <div className="flex items-center justify-between gap-2 rounded border bg-background px-2.5 py-1">
                        <span className="truncate font-mono text-[11px] text-muted-foreground">
                          {repo.cloneHttpUrl}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopyClone(repo)}
                          className="inline-flex shrink-0 items-center gap-1 text-[11px] font-medium text-primary hover:underline"
                        >
                          {copiedRepoId === repo.id ? (
                            <>
                              <Check className="h-3 w-3 text-emerald-500" />
                              Copied
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3" />
                              Copy URL
                            </>
                          )}
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Navigation Actions */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <span>{repo._count?.pipelines ?? 0} CI runs</span>
                      <span>·</span>
                      <span>{repo.openPrCount} Open PRs</span>
                    </div>

                    <div className="flex items-center gap-2">
                      <Button asChild variant="outline" size="sm">
                        <Link href={`/ws/eng/repos/${encodeURIComponent(repo.slug)}/code`}>
                          <Code2 className="h-3.5 w-3.5" />
                          Browse Code
                        </Link>
                      </Button>
                      <Button asChild size="sm">
                        <Link href={`/ws/eng/repos/${encodeURIComponent(repo.slug)}/pulls`}>
                          <GitPullRequest className="h-3.5 w-3.5" />
                          Pull Requests ({repo.openPrCount})
                        </Link>
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* New Repository Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <Card className="w-full max-w-lg shadow-xl">
            <CardHeader className="flex flex-row items-center justify-between border-b pb-4">
              <div>
                <CardTitle>Create ENG-PROD Git Repository</CardTitle>
                <CardDescription>
                  Provisions a live Gitea repository in <code className="font-mono">eng-prod</code> with webhook & CI scaffold.
                </CardDescription>
              </div>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setCreateOpen(false)}
              >
                <X className="h-4 w-4" />
              </Button>
            </CardHeader>
            <form onSubmit={handleCreateRepository}>
              <CardContent className="space-y-4 pt-4">
                {createError && (
                  <Alert variant="destructive">
                    <AlertCircle className="h-4 w-4" />
                    <AlertDescription>{createError}</AlertDescription>
                  </Alert>
                )}

                <div className="space-y-1.5">
                  <Label htmlFor="repo-name">Repository Slug</Label>
                  <Input
                    id="repo-name"
                    required
                    value={repoName}
                    onChange={(e) => setRepoName(e.target.value)}
                    placeholder="e.g. fraud-risk-engine"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="repo-desc">Description</Label>
                  <Input
                    id="repo-desc"
                    value={repoDesc}
                    onChange={(e) => setRepoDesc(e.target.value)}
                    placeholder="Real-time transaction scoring & anomaly detection service"
                  />
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="repo-lang">Primary Language</Label>
                    <Input
                      id="repo-lang"
                      value={repoLang}
                      onChange={(e) => setRepoLang(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="repo-branch">Default Branch</Label>
                    <Input
                      id="repo-branch"
                      value={repoBranch}
                      onChange={(e) => setRepoBranch(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="repo-kind">Kind</Label>
                    <select
                      id="repo-kind"
                      value={repoKind}
                      onChange={(e) => setRepoKind(e.target.value as GitRepoKind)}
                      className="h-9 w-full rounded-md border bg-background px-2.5 text-sm"
                    >
                      <option value="APPLICATION">APPLICATION</option>
                      <option value="INFRA_GITOPS">INFRA_GITOPS</option>
                      <option value="SECURITY_RULES">SECURITY_RULES</option>
                      <option value="QA_AUTOMATION">QA_AUTOMATION</option>
                    </select>
                  </div>
                </div>

                <div className="flex justify-end gap-2 border-t pt-4">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setCreateOpen(false)}
                  >
                    Cancel
                  </Button>
                  <Button type="submit" disabled={creating}>
                    {creating && <Loader2 className="h-4 w-4 animate-spin" />}
                    Create in Gitea
                  </Button>
                </div>
              </CardContent>
            </form>
          </Card>
        </div>
      )}
    </div>
  );
}
