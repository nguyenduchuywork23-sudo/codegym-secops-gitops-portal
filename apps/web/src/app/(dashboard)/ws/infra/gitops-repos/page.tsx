'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  FileCode2,
  FolderGit2,
  GitBranch,
  GitCommit,
  GitPullRequest,
  RefreshCw,
  Shield,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { apiFetch, ApiError } from '@/lib/api-client';
import { cn } from '@/lib/utils';
import { InfraAccessDenied, InfraWorkspaceHeader, syncBadgeClass } from '../infra-shared';

interface GitopsRepoSummary {
  id: string;
  name: string;
  fullName: string;
  orgName: string;
  description: string | null;
  defaultBranch: string;
  latestCommitSha: string | null;
  gitopsSystems: Array<{
    id: string;
    code: string;
    name: string;
    syncStatus: string;
    liveCommitSha: string;
    desiredCommitSha: string;
  }>;
  pullRequests: Array<{
    id: string;
    giteaPrNumber: number;
    title: string;
    status: string;
    sourceBranch: string;
    targetBranch: string;
    headCommitSha: string;
  }>;
}

interface ManifestBundle {
  repository: GitopsRepoSummary;
  ref: string;
  treeSha: string | null;
  branches: Array<{ name: string; commitSha: string | null; commitMessage: string | null }>;
  manifests: Array<{
    name: string;
    path: string;
    sha: string;
    size: number;
    ref: string;
    category: 'k8s' | 'docker' | 'firewall' | 'docs' | 'other';
    content: string;
  }>;
  commits: Array<{
    sha: string;
    shortMessage: string;
    authorName: string;
    date: string | null;
  }>;
}

export default function InfraGitopsReposPage() {
  const [repos, setRepos] = useState<GitopsRepoSummary[]>([]);
  const [selectedRepoName, setSelectedRepoName] = useState<string>('k8s-gitops-manifests');
  const [selectedRef, setSelectedRef] = useState<string>('main');
  const [bundle, setBundle] = useState<ManifestBundle | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [selectedPath, setSelectedPath] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ status?: number; message: string } | null>(null);

  const loadRepos = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const repoList = await apiFetch<GitopsRepoSummary[]>('/infra/gitops-repos');
      setRepos(repoList);
      const targetRepo = repoList[0]?.name || 'k8s-gitops-manifests';
      setSelectedRepoName((prev) => prev || targetRepo);

      const manifestRes = await apiFetch<ManifestBundle>(
        `/infra/gitops-repos/${encodeURIComponent(selectedRepoName || targetRepo)}/manifests?ref=${encodeURIComponent(selectedRef)}`,
      );
      setBundle(manifestRes);

      if (manifestRes.manifests.length > 0) {
        const preferred =
          manifestRes.manifests.find((m) => m.category === 'k8s') ?? manifestRes.manifests[0];
        setSelectedPath((prev) =>
          manifestRes.manifests.some((m) => m.path === prev) ? prev : preferred.path,
        );
      }
    } catch (err) {
      if (err instanceof ApiError) {
        setError({ status: err.status, message: err.message });
      } else {
        setError({ message: (err as Error).message || 'Failed to load GitOps manifests' });
      }
    } finally {
      setLoading(false);
    }
  }, [selectedRepoName, selectedRef]);

  useEffect(() => {
    loadRepos();
  }, [loadRepos]);

  const filteredManifests = useMemo(() => {
    if (!bundle) return [];
    if (categoryFilter === 'ALL') return bundle.manifests;
    return bundle.manifests.filter((m) => m.category === categoryFilter);
  }, [bundle, categoryFilter]);

  const activeManifest = useMemo(() => {
    if (!bundle) return null;
    return (
      filteredManifests.find((m) => m.path === selectedPath) ??
      filteredManifests[0] ??
      bundle.manifests[0] ??
      null
    );
  }, [bundle, filteredManifests, selectedPath]);

  return (
    <div className="space-y-6">
      <InfraWorkspaceHeader
        title="Declarative Infrastructure & GitOps Manifest Explorer"
        subtitle="Inspect live Kubernetes deployments, network firewall policies, Docker configs, and Git history from infra-sre/k8s-gitops-manifests."
        actions={
          <Button variant="outline" size="sm" onClick={loadRepos} disabled={loading}>
            <RefreshCw className={cn('h-3.5 w-3.5', loading && 'animate-spin')} />
            Sync Gitea Tree
          </Button>
        }
      />

      {error?.status === 403 ? (
        <InfraAccessDenied message={error.message} />
      ) : error ? (
        <div className="rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive">
          {error.message}
        </div>
      ) : (
        <>
          {/* Repository & Branch Selector Bar */}
          <Card>
            <CardContent className="flex flex-wrap items-center justify-between gap-4 p-4 text-xs">
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-2">
                  <FolderGit2 className="h-4 w-4 text-primary" />
                  <select
                    value={selectedRepoName}
                    onChange={(e) => {
                      setSelectedRepoName(e.target.value);
                      setSelectedRef('main');
                    }}
                    className="h-8 rounded-md border border-input bg-background px-3 font-mono text-xs font-semibold"
                  >
                    {repos.map((r) => (
                      <option key={r.id} value={r.name}>
                        {r.fullName}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center gap-1.5">
                  <GitBranch className="h-3.5 w-3.5 text-muted-foreground" />
                  <select
                    value={selectedRef}
                    onChange={(e) => setSelectedRef(e.target.value)}
                    className="h-8 rounded-md border border-input bg-background px-2.5 font-mono text-xs"
                  >
                    {(bundle?.branches.length
                      ? bundle.branches
                      : [{ name: 'main', commitSha: null, commitMessage: null }]
                    ).map((b) => (
                      <option key={b.name} value={b.name}>
                        branch: {b.name}
                      </option>
                    ))}
                  </select>
                </div>

                {bundle?.treeSha && (
                  <Badge variant="outline" className="gap-1 font-mono">
                    <GitCommit className="h-3 w-3" />
                    {bundle.treeSha.slice(0, 10)}
                  </Badge>
                )}
              </div>

              {/* Category Filter Pills */}
              <div className="flex flex-wrap gap-1.5">
                {(['ALL', 'k8s', 'firewall', 'docker', 'docs'] as const).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategoryFilter(cat)}
                    className={cn(
                      'rounded-md border px-2.5 py-1 text-xs font-semibold uppercase transition-colors',
                      categoryFilter === cat
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'border-border bg-background text-muted-foreground hover:bg-accent',
                    )}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </CardContent>
          </Card>

          {/* Explorer Split View */}
          {bundle && (
            <div className="grid gap-6 lg:grid-cols-12">
              {/* File Tree + Governed Systems */}
              <div className="space-y-4 lg:col-span-4">
                <Card>
                  <CardHeader className="pb-2.5">
                    <CardTitle className="text-sm">
                      Declarative Manifests ({filteredManifests.length})
                    </CardTitle>
                    <CardDescription className="text-xs">
                      Select a Kubernetes, Firewall, or Docker manifest
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-1.5">
                    {filteredManifests.map((m) => {
                      const active = activeManifest?.path === m.path;
                      return (
                        <button
                          key={m.path}
                          type="button"
                          onClick={() => setSelectedPath(m.path)}
                          className={cn(
                            'flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left text-xs transition-colors',
                            active
                              ? 'border-primary bg-primary/10 font-semibold text-primary'
                              : 'border-border bg-background text-foreground hover:bg-muted/50',
                          )}
                        >
                          <span className="flex items-center gap-2 truncate font-mono">
                            <FileCode2 className="h-3.5 w-3.5 shrink-0" />
                            {m.path}
                          </span>
                          <Badge variant="outline" className="ml-2 shrink-0 text-[10px] uppercase">
                            {m.category}
                          </Badge>
                        </button>
                      );
                    })}
                  </CardContent>
                </Card>

                {/* Governed Clusters */}
                {bundle.repository.gitopsSystems?.length > 0 && (
                  <Card>
                    <CardHeader className="pb-2.5">
                      <CardTitle className="flex items-center gap-1.5 text-sm">
                        <Shield className="h-4 w-4 text-primary" />
                        Governed Production Clusters
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-2 text-xs">
                      {bundle.repository.gitopsSystems.map((s) => (
                        <div
                          key={s.id}
                          className="flex items-center justify-between rounded-lg border p-2.5"
                        >
                          <div>
                            <div className="font-mono font-bold text-foreground">{s.code}</div>
                            <div className="text-[11px] text-muted-foreground">{s.name}</div>
                          </div>
                          <Badge className={syncBadgeClass(s.syncStatus)}>{s.syncStatus}</Badge>
                        </div>
                      ))}
                    </CardContent>
                  </Card>
                )}
              </div>

              {/* YAML Viewer + Commit History */}
              <div className="space-y-4 lg:col-span-8">
                <Card>
                  <CardHeader className="pb-3">
                    <div className="flex items-center justify-between">
                      <div>
                        <CardTitle className="font-mono text-sm">
                          {activeManifest?.path || 'Select a manifest'}
                        </CardTitle>
                        <CardDescription className="text-xs">
                          Ref <code className="font-mono">{bundle.ref}</code> •{' '}
                          {activeManifest ? `${activeManifest.size} bytes` : ''}
                        </CardDescription>
                      </div>
                      {activeManifest && (
                        <Badge variant="outline" className="font-mono text-[11px]">
                          sha: {activeManifest.sha.slice(0, 10)}
                        </Badge>
                      )}
                    </div>
                  </CardHeader>
                  <CardContent>
                    <div className="overflow-hidden rounded-xl border bg-slate-950 text-slate-100">
                      <pre className="max-h-[400px] overflow-auto p-4 font-mono text-xs leading-relaxed">
                        <code>{activeManifest?.content || '# No manifest content'}</code>
                      </pre>
                    </div>
                  </CardContent>
                </Card>

                {/* Commit Log & Open GitOps PRs */}
                <Card>
                  <CardHeader className="pb-2.5">
                    <CardTitle className="flex items-center gap-2 text-sm">
                      <GitPullRequest className="h-4 w-4 text-primary" />
                      GitOps Commit History &amp; Promotion Pull Requests
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3 text-xs">
                    {repos[0]?.pullRequests && repos[0].pullRequests.length > 0 && (
                      <div className="space-y-1.5">
                        {repos[0].pullRequests.map((pr) => (
                          <div
                            key={pr.id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-primary/25 bg-primary/5 px-3 py-2"
                          >
                            <div>
                              <span className="font-mono font-bold text-primary">
                                PR #{pr.giteaPrNumber}
                              </span>{' '}
                              <span className="font-medium text-foreground">{pr.title}</span>
                              <div className="font-mono text-[11px] text-muted-foreground">
                                {pr.sourceBranch} &rarr; {pr.targetBranch} (
                                {pr.headCommitSha.slice(0, 8)})
                              </div>
                            </div>
                            <Badge variant="outline">{pr.status}</Badge>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="divide-y rounded-lg border">
                      {bundle.commits.map((c) => (
                        <div
                          key={c.sha}
                          className="flex flex-wrap items-center justify-between gap-2 px-3 py-2"
                        >
                          <div>
                            <span className="font-medium text-foreground">{c.shortMessage}</span>
                            <div className="text-[11px] text-muted-foreground">
                              {c.authorName}
                              {c.date ? ` • ${new Date(c.date).toLocaleString()}` : ''}
                            </div>
                          </div>
                          <code className="rounded bg-muted px-2 py-0.5 font-mono text-[11px]">
                            {c.sha.slice(0, 8)}
                          </code>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
