'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  ArrowRight,
  Cpu,
  ExternalLink,
  GitBranch,
  GitCommit,
  Plus,
  RefreshCw,
  Rocket,
  Server,
  X,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { apiFetch, ApiError } from '@/lib/api-client';
import { cn } from '@/lib/utils';
import {
  healthBadgeClass,
  InfraAccessDenied,
  InfraWorkspaceHeader,
  syncBadgeClass,
} from '../infra-shared';

interface ManagedSystemItem {
  id: string;
  code: string;
  name: string;
  description: string | null;
  environment: 'DEV' | 'STAGING' | 'UAT' | 'PRODUCTION';
  targetBranch: string;
  desiredCommitSha: string;
  liveCommitSha: string;
  syncStatus: string;
  healthStatus: string;
  endpointUrl: string | null;
  lastSyncedAt: string | null;
  shaDriftDetected: boolean;
  resourceMetrics: {
    cpuPercent?: number;
    memoryPercent?: number;
    replicasReady?: string;
  } | null;
  owner: { id: string; fullName: string; email: string };
  governingRepo: {
    id: string;
    name: string;
    fullName: string;
    orgName: string;
    latestCommitSha: string | null;
  };
  gitopsRepo: {
    id: string;
    name: string;
    fullName: string;
    orgName: string;
  } | null;
  securitySummary: {
    openCriticalVulns: number;
    openHighVulns: number;
    totalOpenVulns: number;
  };
  deployments: Array<{
    id: string;
    code: string;
    versionTag: string | null;
    commitSha: string;
    status: string;
    createdAt: string;
  }>;
  releaseTrains: Array<{
    id: string;
    code: string;
    versionTag: string;
    status: string;
  }>;
}

interface InfraCatalog {
  repositories: Array<{
    id: string;
    name: string;
    fullName: string;
    orgName: string;
    repoKind: string;
    latestCommitSha: string | null;
  }>;
}

export default function InfraManagedSystemsPage() {
  const [systems, setSystems] = useState<ManagedSystemItem[]>([]);
  const [catalog, setCatalog] = useState<InfraCatalog>({ repositories: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ status?: number; message: string } | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [showRegisterModal, setShowRegisterModal] = useState(false);
  const [saving, setSaving] = useState(false);

  // Register Form
  const [sysCode, setSysCode] = useState('');
  const [sysName, setSysName] = useState('');
  const [sysDescription, setSysDescription] = useState('');
  const [sysGovRepoId, setSysGovRepoId] = useState('');
  const [sysGitopsRepoId, setSysGitopsRepoId] = useState('');
  const [sysEnv, setSysEnv] = useState<'PRODUCTION' | 'STAGING' | 'UAT' | 'DEV'>('PRODUCTION');
  const [sysEndpoint, setSysEndpoint] = useState('');
  const [sysDesiredSha, setSysDesiredSha] = useState('');
  const [sysLiveSha, setSysLiveSha] = useState('');

  const loadSystems = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [sysList, cat] = await Promise.all([
        apiFetch<ManagedSystemItem[]>('/infra/systems'),
        apiFetch<InfraCatalog>('/infra/catalog'),
      ]);
      setSystems(sysList);
      setCatalog(cat);

      if (!sysGovRepoId && cat.repositories.length > 0) {
        const appRepo =
          cat.repositories.find((r) => r.repoKind === 'APPLICATION') ?? cat.repositories[0];
        setSysGovRepoId(appRepo.id);
        setSysDesiredSha(appRepo.latestCommitSha ?? '');
        setSysLiveSha(appRepo.latestCommitSha ?? '');
      }
      if (!sysGitopsRepoId && cat.repositories.length > 0) {
        const gitops = cat.repositories.find((r) => r.repoKind === 'INFRA_GITOPS');
        if (gitops) setSysGitopsRepoId(gitops.id);
      }
    } catch (err) {
      if (err instanceof ApiError) {
        setError({ status: err.status, message: err.message });
      } else {
        setError({ message: (err as Error).message || 'Failed to load Managed Systems' });
      }
    } finally {
      setLoading(false);
    }
  }, [sysGovRepoId, sysGitopsRepoId]);

  useEffect(() => {
    loadSystems();
  }, [loadSystems]);

  const handleRegisterSystem = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const created = await apiFetch<ManagedSystemItem>('/infra/systems', {
        method: 'POST',
        body: JSON.stringify({
          code: sysCode.trim() || undefined,
          name: sysName,
          description: sysDescription || undefined,
          governingRepoId: sysGovRepoId,
          gitopsRepoId: sysGitopsRepoId || undefined,
          environment: sysEnv,
          endpointUrl: sysEndpoint || undefined,
          desiredCommitSha: sysDesiredSha || undefined,
          liveCommitSha: sysLiveSha || undefined,
        }),
      });
      setShowRegisterModal(false);
      setSysCode('');
      setSysName('');
      setSysDescription('');
      setSysEndpoint('');
      setFeedback(`Registered Managed System ${created.code} (${created.syncStatus}).`);
      await loadSystems();
    } catch (err) {
      setFeedback((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const outOfSyncCount = systems.filter((s) => s.syncStatus !== 'SYNCED').length;

  return (
    <div className="space-y-6">
      <InfraWorkspaceHeader
        title="Managed Production Systems & GitOps Drift Catalog"
        subtitle="Track live vs desired Git commit SHAs, cluster telemetry, and governing repository mappings across environments."
        actions={
          <>
            <Button variant="outline" size="sm" onClick={loadSystems} disabled={loading}>
              <RefreshCw className={cn('h-3.5 w-3.5', loading && 'animate-spin')} />
              Refresh State
            </Button>
            <Button size="sm" onClick={() => setShowRegisterModal(true)}>
              <Plus className="h-3.5 w-3.5" />
              Register Managed System
            </Button>
          </>
        }
      />

      {feedback && (
        <div className="flex items-center justify-between rounded-xl border border-primary/35 bg-primary/5 px-4 py-2.5 text-xs font-medium">
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback(null)}>
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {error?.status === 403 ? (
        <InfraAccessDenied message={error.message} />
      ) : error ? (
        <div className="rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive">
          {error.message}
        </div>
      ) : (
        <>
          {/* Summary KPI Strip */}
          <div className="grid gap-4 sm:grid-cols-3">
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Total Managed Systems</CardDescription>
                <CardTitle className="text-3xl font-bold">{systems.length}</CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">
                Mapped 1-to-1 to governing Gitea application &amp; GitOps repositories
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>GitOps Sync Posture</CardDescription>
                <CardTitle className="text-3xl font-bold">
                  {systems.length - outOfSyncCount} / {systems.length} Synced
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs">
                {outOfSyncCount > 0 ? (
                  <Badge variant="warning">{outOfSyncCount} OUT_OF_SYNC Drift Detected</Badge>
                ) : (
                  <Badge variant="success">100% Declarative Parity</Badge>
                )}
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Production CD Gate</CardDescription>
                <CardTitle className="text-lg font-bold">
                  QA Sign-off + DEPLOYMENT Approval
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs">
                <Link
                  href="/ws/infra/deployments"
                  className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                >
                  Open Gated CD Console
                  <ArrowRight className="h-3 w-3" />
                </Link>
              </CardContent>
            </Card>
          </div>

          {/* Managed Systems Cards */}
          <div className="grid gap-5 lg:grid-cols-2">
            {systems.map((sys) => (
              <Card
                key={sys.id}
                className={cn(
                  'transition-all',
                  sys.syncStatus === 'OUT_OF_SYNC' && 'border-amber-500/45',
                )}
              >
                <CardHeader className="pb-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-primary">
                          {sys.code}
                        </span>
                        <Badge variant="outline" className="text-[10px]">
                          {sys.environment}
                        </Badge>
                        <Badge className={syncBadgeClass(sys.syncStatus)}>
                          {sys.syncStatus}
                        </Badge>
                        <Badge className={healthBadgeClass(sys.healthStatus)}>
                          {sys.healthStatus}
                        </Badge>
                      </div>
                      <CardTitle className="text-lg">{sys.name}</CardTitle>
                      {sys.description && (
                        <CardDescription className="text-xs">
                          {sys.description}
                        </CardDescription>
                      )}
                    </div>
                    <Button asChild size="sm" variant="outline" className="h-8 text-xs">
                      <Link href="/ws/infra/deployments">
                        <Rocket className="h-3.5 w-3.5" />
                        Deploy / Sync
                      </Link>
                    </Button>
                  </div>
                </CardHeader>

                <CardContent className="space-y-4 text-xs">
                  {/* Live vs Desired SHA Diff Box */}
                  <div className="grid gap-2 rounded-xl border bg-muted/25 p-3 sm:grid-cols-2">
                    <div className="space-y-1">
                      <div className="flex items-center gap-1.5 text-[11px] font-semibold text-muted-foreground">
                        <GitCommit className="h-3.5 w-3.5 text-emerald-500" />
                        Live Running Commit SHA
                      </div>
                      <code className="block truncate rounded border bg-background px-2 py-1 font-mono text-xs font-semibold text-foreground">
                        {sys.liveCommitSha.slice(0, 12)}
                      </code>
                    </div>
                    <div className="space-y-1">
                      <div className="flex items-center gap-1.5 text-[11px] font-semibold text-muted-foreground">
                        <GitBranch className="h-3.5 w-3.5 text-amber-500" />
                        Desired GitOps SHA ({sys.targetBranch})
                      </div>
                      <code
                        className={cn(
                          'block truncate rounded border px-2 py-1 font-mono text-xs font-semibold',
                          sys.shaDriftDetected
                            ? 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                            : 'bg-background text-foreground',
                        )}
                      >
                        {sys.desiredCommitSha.slice(0, 12)}
                      </code>
                    </div>
                  </div>

                  {/* Governing & GitOps Repo Links */}
                  <div className="grid gap-2 sm:grid-cols-2">
                    <div className="rounded-lg border p-2.5">
                      <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
                        Governing App Repository
                      </div>
                      <Link
                        href={`/ws/eng/repos/${sys.governingRepo.name}/code`}
                        className="mt-0.5 inline-flex items-center gap-1 font-mono font-semibold text-primary hover:underline"
                      >
                        {sys.governingRepo.fullName}
                        <ExternalLink className="h-3 w-3" />
                      </Link>
                    </div>
                    <div className="rounded-lg border p-2.5">
                      <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
                        GitOps Manifest Repository
                      </div>
                      {sys.gitopsRepo ? (
                        <Link
                          href="/ws/infra/gitops-repos"
                          className="mt-0.5 inline-flex items-center gap-1 font-mono font-semibold text-primary hover:underline"
                        >
                          {sys.gitopsRepo.fullName}
                          <ExternalLink className="h-3 w-3" />
                        </Link>
                      ) : (
                        <span className="mt-0.5 block text-muted-foreground">—</span>
                      )}
                    </div>
                  </div>

                  {/* Runtime Telemetry & Security Summary */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3 text-[11px] text-muted-foreground">
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="inline-flex items-center gap-1">
                        <Cpu className="h-3.5 w-3.5" />
                        CPU {sys.resourceMetrics?.cpuPercent ?? 0}%
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Activity className="h-3.5 w-3.5" />
                        RAM {sys.resourceMetrics?.memoryPercent ?? 0}%
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Server className="h-3.5 w-3.5" />
                        Pods {sys.resourceMetrics?.replicasReady || '1/1'}
                      </span>
                    </div>
                    <div>
                      Open Crit Vulns:{' '}
                      <strong
                        className={
                          sys.securitySummary.openCriticalVulns > 0
                            ? 'text-red-600'
                            : 'text-emerald-600'
                        }
                      >
                        {sys.securitySummary.openCriticalVulns}
                      </strong>{' '}
                      • Owner: {sys.owner.fullName}
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </>
      )}

      {/* Register Managed System Modal */}
      {showRegisterModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-xl rounded-xl border bg-card p-6 shadow-xl">
            <div className="flex items-center justify-between border-b pb-3">
              <div>
                <h2 className="text-base font-bold">Register Managed Production System</h2>
                <p className="text-xs text-muted-foreground">
                  Bind a runtime cluster/service to its governing application &amp; GitOps
                  manifest repositories.
                </p>
              </div>
              <Button variant="ghost" size="icon" onClick={() => setShowRegisterModal(false)}>
                <X className="h-4 w-4" />
              </Button>
            </div>

            <form onSubmit={handleRegisterSystem} className="mt-4 space-y-3.5 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs">System Code (optional)</Label>
                  <Input
                    value={sysCode}
                    onChange={(e) => setSysCode(e.target.value)}
                    placeholder="SYS-AUTH-PROD"
                    className="font-mono text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Environment</Label>
                  <select
                    value={sysEnv}
                    onChange={(e) => setSysEnv(e.target.value as any)}
                    className="h-9 w-full rounded-md border border-input bg-background px-3 text-xs"
                  >
                    <option value="PRODUCTION">PRODUCTION</option>
                    <option value="STAGING">STAGING</option>
                    <option value="UAT">UAT</option>
                    <option value="DEV">DEV</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <Label className="text-xs">System Name *</Label>
                <Input
                  required
                  value={sysName}
                  onChange={(e) => setSysName(e.target.value)}
                  placeholder="Enterprise Identity & OAuth2 Cluster"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs">Governing App Repository *</Label>
                  <select
                    required
                    value={sysGovRepoId}
                    onChange={(e) => {
                      setSysGovRepoId(e.target.value);
                      const repo = catalog.repositories.find((r) => r.id === e.target.value);
                      if (repo?.latestCommitSha) {
                        setSysDesiredSha(repo.latestCommitSha);
                        setSysLiveSha(repo.latestCommitSha);
                      }
                    }}
                    className="h-9 w-full rounded-md border border-input bg-background px-3 text-xs"
                  >
                    {catalog.repositories.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.fullName}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">GitOps Config Repository</Label>
                  <select
                    value={sysGitopsRepoId}
                    onChange={(e) => setSysGitopsRepoId(e.target.value)}
                    className="h-9 w-full rounded-md border border-input bg-background px-3 text-xs"
                  >
                    <option value="">— Default (infra-sre/k8s-gitops-manifests) —</option>
                    {catalog.repositories.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.fullName}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs">Desired Commit SHA</Label>
                  <Input
                    value={sysDesiredSha}
                    onChange={(e) => setSysDesiredSha(e.target.value)}
                    className="font-mono text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Live Commit SHA</Label>
                  <Input
                    value={sysLiveSha}
                    onChange={(e) => setSysLiveSha(e.target.value)}
                    className="font-mono text-xs"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <Label className="text-xs">Service Endpoint URL</Label>
                <Input
                  value={sysEndpoint}
                  onChange={(e) => setSysEndpoint(e.target.value)}
                  placeholder="https://service.secops.local"
                />
              </div>

              <div className="space-y-1">
                <Label className="text-xs">Description</Label>
                <textarea
                  rows={2}
                  value={sysDescription}
                  onChange={(e) => setSysDescription(e.target.value)}
                  className="w-full rounded-md border border-input bg-background p-2 text-xs"
                />
              </div>

              <div className="flex justify-end gap-2 border-t pt-3">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowRegisterModal(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={saving}>
                  Register System
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
