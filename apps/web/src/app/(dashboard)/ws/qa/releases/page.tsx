'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  Bug,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  FlaskConical,
  GitBranch,
  GitCommit,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  Rocket,
  Server,
  Snowflake,
  Unlock,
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
  formatFreezeCountdown,
  QaCatalogResponse,
  releaseStatusBadgeVariant,
  ReleaseTrainItem,
  ReleaseTrainStatus,
  shortSha,
} from '../qa-types';

const TRAIN_STATUS_ORDER: ReleaseTrainStatus[] = [
  'PLANNED',
  'FROZEN',
  'TESTING',
  'READY_FOR_DEPLOY',
  'RELEASED',
];

export default function QaReleaseTrainsPage() {
  const { hasPermission } = useAuth();
  const canWriteQa = hasPermission('qa:write');

  const [trains, setTrains] = useState<ReleaseTrainItem[]>([]);
  const [catalog, setCatalog] = useState<QaCatalogResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  // Create Release Train Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [name, setName] = useState('');
  const [versionTag, setVersionTag] = useState('v2.5.0');
  const [releaseBranch, setReleaseBranch] = useState('release/v2.5.0');
  const [targetSystemId, setTargetSystemId] = useState('');
  const [repoId, setRepoId] = useState('');
  const [plannedDate, setPlannedDate] = useState(() => {
    const d = new Date(Date.now() + 5 * 86_400_000);
    return d.toISOString().slice(0, 16);
  });
  const [freezeDate, setFreezeDate] = useState(() => {
    const d = new Date(Date.now() + 2 * 86_400_000);
    return d.toISOString().slice(0, 16);
  });
  const [notes, setNotes] = useState('');
  const [creating, setCreating] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [trainsData, catalogData] = await Promise.all([
        apiFetch<ReleaseTrainItem[]>('/qa/releases'),
        apiFetch<QaCatalogResponse>('/qa/catalog').catch(() => null),
      ]);
      setTrains(Array.isArray(trainsData) ? trainsData : []);
      if (catalogData) {
        setCatalog(catalogData);
        const defaultSys = catalogData.systems[0];
        if (defaultSys) {
          setTargetSystemId((prev) => prev || defaultSys.id);
        }
        if (catalogData.repos[0]) {
          const engRepo =
            catalogData.repos.find((r) => r.orgName === 'eng-prod') ||
            catalogData.repos[0];
          setRepoId((prev) => prev || engRepo.id);
        }
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to load QA Release Trains.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const stats = useMemo(() => {
    const total = trains.length;
    const ready = trains.filter(
      (t) => t.status === 'READY_FOR_DEPLOY' || t.status === 'RELEASED',
    ).length;
    const frozen = trains.filter((t) => t.status === 'FROZEN').length;
    const blockers = trains.reduce(
      (acc, t) => acc + (t.blockerDefectsCount || 0),
      0,
    );
    return { total, ready, frozen, blockers };
  }, [trains]);

  const handleToggleFreeze = async (train: ReleaseTrainItem) => {
    setUpdatingId(train.id);
    setError(null);
    try {
      await apiFetch(`/qa/releases/${train.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ toggleFreeze: true }),
      });
      await loadData();
    } catch (err: any) {
      setError(err?.message || 'Failed to toggle branch freeze.');
    } finally {
      setUpdatingId(null);
    }
  };

  const handleTransitionStatus = async (
    trainId: string,
    nextStatus: ReleaseTrainStatus,
  ) => {
    setUpdatingId(trainId);
    setError(null);
    try {
      await apiFetch(`/qa/releases/${trainId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      await loadData();
    } catch (err: any) {
      setError(err?.message || 'Failed to update Release Train status.');
    } finally {
      setUpdatingId(null);
    }
  };

  const handleCreateTrain = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !versionTag.trim()) return;
    setCreating(true);
    setError(null);
    try {
      await apiFetch('/qa/releases', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          versionTag: versionTag.trim(),
          releaseBranch: releaseBranch.trim() || 'release/main',
          targetSystemId: targetSystemId || undefined,
          repoId: repoId || undefined,
          freezeAt: freezeDate ? new Date(freezeDate).toISOString() : undefined,
          plannedReleaseAt: new Date(plannedDate).toISOString(),
          notes: notes.trim() || undefined,
        }),
      });
      setModalOpen(false);
      setName('');
      setNotes('');
      await loadData();
    } catch (err: any) {
      setError(err?.message || 'Failed to create Release Train.');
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
            <Badge variant="outline" className="font-mono text-xs">
              QA-REL
            </Badge>
            <span className="text-xs text-muted-foreground">
              Gitea Organization: <code className="font-mono">qa-rel</code>
            </span>
          </div>
          <h1 className="mt-1 text-2xl font-bold tracking-tight">
            Release Train Calendar & Branch Freeze Tracker
          </h1>
          <p className="text-sm text-muted-foreground">
            Coordinate release candidate SHAs, code-freeze windows, E2E verification, and Production CD readiness.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={loadData} disabled={loading}>
            <RefreshCw className={cn('h-4 w-4', loading && 'animate-spin')} />
            Refresh
          </Button>
          <Button variant="outline" size="sm" asChild>
            <Link href="/ws/qa/test-runs">
              <FlaskConical className="h-4 w-4" />
              Test Runs
            </Link>
          </Button>
          <Button variant="outline" size="sm" asChild>
            <Link href="/ws/qa/sign-off">
              <ClipboardCheck className="h-4 w-4" />
              QA Sign-Off
            </Link>
          </Button>
          {canWriteQa && (
            <Button size="sm" onClick={() => setModalOpen(true)}>
              <Plus className="h-4 w-4" />
              Create Release Train
            </Button>
          )}
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Active Release Trains</CardDescription>
            <CardTitle className="text-2xl">{stats.total}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Governed by QA-REL release schedule
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Ready for Production CD</CardDescription>
            <CardTitle className="text-2xl text-emerald-600 dark:text-emerald-400">
              {stats.ready}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            QA Sign-Off approved & candidate SHA locked
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Frozen Release Branches</CardDescription>
            <CardTitle className="text-2xl text-amber-600 dark:text-amber-400">
              {stats.frozen}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Hotfix-only branch policy active
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Open Blocker Defects</CardDescription>
            <CardTitle
              className={cn(
                'text-2xl',
                stats.blockers > 0 ? 'text-rose-600' : 'text-emerald-600',
              )}
            >
              {stats.blockers}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Must be 0 before QA Release Sign-Off
          </CardContent>
        </Card>
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>QA Release Management Error</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {/* Release Train Cards */}
      {loading ? (
        <div className="flex items-center justify-center py-16 text-muted-foreground">
          <Loader2 className="mr-2 h-5 w-5 animate-spin" />
          Loading Release Train calendar...
        </div>
      ) : trains.length === 0 ? (
        <Card>
          <CardContent className="py-14 text-center text-sm text-muted-foreground">
            No Release Trains registered yet. Click &ldquo;Create Release Train&rdquo; to schedule a release.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {trains.map((train) => {
            const isFrozen =
              train.status === 'FROZEN' ||
              (train.freezeAt ? new Date(train.freezeAt).getTime() <= Date.now() : false);

            return (
              <Card key={train.id}>
                <CardHeader className="pb-3">
                  <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="outline" className="font-mono">
                          {train.code}
                        </Badge>
                        <Badge className="font-mono">{train.versionTag}</Badge>
                        <Badge variant={releaseStatusBadgeVariant(train.status)}>
                          {train.status}
                        </Badge>
                        {train.latestSignOff?.status === 'APPROVED' && (
                          <Badge variant="success">
                            <CheckCircle2 className="mr-1 h-3 w-3" />
                            QA Signed Off ({train.latestSignOff.code})
                          </Badge>
                        )}
                      </div>
                      <CardTitle className="mt-2 text-lg">{train.name}</CardTitle>
                      {train.notes && (
                        <CardDescription className="mt-1">
                          {train.notes}
                        </CardDescription>
                      )}
                    </div>

                    {canWriteQa && (
                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={updatingId === train.id}
                          onClick={() => handleToggleFreeze(train)}
                        >
                          {train.status === 'FROZEN' ? (
                            <>
                              <Unlock className="h-3.5 w-3.5" />
                              Unfreeze → Testing
                            </>
                          ) : (
                            <>
                              <Snowflake className="h-3.5 w-3.5 text-sky-500" />
                              Freeze Branch
                            </>
                          )}
                        </Button>

                        <select
                          aria-label={`Transition status for ${train.code}`}
                          value={train.status}
                          disabled={updatingId === train.id}
                          onChange={(e) =>
                            handleTransitionStatus(
                              train.id,
                              e.target.value as ReleaseTrainStatus,
                            )
                          }
                          className="h-8 rounded-md border bg-background px-2.5 text-xs font-medium"
                        >
                          {TRAIN_STATUS_ORDER.map((st) => (
                            <option key={st} value={st}>
                              Status: {st}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>
                </CardHeader>

                <CardContent className="space-y-4">
                  {/* Metadata Grid */}
                  <div className="grid grid-cols-1 gap-3 rounded-lg border bg-muted/25 p-3.5 text-xs sm:grid-cols-2 lg:grid-cols-4">
                    <div className="space-y-1">
                      <span className="text-muted-foreground flex items-center gap-1">
                        <Server className="h-3.5 w-3.5" />
                        Target Managed System
                      </span>
                      <p className="font-semibold">
                        {train.targetSystem
                          ? `${train.targetSystem.code} (${train.targetSystem.environment})`
                          : 'Unassigned'}
                      </p>
                      {train.targetSystem && (
                        <p className="font-mono text-[11px] text-muted-foreground">
                          Sync: {train.targetSystem.syncStatus}
                        </p>
                      )}
                    </div>

                    <div className="space-y-1">
                      <span className="text-muted-foreground flex items-center gap-1">
                        <GitBranch className="h-3.5 w-3.5" />
                        Release Branch & Candidate SHA
                      </span>
                      <p className="font-mono font-semibold">{train.releaseBranch}</p>
                      <p className="inline-flex items-center gap-1 font-mono text-[11px] text-muted-foreground">
                        <GitCommit className="h-3 w-3" />
                        SHA: {shortSha(train.candidateCommitSha)}
                      </p>
                    </div>

                    <div className="space-y-1">
                      <span className="text-muted-foreground flex items-center gap-1">
                        <Lock className="h-3.5 w-3.5" />
                        Branch Freeze Window
                      </span>
                      <p
                        className={cn(
                          'font-semibold',
                          isFrozen ? 'text-amber-600 dark:text-amber-400' : '',
                        )}
                      >
                        {formatFreezeCountdown(train.freezeAt)}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {train.freezeAt
                          ? new Date(train.freezeAt).toLocaleString()
                          : 'Manual freeze'}
                      </p>
                    </div>

                    <div className="space-y-1">
                      <span className="text-muted-foreground flex items-center gap-1">
                        <CalendarClock className="h-3.5 w-3.5" />
                        Planned Production Window
                      </span>
                      <p className="font-semibold">
                        {new Date(train.plannedReleaseAt).toLocaleString()}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        Lead: {train.manager?.fullName || 'QA Lead'}
                      </p>
                    </div>
                  </div>

                  {/* Pipeline Progress Stepper + Quick Links */}
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                      {TRAIN_STATUS_ORDER.map((step, i) => {
                        const currentIdx = TRAIN_STATUS_ORDER.indexOf(train.status);
                        const reached = currentIdx >= i;
                        return (
                          <React.Fragment key={step}>
                            <span
                              className={cn(
                                'rounded-full border px-2.5 py-0.5 font-mono font-semibold',
                                reached
                                  ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                  : 'text-muted-foreground',
                              )}
                            >
                              {step}
                            </span>
                            {i < TRAIN_STATUS_ORDER.length - 1 && (
                              <span className="text-muted-foreground">→</span>
                            )}
                          </React.Fragment>
                        );
                      })}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <Badge variant="secondary">
                        <FlaskConical className="mr-1 h-3 w-3" />
                        {train.testSuiteRuns?.length ?? 0} Suite Run(s)
                      </Badge>
                      <Badge
                        variant={
                          train.blockerDefectsCount > 0
                            ? 'destructive'
                            : train.openDefectsCount > 0
                              ? 'warning'
                              : 'success'
                        }
                      >
                        <Bug className="mr-1 h-3 w-3" />
                        {train.openDefectsCount} Open Defect(s)
                      </Badge>
                      <Button variant="outline" size="sm" asChild>
                        <Link href="/ws/qa/sign-off">
                          <Rocket className="h-3.5 w-3.5" />
                          Open Sign-Off Checklist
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

      {/* Create Release Train Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4">
          <div className="w-full max-w-lg rounded-xl border bg-background p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-semibold">Create Release Train</h2>
                <p className="text-xs text-muted-foreground">
                  Schedules a governed QA release window mapped to a Managed System and Git repository.
                </p>
              </div>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setModalOpen(false)}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>

            <form onSubmit={handleCreateTrain} className="mt-4 space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2 space-y-1.5">
                  <Label htmlFor="rel-name">Release Train Name *</Label>
                  <Input
                    id="rel-name"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="January 2027 Payment Settlement Release"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="rel-ver">Version Tag *</Label>
                  <Input
                    id="rel-ver"
                    required
                    value={versionTag}
                    onChange={(e) => setVersionTag(e.target.value)}
                    className="font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="rel-sys">Target Managed System</Label>
                  <select
                    id="rel-sys"
                    value={targetSystemId}
                    onChange={(e) => setTargetSystemId(e.target.value)}
                    className="h-9 w-full rounded-md border bg-background px-2.5 text-xs"
                  >
                    <option value="">— Optional —</option>
                    {(catalog?.systems || []).map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.code} — {s.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="rel-repo">Governing Repository</Label>
                  <select
                    id="rel-repo"
                    value={repoId}
                    onChange={(e) => setRepoId(e.target.value)}
                    className="h-9 w-full rounded-md border bg-background px-2.5 text-xs"
                  >
                    <option value="">— Optional —</option>
                    {(catalog?.repos || []).map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.fullName}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <Label htmlFor="rel-branch">Release Branch</Label>
                  <Input
                    id="rel-branch"
                    value={releaseBranch}
                    onChange={(e) => setReleaseBranch(e.target.value)}
                    className="font-mono text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="rel-freeze">Branch Freeze At</Label>
                  <Input
                    id="rel-freeze"
                    type="datetime-local"
                    value={freezeDate}
                    onChange={(e) => setFreezeDate(e.target.value)}
                    className="text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="rel-plan">Planned Release *</Label>
                  <Input
                    id="rel-plan"
                    required
                    type="datetime-local"
                    value={plannedDate}
                    onChange={(e) => setPlannedDate(e.target.value)}
                    className="text-xs"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="rel-notes">Release Scope Notes</Label>
                <Input
                  id="rel-notes"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Summary of security fixes, migrations, and rollback strategy"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setModalOpen(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={creating || !name.trim()}>
                  {creating && <Loader2 className="h-4 w-4 animate-spin" />}
                  Schedule Release Train
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
