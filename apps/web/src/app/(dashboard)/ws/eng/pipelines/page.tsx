'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  Activity,
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Clock,
  FolderGit2,
  GitBranch,
  GitCommit,
  Loader2,
  Play,
  RefreshCw,
  ShieldAlert,
  Terminal,
  X,
  XCircle,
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
  CiCdPipelineItem,
  EngRepositoryItem,
  pipelineBadgeVariant,
  PipelineStageItem,
  PipelineStatus,
  shortSha,
} from '../eng-types';

const CANONICAL_STAGES = ['LINT_BUILD', 'UNIT_TEST', 'SECURITY_SCAN'];

function EngPipelinesContent() {
  const searchParams = useSearchParams();
  const initialRepoFilter = searchParams.get('repo') || 'ALL';

  const { hasPermission } = useAuth();
  const canTrigger = hasPermission('cicd:manage');

  const [pipelines, setPipelines] = useState<CiCdPipelineItem[]>([]);
  const [repos, setRepos] = useState<EngRepositoryItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const [repoFilter, setRepoFilter] = useState<string>(initialRepoFilter);
  const [statusFilter, setStatusFilter] = useState<'ALL' | PipelineStatus>('ALL');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Run Pipeline Modal
  const [runOpen, setRunOpen] = useState(false);
  const [triggering, setTriggering] = useState(false);
  const [targetRepo, setTargetRepo] = useState('');
  const [targetBranch, setTargetBranch] = useState('main');
  const [commitMessage, setCommitMessage] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (repoFilter !== 'ALL') qs.set('repoId', repoFilter);
      if (statusFilter !== 'ALL') qs.set('status', statusFilter);

      const [pipeData, repoData] = await Promise.all([
        apiFetch<CiCdPipelineItem[]>(
          `/eng/pipelines${qs.toString() ? `?${qs.toString()}` : ''}`,
        ),
        apiFetch<EngRepositoryItem[]>('/eng/repos?departmentCode=ALL').catch(
          () => [],
        ),
      ]);

      const list = Array.isArray(pipeData) ? pipeData : [];
      setPipelines(list);
      setRepos(Array.isArray(repoData) ? repoData : []);

      if (repoData.length > 0) {
        const engRepo =
          repoData.find((r) => r.slug === 'core-payment-gateway') || repoData[0];
        if (engRepo) {
          setTargetRepo((prev) => prev || engRepo.slug);
        }
      }

      if (list.length > 0) {
        setSelectedId((prev) =>
          prev && list.some((p) => p.id === prev) ? prev : list[0]!.id,
        );
      } else {
        setSelectedId(null);
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to load CI/CD pipeline runs');
    } finally {
      setLoading(false);
    }
  }, [repoFilter, statusFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const activePipeline = useMemo(
    () => pipelines.find((p) => p.id === selectedId) ?? pipelines[0] ?? null,
    [pipelines, selectedId],
  );

  const normalizedStages: PipelineStageItem[] = useMemo(() => {
    if (!activePipeline) return [];
    if (Array.isArray(activePipeline.stages) && activePipeline.stages.length > 0) {
      return activePipeline.stages;
    }
    return CANONICAL_STAGES.map((name) => ({
      name,
      status: activePipeline.status === 'SUCCESS' ? 'SUCCESS' : 'FAILED',
      durationSeconds: 18,
    }));
  }, [activePipeline]);

  const handleTriggerPipeline = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetRepo) return;
    setTriggering(true);
    setError(null);
    try {
      const created = await apiFetch<CiCdPipelineItem>('/eng/pipelines/trigger', {
        method: 'POST',
        body: JSON.stringify({
          repoId: targetRepo,
          branch: targetBranch.trim() || 'main',
          commitMessage: commitMessage.trim() || undefined,
        }),
      });
      setRunOpen(false);
      setCommitMessage('');
      await loadData();
      setSelectedId(created.id);
    } catch (err: any) {
      setError(err?.message || 'Failed to trigger CI pipeline');
    } finally {
      setTriggering(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Badge variant="outline" className="font-mono">
              ENG-PROD · DevSecOps Runner
            </Badge>
            <Badge variant="secondary">LINT_BUILD → UNIT_TEST → SECURITY_SCAN</Badge>
          </div>
          <h1 className="mt-1.5 text-2xl font-bold tracking-tight">
            CI/CD Build & Security Scan Pipelines
          </h1>
          <p className="text-sm text-muted-foreground">
            Interactive pipeline stage graph, Semgrep SAST Security Gate evaluation, and live runner terminal logs.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={loadData} disabled={loading}>
            <RefreshCw className={cn('h-4 w-4', loading && 'animate-spin')} />
            Refresh
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href="/ws/eng/repos">
              <FolderGit2 className="h-4 w-4" />
              Repositories
            </Link>
          </Button>
          {canTrigger && (
            <Button size="sm" onClick={() => setRunOpen(true)}>
              <Play className="h-4 w-4" />
              Run Pipeline
            </Button>
          )}
        </div>
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>CI Pipeline Error</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {/* Interactive Stage Graph + Dark Terminal Log Console for Active Run */}
      {activePipeline && (
        <div className="grid gap-4 lg:grid-cols-12">
          <Card className="lg:col-span-5">
            <CardHeader className="border-b pb-3">
              <div className="flex items-center justify-between">
                <Badge variant="outline" className="font-mono">
                  {activePipeline.code}
                </Badge>
                <Badge variant={pipelineBadgeVariant(activePipeline.status)}>
                  {activePipeline.status}
                </Badge>
              </div>
              <CardTitle className="mt-1 text-base">
                {activePipeline.repo?.fullName || 'Repository Pipeline'}
              </CardTitle>
              <CardDescription className="font-mono text-xs">
                {activePipeline.branch} @ {shortSha(activePipeline.commitSha)} ·{' '}
                {activePipeline.triggerEvent}
              </CardDescription>
            </CardHeader>

            <CardContent className="space-y-4 pt-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Visual Stage Execution Graph
              </p>

              <div className="space-y-3">
                {normalizedStages.map((stage, index) => {
                  const passed = stage.status === 'SUCCESS';
                  const failed =
                    stage.status === 'FAILED' || stage.status === 'BLOCKED_GATE';
                  return (
                    <React.Fragment key={stage.name}>
                      <div
                        className={cn(
                          'flex items-center justify-between rounded-lg border p-3',
                          passed && 'border-emerald-500/40 bg-emerald-500/10',
                          failed && 'border-rose-500/40 bg-rose-500/10',
                        )}
                      >
                        <div className="flex items-center gap-3">
                          {passed ? (
                            <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                          ) : failed ? (
                            <XCircle className="h-5 w-5 text-rose-600 dark:text-rose-400" />
                          ) : (
                            <Activity className="h-5 w-5 text-amber-500" />
                          )}
                          <div>
                            <p className="font-mono text-xs font-bold">
                              {index + 1}. {stage.name}
                            </p>
                            {stage.command && (
                              <p className="font-mono text-[11px] text-muted-foreground">
                                $ {stage.command}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="text-right font-mono text-xs">
                          <Badge variant={pipelineBadgeVariant(stage.status)}>
                            {stage.status}
                          </Badge>
                          {stage.durationSeconds !== undefined && (
                            <p className="mt-1 text-[11px] text-muted-foreground">
                              {stage.durationSeconds}s
                            </p>
                          )}
                        </div>
                      </div>
                      {index < normalizedStages.length - 1 && (
                        <div className="flex justify-center">
                          <ArrowRight className="h-4 w-4 rotate-90 text-muted-foreground" />
                        </div>
                      )}
                    </React.Fragment>
                  );
                })}
              </div>

              <div className="flex items-center justify-between rounded-lg border bg-muted/30 px-3 py-2 text-xs">
                <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                  <ShieldAlert className="h-3.5 w-3.5 text-amber-500" />
                  Security Findings Flagged
                </span>
                <span className="font-mono font-bold">
                  {activePipeline.securityFindingsCount}
                </span>
              </div>
            </CardContent>
          </Card>

          {/* Dark Terminal Log Console */}
          <Card className="flex flex-col overflow-hidden bg-slate-950 text-slate-100 lg:col-span-7">
            <CardHeader className="flex flex-row items-center justify-between border-b border-slate-800 bg-slate-900 px-4 py-3">
              <div className="flex items-center gap-2">
                <Terminal className="h-4 w-4 text-emerald-400" />
                <CardTitle className="font-mono text-xs text-slate-200">
                  Runner Console — {activePipeline.code}
                </CardTitle>
              </div>
              <div className="flex items-center gap-2 font-mono text-[11px] text-slate-400">
                <Clock className="h-3.5 w-3.5" />
                <span>{activePipeline.durationSeconds ?? 0}s total</span>
              </div>
            </CardHeader>
            <CardContent className="flex-1 overflow-auto p-4 font-mono text-xs leading-relaxed">
              {(
                activePipeline.logsText ||
                '[RUNNER] No terminal log output recorded for this run.'
              )
                .split(/\r?\n/)
                .map((line, i) => {
                  const isError =
                    line.includes('FAILED') ||
                    line.includes('BLOCKED') ||
                    line.includes('flagged');
                  const isSuccess =
                    line.includes('PASSED') ||
                    line.includes('passed') ||
                    line.includes('clean') ||
                    line.includes('SUCCESS');
                  return (
                    <div
                      key={i}
                      className={cn(
                        'py-0.5',
                        isError
                          ? 'text-rose-400 font-semibold'
                          : isSuccess
                            ? 'text-emerald-300'
                            : 'text-slate-300',
                      )}
                    >
                      <span className="mr-3 select-none text-slate-600">
                        {String(i + 1).padStart(2, '0')}
                      </span>
                      {line}
                    </div>
                  );
                })}
            </CardContent>
          </Card>
        </div>
      )}

      {/* Pipeline Execution Table & Filters */}
      <Card>
        <CardHeader className="flex flex-col gap-3 border-b pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="text-base">Pipeline Execution History</CardTitle>
            <CardDescription>
              Click any pipeline run to inspect its 3-stage graph and console logs.
            </CardDescription>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={repoFilter}
              onChange={(e) => setRepoFilter(e.target.value)}
              className="h-8 rounded-md border bg-background px-2.5 text-xs"
            >
              <option value="ALL">All Repositories</option>
              {repos.map((r) => (
                <option key={r.id} value={r.slug}>
                  {r.fullName}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as 'ALL' | PipelineStatus)
              }
              className="h-8 rounded-md border bg-background px-2.5 text-xs"
            >
              <option value="ALL">All Statuses</option>
              <option value="SUCCESS">SUCCESS</option>
              <option value="FAILED">FAILED</option>
              <option value="BLOCKED_GATE">BLOCKED_GATE</option>
            </select>
          </div>
        </CardHeader>

        <CardContent className="overflow-x-auto p-0">
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              <span className="text-xs text-muted-foreground">Loading runs...</span>
            </div>
          ) : pipelines.length === 0 ? (
            <div className="py-12 text-center text-xs text-muted-foreground">
              No CI/CD pipeline runs match the selected filter.
            </div>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="border-b bg-muted/40 text-muted-foreground">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Pipeline Code</th>
                  <th className="px-4 py-2.5 font-medium">Repository</th>
                  <th className="px-4 py-2.5 font-medium">Branch / Commit</th>
                  <th className="px-4 py-2.5 font-medium">Trigger</th>
                  <th className="px-4 py-2.5 font-medium">Status</th>
                  <th className="px-4 py-2.5 font-medium">Findings</th>
                  <th className="px-4 py-2.5 font-medium">Duration</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {pipelines.map((p) => {
                  const isSelected = activePipeline?.id === p.id;
                  return (
                    <tr
                      key={p.id}
                      onClick={() => setSelectedId(p.id)}
                      className={cn(
                        'cursor-pointer transition-colors',
                        isSelected ? 'bg-primary/10' : 'hover:bg-muted/50',
                      )}
                    >
                      <td className="px-4 py-3 font-mono font-semibold text-primary">
                        {p.code}
                      </td>
                      <td className="px-4 py-3 font-medium">
                        {p.repo?.fullName || '—'}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5 font-mono">
                          <GitBranch className="h-3 w-3 text-muted-foreground" />
                          <span>{p.branch}</span>
                          <span>·</span>
                          <GitCommit className="h-3 w-3 text-muted-foreground" />
                          <span>{shortSha(p.commitSha)}</span>
                        </div>
                        {p.commitMessage && (
                          <p className="mt-0.5 max-w-xs truncate text-muted-foreground">
                            {p.commitMessage}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant="outline">{p.triggerEvent}</Badge>
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={pipelineBadgeVariant(p.status)}>
                          {p.status}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 font-mono">
                        {p.securityFindingsCount}
                      </td>
                      <td className="px-4 py-3 font-mono text-muted-foreground">
                        {p.durationSeconds ? `${p.durationSeconds}s` : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>

      {/* Run Pipeline Modal */}
      {runOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4">
          <Card className="w-full max-w-md shadow-2xl">
            <CardHeader className="flex flex-row items-center justify-between border-b pb-3">
              <div>
                <CardTitle>Trigger CI/CD Pipeline Run</CardTitle>
                <CardDescription>
                  Executes LINT_BUILD → UNIT_TEST → SECURITY_SCAN against active SecurityGatePolicy rules.
                </CardDescription>
              </div>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setRunOpen(false)}
              >
                <X className="h-4 w-4" />
              </Button>
            </CardHeader>
            <form onSubmit={handleTriggerPipeline}>
              <CardContent className="space-y-4 pt-4">
                <div className="space-y-1.5">
                  <Label htmlFor="pipe-repo">Target Repository</Label>
                  <select
                    id="pipe-repo"
                    value={targetRepo}
                    onChange={(e) => setTargetRepo(e.target.value)}
                    className="h-9 w-full rounded-md border bg-background px-2.5 text-xs"
                  >
                    {repos.map((r) => (
                      <option key={r.id} value={r.slug}>
                        {r.fullName}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="pipe-branch">Branch</Label>
                  <Input
                    id="pipe-branch"
                    required
                    value={targetBranch}
                    onChange={(e) => setTargetBranch(e.target.value)}
                    className="font-mono text-xs"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="pipe-msg">Run Note / Commit Label (Optional)</Label>
                  <Input
                    id="pipe-msg"
                    value={commitMessage}
                    onChange={(e) => setCommitMessage(e.target.value)}
                    placeholder="Pre-release SAST & regression verification"
                  />
                </div>

                <div className="flex justify-end gap-2 border-t pt-3">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setRunOpen(false)}
                  >
                    Cancel
                  </Button>
                  <Button type="submit" disabled={triggering || !targetRepo}>
                    {triggering && <Loader2 className="h-4 w-4 animate-spin" />}
                    Execute Pipeline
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

export default function EngPipelinesPage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center py-20">
          <Loader2 className="h-5 w-5 animate-spin text-primary" />
        </div>
      }
    >
      <EngPipelinesContent />
    </Suspense>
  );
}
