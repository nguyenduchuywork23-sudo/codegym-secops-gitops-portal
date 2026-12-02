'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  GitCommit,
  Lock,
  Plus,
  RefreshCw,
  Rocket,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { apiFetch, ApiError } from '@/lib/api-client';
import { cn } from '@/lib/utils';
import { InfraAccessDenied, InfraWorkspaceHeader, syncBadgeClass } from '../infra-shared';

interface DeploymentItem {
  id: string;
  code: string;
  systemId: string;
  environment: string;
  versionTag: string | null;
  commitSha: string;
  previousCommitSha: string | null;
  status: string;
  isRollback: boolean;
  rollbackOfId: string | null;
  notes: string | null;
  deployedAt: string | null;
  createdAt: string;
  system: {
    id: string;
    code: string;
    name: string;
    syncStatus: string;
    liveCommitSha: string;
    desiredCommitSha: string;
    governingRepo: { fullName: string };
  };
  approvalRequest: {
    id: string;
    status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';
    currentStep: number;
    totalSteps: number;
    summary: string | null;
  } | null;
  qaSignOff: {
    id: string;
    code: string;
    status: string;
    allChecksPassed: boolean;
  } | null;
  releaseTrain: {
    id: string;
    code: string;
    versionTag: string;
    status: string;
  } | null;
  deployedBy: { fullName: string; email: string };
  gates: {
    approvalPassed: boolean;
    qaSignOffPassed: boolean;
    resolvedQaSignOffCode: string | null;
    securityGatePassed: boolean;
    openCriticalVulns: number;
    enforcedPolicyCount: number;
    canSync: boolean;
    blockingReasons: string[];
  };
}

interface SystemOption {
  id: string;
  code: string;
  name: string;
  desiredCommitSha: string;
  liveCommitSha: string;
  syncStatus: string;
}

interface InfraCatalog {
  releaseTrains: Array<{
    id: string;
    code: string;
    name: string;
    versionTag: string;
    targetSystemId: string | null;
    candidateCommitSha: string | null;
  }>;
  qaSignOffs: Array<{
    id: string;
    code: string;
    releaseTrainId: string;
    targetSystemId: string | null;
    status: string;
    allChecksPassed: boolean;
  }>;
}

function deploymentStatusBadge(status: string) {
  switch (status) {
    case 'SUCCEEDED':
      return 'border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300';
    case 'READY':
      return 'border-blue-500/40 bg-blue-500/15 text-blue-700 dark:text-blue-300';
    case 'PENDING_APPROVAL':
      return 'border-amber-500/45 bg-amber-500/15 text-amber-800 dark:text-amber-300';
    case 'ROLLED_BACK':
      return 'border-purple-500/40 bg-purple-500/15 text-purple-700 dark:text-purple-300';
    default:
      return 'border-red-500/40 bg-red-500/15 text-red-700 dark:text-red-300';
  }
}

export default function InfraDeploymentsPage() {
  const [deployments, setDeployments] = useState<DeploymentItem[]>([]);
  const [systems, setSystems] = useState<SystemOption[]>([]);
  const [catalog, setCatalog] = useState<InfraCatalog>({
    releaseTrains: [],
    qaSignOffs: [],
  });
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<{ status?: number; message: string } | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null,
  );

  const [showRequestModal, setShowRequestModal] = useState(false);
  const [reqSystemId, setReqSystemId] = useState('');
  const [reqReleaseTrainId, setReqReleaseTrainId] = useState('');
  const [reqQaSignOffId, setReqQaSignOffId] = useState('');
  const [reqVersionTag, setReqVersionTag] = useState('v2.4.2');
  const [reqCommitSha, setReqCommitSha] = useState('');
  const [reqNotes, setReqNotes] = useState(
    'Promote verified GitOps release manifest to production cluster.',
  );

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [depList, sysList, cat] = await Promise.all([
        apiFetch<DeploymentItem[]>('/infra/deployments'),
        apiFetch<SystemOption[]>('/infra/systems'),
        apiFetch<InfraCatalog>('/infra/catalog'),
      ]);
      setDeployments(depList);
      setSystems(sysList);
      setCatalog(cat);

      if (!reqSystemId && sysList.length > 0) {
        const defaultSys =
          sysList.find((s) => s.syncStatus === 'OUT_OF_SYNC') ?? sysList[0];
        setReqSystemId(defaultSys.id);
        setReqCommitSha(defaultSys.desiredCommitSha);
      }
    } catch (err) {
      if (err instanceof ApiError) {
        setError({ status: err.status, message: err.message });
      } else {
        setError({ message: (err as Error).message || 'Failed to load deployments' });
      }
    } finally {
      setLoading(false);
    }
  }, [reqSystemId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleRequestDeployment = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyId('request');
    setFeedback(null);
    try {
      const res = await apiFetch<{ deployment: { code: string } }>(
        '/infra/deployments/request',
        {
          method: 'POST',
          body: JSON.stringify({
            systemId: reqSystemId,
            releaseTrainId: reqReleaseTrainId || undefined,
            qaSignOffId: reqQaSignOffId || undefined,
            versionTag: reqVersionTag || undefined,
            commitSha: reqCommitSha || undefined,
            notes: reqNotes || undefined,
          }),
        },
      );
      setShowRequestModal(false);
      setFeedback({
        type: 'success',
        text: `Created deployment ${res.deployment.code} (PENDING_APPROVAL) and submitted polymorphic DEPLOYMENT approval request.`,
      });
      await loadData();
    } catch (err) {
      setFeedback({ type: 'error', text: (err as Error).message });
    } finally {
      setBusyId(null);
    }
  };

  const handleExecuteSync = async (dep: DeploymentItem) => {
    setBusyId(dep.id);
    setFeedback(null);
    try {
      await apiFetch(`/infra/deployments/${dep.id}/sync`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      setFeedback({
        type: 'success',
        text: `Production CD Sync SUCCEEDED for ${dep.code}! ${dep.system.code} is now SYNCED @ ${dep.commitSha.slice(0, 8)}.`,
      });
      await loadData();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: (err as Error).message || 'CD Sync blocked by governance gate',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleOneClickRollback = async (dep: DeploymentItem) => {
    setBusyId(dep.id);
    setFeedback(null);
    try {
      const res = await apiFetch<{
        rollbackDeployment: { code: string; commitSha: string };
      }>(`/infra/deployments/${dep.id}/rollback`, {
        method: 'POST',
        body: JSON.stringify({
          reason: `1-Click SRE Rollback from console for ${dep.code}`,
        }),
      });
      setFeedback({
        type: 'success',
        text: `Executed 1-Click Rollback (${res.rollbackDeployment.code}) — reverted ${dep.system.code} liveCommitSha to ${res.rollbackDeployment.commitSha.slice(0, 8)} (SYNCED).`,
      });
      await loadData();
    } catch (err) {
      setFeedback({ type: 'error', text: (err as Error).message });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <InfraWorkspaceHeader
        title="Gated Production CD Sync & 1-Click Rollback Console"
        subtitle="Production rollouts require triple-gate verification: QA Release Sign-off + Polymorphic DEPLOYMENT Approval + Zero-Critical Security Gate."
        actions={
          <>
            <Button variant="outline" size="sm" onClick={loadData} disabled={loading}>
              <RefreshCw className={cn('h-3.5 w-3.5', loading && 'animate-spin')} />
              Refresh Console
            </Button>
            <Button size="sm" onClick={() => setShowRequestModal(true)}>
              <Plus className="h-3.5 w-3.5" />
              Request Deployment Approval
            </Button>
          </>
        }
      />

      {feedback && (
        <div
          className={cn(
            'flex items-center justify-between rounded-xl border px-4 py-3 text-xs font-medium',
            feedback.type === 'success'
              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
              : 'border-destructive/40 bg-destructive/10 text-destructive',
          )}
        >
          <span>{feedback.text}</span>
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
        <div className="space-y-4">
          {deployments.map((dep) => {
            const isSynced = dep.status === 'SUCCEEDED';
            const isBusy = busyId === dep.id;
            return (
              <Card
                key={dep.id}
                className={cn(
                  'transition-all',
                  dep.gates.canSync && !isSynced && 'border-emerald-500/45',
                )}
              >
                <CardHeader className="pb-3">
                  <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-bold text-primary">
                          {dep.code}
                        </span>
                        {dep.isRollback && (
                          <Badge variant="secondary" className="gap-1">
                            <RotateCcw className="h-3 w-3" />
                            ROLLBACK
                          </Badge>
                        )}
                        <Badge className={deploymentStatusBadge(dep.status)}>
                          {dep.status}
                        </Badge>
                        {dep.versionTag && (
                          <Badge variant="outline" className="font-mono">
                            {dep.versionTag}
                          </Badge>
                        )}
                        <Badge className={syncBadgeClass(dep.system.syncStatus)}>
                          Cluster: {dep.system.syncStatus}
                        </Badge>
                      </div>
                      <CardTitle className="text-base">
                        {dep.system.code} — {dep.system.name}
                      </CardTitle>
                      <CardDescription className="text-xs">
                        Governing Repo:{' '}
                        <code className="font-mono text-foreground">
                          {dep.system.governingRepo.fullName}
                        </code>
                        {dep.releaseTrain ? ` • Release Train ${dep.releaseTrain.code}` : ''}
                      </CardDescription>
                    </div>

                    {/* Action Buttons: Execute CD Sync + 1-Click Rollback */}
                    <div className="flex flex-wrap items-center gap-2">
                      {!isSynced && (
                        <Button
                          size="sm"
                          variant={dep.gates.canSync ? 'default' : 'outline'}
                          disabled={isBusy}
                          onClick={() => handleExecuteSync(dep)}
                          title={
                            dep.gates.canSync
                              ? 'All 3 governance gates passed — execute CD sync'
                              : dep.gates.blockingReasons.join(' | ')
                          }
                        >
                          {dep.gates.canSync ? (
                            <Rocket className="h-3.5 w-3.5" />
                          ) : (
                            <Lock className="h-3.5 w-3.5 text-amber-500" />
                          )}
                          Execute CD Sync
                        </Button>
                      )}

                      {dep.previousCommitSha && (
                        <Button
                          size="sm"
                          variant="destructive"
                          disabled={isBusy}
                          onClick={() => handleOneClickRollback(dep)}
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          1-Click Rollback
                        </Button>
                      )}
                    </div>
                  </div>
                </CardHeader>

                <CardContent className="space-y-4 text-xs">
                  {/* Visual 3-Gate Verification Matrix */}
                  <div className="grid gap-3 md:grid-cols-3">
                    {/* Gate 1: QA Sign-off */}
                    <div
                      className={cn(
                        'rounded-xl border p-3',
                        dep.gates.qaSignOffPassed
                          ? 'border-emerald-500/35 bg-emerald-500/5'
                          : 'border-amber-500/40 bg-amber-500/5',
                      )}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-foreground">1. QA Sign-off Gate</span>
                        {dep.gates.qaSignOffPassed ? (
                          <Badge variant="success" className="gap-1">
                            <CheckCircle2 className="h-3 w-3" />
                            PASSED
                          </Badge>
                        ) : (
                          <Badge variant="warning">REQUIRED</Badge>
                        )}
                      </div>
                      <p className="mt-1 text-[11px] text-muted-foreground">
                        {dep.gates.resolvedQaSignOffCode
                          ? `Checklist ${dep.gates.resolvedQaSignOffCode} verified`
                          : 'Mandatory QA Release Checklist pending'}
                      </p>
                      <Link
                        href="/ws/qa/sign-off"
                        className="mt-1 inline-block text-[11px] font-medium text-primary hover:underline"
                      >
                        Inspect QA Sign-off &rarr;
                      </Link>
                    </div>

                    {/* Gate 2: Polymorphic DEPLOYMENT Approval */}
                    <div
                      className={cn(
                        'rounded-xl border p-3',
                        dep.gates.approvalPassed
                          ? 'border-emerald-500/35 bg-emerald-500/5'
                          : 'border-amber-500/40 bg-amber-500/5',
                      )}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-foreground">
                          2. DEPLOYMENT Approval
                        </span>
                        {dep.gates.approvalPassed ? (
                          <Badge variant="success" className="gap-1">
                            <CheckCircle2 className="h-3 w-3" />
                            APPROVED
                          </Badge>
                        ) : (
                          <Badge variant="warning">
                            {dep.approvalRequest?.status || 'PENDING'}
                          </Badge>
                        )}
                      </div>
                      <p className="mt-1 text-[11px] text-muted-foreground">
                        {dep.approvalRequest
                          ? `Workflow Step ${dep.approvalRequest.currentStep}/${dep.approvalRequest.totalSteps}`
                          : 'No approval request linked'}
                      </p>
                      <Link
                        href="/ws/exec/approvals"
                        className="mt-1 inline-block text-[11px] font-medium text-primary hover:underline"
                      >
                        Open Approval Inbox &rarr;
                      </Link>
                    </div>

                    {/* Gate 3: Zero-Critical Security Gate */}
                    <div
                      className={cn(
                        'rounded-xl border p-3',
                        dep.gates.securityGatePassed
                          ? 'border-emerald-500/35 bg-emerald-500/5'
                          : 'border-red-500/40 bg-red-500/5',
                      )}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-foreground">
                          3. Zero-Critical Security Gate
                        </span>
                        {dep.gates.securityGatePassed ? (
                          <Badge variant="success" className="gap-1">
                            <ShieldCheck className="h-3 w-3" />
                            CLEAN
                          </Badge>
                        ) : (
                          <Badge variant="destructive" className="gap-1">
                            <ShieldAlert className="h-3 w-3" />
                            BLOCKED
                          </Badge>
                        )}
                      </div>
                      <p className="mt-1 text-[11px] text-muted-foreground">
                        {dep.gates.openCriticalVulns} open CRITICAL finding(s) on governing repo
                      </p>
                      <Link
                        href="/ws/sec/security-gates"
                        className="mt-1 inline-block text-[11px] font-medium text-primary hover:underline"
                      >
                        Inspect Security Gate &rarr;
                      </Link>
                    </div>
                  </div>

                  {/* Commit Transition Info */}
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-muted/20 px-3 py-2 text-[11px]">
                    <div className="flex flex-wrap items-center gap-2 font-mono">
                      <GitCommit className="h-3.5 w-3.5 text-muted-foreground" />
                      <span className="text-muted-foreground">
                        Prev SHA: {dep.previousCommitSha ? dep.previousCommitSha.slice(0, 10) : '—'}
                      </span>
                      <span>&rarr;</span>
                      <span className="font-semibold text-foreground">
                        Target SHA: {dep.commitSha.slice(0, 10)}
                      </span>
                    </div>
                    <div className="text-muted-foreground">
                      Initiated by {dep.deployedBy.fullName}
                      {dep.deployedAt
                        ? ` • Synced ${new Date(dep.deployedAt).toLocaleString()}`
                        : ''}
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Request Deployment Approval Modal */}
      {showRequestModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-lg rounded-xl border bg-card p-6 shadow-xl">
            <div className="flex items-center justify-between border-b pb-3">
              <div>
                <h2 className="text-base font-bold">
                  Request Production Deployment Approval
                </h2>
                <p className="text-xs text-muted-foreground">
                  Creates a PENDING_APPROVAL deployment and triggers the 2-step DEPLOYMENT workflow
                  (QA_LEAD &rarr; INFRA_LEAD).
                </p>
              </div>
              <Button variant="ghost" size="icon" onClick={() => setShowRequestModal(false)}>
                <X className="h-4 w-4" />
              </Button>
            </div>

            <form onSubmit={handleRequestDeployment} className="mt-4 space-y-3.5 text-xs">
              <div className="space-y-1">
                <Label className="text-xs">Target Managed System *</Label>
                <select
                  required
                  value={reqSystemId}
                  onChange={(e) => {
                    setReqSystemId(e.target.value);
                    const s = systems.find((item) => item.id === e.target.value);
                    if (s) setReqCommitSha(s.desiredCommitSha);
                  }}
                  className="h-9 w-full rounded-md border border-input bg-background px-3 text-xs"
                >
                  {systems.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.code} — {s.name} ({s.syncStatus})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs">Release Train</Label>
                  <select
                    value={reqReleaseTrainId}
                    onChange={(e) => setReqReleaseTrainId(e.target.value)}
                    className="h-9 w-full rounded-md border border-input bg-background px-3 text-xs"
                  >
                    <option value="">— Auto-link latest —</option>
                    {catalog.releaseTrains.map((rt) => (
                      <option key={rt.id} value={rt.id}>
                        {rt.code} ({rt.versionTag})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">QA Release Sign-off</Label>
                  <select
                    value={reqQaSignOffId}
                    onChange={(e) => setReqQaSignOffId(e.target.value)}
                    className="h-9 w-full rounded-md border border-input bg-background px-3 text-xs"
                  >
                    <option value="">— Auto-link latest —</option>
                    {catalog.qaSignOffs.map((qa) => (
                      <option key={qa.id} value={qa.id}>
                        {qa.code} ({qa.status})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs">Version Tag</Label>
                  <Input
                    value={reqVersionTag}
                    onChange={(e) => setReqVersionTag(e.target.value)}
                    placeholder="v2.4.2"
                    className="font-mono text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Target Commit SHA</Label>
                  <Input
                    value={reqCommitSha}
                    onChange={(e) => setReqCommitSha(e.target.value)}
                    className="font-mono text-xs"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <Label className="text-xs">Deployment Summary &amp; Rollback Plan</Label>
                <textarea
                  rows={2}
                  value={reqNotes}
                  onChange={(e) => setReqNotes(e.target.value)}
                  className="w-full rounded-md border border-input bg-background p-2 text-xs"
                />
              </div>

              <div className="flex justify-end gap-2 border-t pt-3">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowRequestModal(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={busyId === 'request'}>
                  Submit DEPLOYMENT Request
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
