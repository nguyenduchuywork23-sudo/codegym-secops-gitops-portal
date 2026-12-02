'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  AlertOctagon,
  Bug,
  CheckCircle2,
  ClipboardCheck,
  GitCommit,
  GitPullRequest,
  Loader2,
  Plus,
  RefreshCw,
  Search,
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
  QaCatalogResponse,
  QaDefectItem,
  QaDefectStatus,
  severityBadgeVariant,
  shortSha,
  VulnSeverity,
} from '../qa-types';

const DEFECT_STATUSES: QaDefectStatus[] = [
  'OPEN',
  'TRIAGED',
  'IN_PROGRESS',
  'FIXED_IN_PR',
  'VERIFIED',
  'WONT_FIX',
];

export default function QaDefectsTriagePage() {
  const { hasPermission } = useAuth();
  const canWriteQa = hasPermission('qa:write');

  const [defects, setDefects] = useState<QaDefectItem[]>([]);
  const [catalog, setCatalog] = useState<QaCatalogResponse | null>(null);
  const [statusFilter, setStatusFilter] = useState<'ALL' | QaDefectStatus>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Log Defect Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [stepsToReproduce, setStepsToReproduce] = useState('');
  const [severity, setSeverity] = useState<VulnSeverity>('HIGH');
  const [isBlocker, setIsBlocker] = useState(false);
  const [releaseTrainId, setReleaseTrainId] = useState('');
  const [pullRequestId, setPullRequestId] = useState('');
  const [assigneeId, setAssigneeId] = useState('');
  const [creating, setCreating] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const q = statusFilter !== 'ALL' ? `?status=${statusFilter}` : '';
      const [defectsData, catalogData] = await Promise.all([
        apiFetch<QaDefectItem[]>(`/qa/defects${q}`),
        apiFetch<QaCatalogResponse>('/qa/catalog').catch(() => null),
      ]);
      setDefects(Array.isArray(defectsData) ? defectsData : []);
      if (catalogData) {
        setCatalog(catalogData);
        const defaultTrain = catalogData.releaseTrains[0];
        if (defaultTrain) {
          setReleaseTrainId((prev) => prev || defaultTrain.id);
        }
        const defaultPr = catalogData.pullRequests[0];
        if (defaultPr) {
          setPullRequestId((prev) => prev || defaultPr.id);
        }
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to load QA regression defects.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filteredDefects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return defects;
    return defects.filter(
      (d) =>
        d.code.toLowerCase().includes(q) ||
        d.title.toLowerCase().includes(q) ||
        d.description.toLowerCase().includes(q),
    );
  }, [defects, searchQuery]);

  const stats = useMemo(() => {
    const total = defects.length;
    const open = defects.filter(
      (d) => d.status !== 'VERIFIED' && d.status !== 'WONT_FIX',
    ).length;
    const blockers = defects.filter(
      (d) => d.isBlocker && d.status !== 'VERIFIED' && d.status !== 'WONT_FIX',
    ).length;
    const verified = defects.filter((d) => d.status === 'VERIFIED').length;
    return { total, open, blockers, verified };
  }, [defects]);

  const handleUpdateStatus = async (defectId: string, status: QaDefectStatus) => {
    setUpdatingId(defectId);
    setError(null);
    try {
      await apiFetch(`/qa/defects/${defectId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      await loadData();
    } catch (err: any) {
      setError(err?.message || 'Failed to update defect workflow state.');
    } finally {
      setUpdatingId(null);
    }
  };

  const handleToggleBlocker = async (defect: QaDefectItem) => {
    setUpdatingId(defect.id);
    setError(null);
    try {
      await apiFetch(`/qa/defects/${defect.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isBlocker: !defect.isBlocker }),
      });
      await loadData();
    } catch (err: any) {
      setError(err?.message || 'Failed to update defect blocker flag.');
    } finally {
      setUpdatingId(null);
    }
  };

  const handleLogDefect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !description.trim()) return;
    setCreating(true);
    setError(null);
    try {
      await apiFetch('/qa/defects', {
        method: 'POST',
        body: JSON.stringify({
          title: title.trim(),
          description: description.trim(),
          stepsToReproduce: stepsToReproduce.trim() || undefined,
          severity,
          isBlocker,
          releaseTrainId: releaseTrainId || undefined,
          pullRequestId: pullRequestId || undefined,
          assigneeId: assigneeId || undefined,
        }),
      });
      setModalOpen(false);
      setTitle('');
      setDescription('');
      setStepsToReproduce('');
      setIsBlocker(false);
      await loadData();
    } catch (err: any) {
      setError(err?.message || 'Failed to log QA regression defect.');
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
              QA-REL · DEFECT TRIAGE
            </Badge>
            <span className="text-xs text-muted-foreground">
              OPEN → TRIAGED → IN_PROGRESS → FIXED_IN_PR → VERIFIED
            </span>
          </div>
          <h1 className="mt-1 text-2xl font-bold tracking-tight">
            Regression Defect Triage & PR Traceability
          </h1>
          <p className="text-sm text-muted-foreground">
            Track regression defects linked to Release Trains, Gitea Pull Requests, and commit SHAs.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={loadData} disabled={loading}>
            <RefreshCw className={cn('h-4 w-4', loading && 'animate-spin')} />
            Refresh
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
              Log Defect
            </Button>
          )}
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Total Tracked Defects</CardDescription>
            <CardTitle className="text-2xl">{stats.total}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Linked across active Release Trains
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Active / Unresolved</CardDescription>
            <CardTitle className="text-2xl text-amber-600 dark:text-amber-400">
              {stats.open}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            In triage, dev fix, or PR review
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Release Blockers</CardDescription>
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
            Automatically blocks QA Sign-Off approval
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>QA Verified Fixes</CardDescription>
            <CardTitle className="text-2xl text-emerald-600 dark:text-emerald-400">
              {stats.verified}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Confirmed in staging Playwright suite
          </CardContent>
        </Card>
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Defect Triage Error</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {/* Filter & Triage Table */}
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search defects by code (DEF-2026-001) or title..."
              className="pl-9"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(['ALL', ...DEFECT_STATUSES] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={cn(
                  'rounded-md border px-2.5 py-1 text-[11px] font-medium',
                  statusFilter === st
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:bg-muted',
                )}
              >
                {st}
              </button>
            ))}
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {loading ? (
            <div className="flex items-center justify-center py-14 text-muted-foreground">
              <Loader2 className="mr-2 h-5 w-5 animate-spin" />
              Loading regression defect backlog...
            </div>
          ) : filteredDefects.length === 0 ? (
            <div className="py-14 text-center text-sm text-muted-foreground">
              No regression defects match the selected filter.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-y bg-muted/40 text-[11px] uppercase text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3">Defect</th>
                    <th className="px-4 py-3">Severity / Blocker</th>
                    <th className="px-4 py-3">Release & PR / Commit</th>
                    <th className="px-4 py-3">Assignee</th>
                    <th className="px-4 py-3">Workflow Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {filteredDefects.map((defect) => (
                    <tr key={defect.id} className="hover:bg-muted/25">
                      <td className="px-4 py-3.5 max-w-sm">
                        <div className="flex items-center gap-2">
                          <Bug className="h-3.5 w-3.5 shrink-0 text-primary" />
                          <span className="font-mono font-semibold text-primary">
                            {defect.code}
                          </span>
                        </div>
                        <p className="mt-1 font-semibold text-sm text-foreground">
                          {defect.title}
                        </p>
                        <p className="mt-0.5 line-clamp-2 text-muted-foreground">
                          {defect.description}
                        </p>
                      </td>

                      <td className="px-4 py-3.5">
                        <div className="flex flex-col items-start gap-1.5">
                          <Badge variant={severityBadgeVariant(defect.severity)}>
                            {defect.severity}
                          </Badge>
                          {defect.isBlocker ? (
                            <Badge variant="destructive" className="text-[10px]">
                              <AlertOctagon className="mr-1 h-3 w-3" />
                              RELEASE BLOCKER
                            </Badge>
                          ) : (
                            canWriteQa && (
                              <button
                                type="button"
                                disabled={updatingId === defect.id}
                                onClick={() => handleToggleBlocker(defect)}
                                className="text-[11px] text-muted-foreground underline hover:text-foreground"
                              >
                                Mark Blocker
                              </button>
                            )
                          )}
                          {defect.isBlocker && canWriteQa && (
                            <button
                              type="button"
                              disabled={updatingId === defect.id}
                              onClick={() => handleToggleBlocker(defect)}
                              className="text-[11px] text-muted-foreground underline hover:text-foreground"
                            >
                              Clear Blocker
                            </button>
                          )}
                        </div>
                      </td>

                      <td className="px-4 py-3.5 space-y-1">
                        {defect.releaseTrain && (
                          <div className="font-mono font-medium">
                            {defect.releaseTrain.code} ({defect.releaseTrain.versionTag})
                          </div>
                        )}
                        <div className="flex flex-wrap items-center gap-2 text-muted-foreground">
                          {defect.pullRequest && (
                            <span className="inline-flex items-center gap-1 rounded bg-muted px-1.5 py-0.5 font-mono">
                              <GitPullRequest className="h-3 w-3" />
                              PR #{defect.pullRequest.giteaPrNumber}
                            </span>
                          )}
                          {defect.commitSha && (
                            <span className="inline-flex items-center gap-1 rounded bg-muted px-1.5 py-0.5 font-mono">
                              <GitCommit className="h-3 w-3" />
                              {shortSha(defect.commitSha)}
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="px-4 py-3.5">
                        <p className="font-medium">
                          {defect.assignee?.fullName || 'Unassigned'}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          Reporter: {defect.reporter?.fullName || 'QA'}
                        </p>
                      </td>

                      <td className="px-4 py-3.5">
                        {canWriteQa ? (
                          <select
                            aria-label={`Workflow status for ${defect.code}`}
                            value={defect.status}
                            disabled={updatingId === defect.id}
                            onChange={(e) =>
                              handleUpdateStatus(
                                defect.id,
                                e.target.value as QaDefectStatus,
                              )
                            }
                            className="h-8 rounded-md border bg-background px-2 font-mono text-xs font-semibold"
                          >
                            {DEFECT_STATUSES.map((st) => (
                              <option key={st} value={st}>
                                {st}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <Badge
                            variant={
                              defect.status === 'VERIFIED' ? 'success' : 'secondary'
                            }
                          >
                            {defect.status === 'VERIFIED' && (
                              <CheckCircle2 className="mr-1 h-3 w-3" />
                            )}
                            {defect.status}
                          </Badge>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Log Defect Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4">
          <div className="w-full max-w-lg rounded-xl border bg-background p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-semibold">Log QA Regression Defect</h2>
                <p className="text-xs text-muted-foreground">
                  Links regression evidence to a Release Train, Pull Request, and commit SHA.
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

            <form onSubmit={handleLogDefect} className="mt-4 space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="def-title">Defect Summary *</Label>
                <Input
                  id="def-title"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Invoice currency rounding mismatch on JPY settlement"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="def-desc">Observed vs Expected Behavior *</Label>
                <textarea
                  id="def-desc"
                  required
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe failure telemetry and environment..."
                  className="w-full rounded-md border border-input bg-background p-2.5 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="def-sev">Severity</Label>
                  <select
                    id="def-sev"
                    value={severity}
                    onChange={(e) => setSeverity(e.target.value as VulnSeverity)}
                    className="h-9 w-full rounded-md border bg-background px-2.5 text-xs"
                  >
                    <option value="CRITICAL">CRITICAL</option>
                    <option value="HIGH">HIGH</option>
                    <option value="MEDIUM">MEDIUM</option>
                    <option value="LOW">LOW</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="def-rel">Release Train</Label>
                  <select
                    id="def-rel"
                    value={releaseTrainId}
                    onChange={(e) => setReleaseTrainId(e.target.value)}
                    className="h-9 w-full rounded-md border bg-background px-2.5 text-xs"
                  >
                    <option value="">— Optional —</option>
                    {(catalog?.releaseTrains || []).map((rt) => (
                      <option key={rt.id} value={rt.id}>
                        {rt.code} ({rt.versionTag})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="def-pr">Linked Pull Request</Label>
                  <select
                    id="def-pr"
                    value={pullRequestId}
                    onChange={(e) => setPullRequestId(e.target.value)}
                    className="h-9 w-full rounded-md border bg-background px-2.5 text-xs"
                  >
                    <option value="">— Optional —</option>
                    {(catalog?.pullRequests || []).map((pr) => (
                      <option key={pr.id} value={pr.id}>
                        #{pr.giteaPrNumber} — {pr.title}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="def-user">Assign Engineer</Label>
                  <select
                    id="def-user"
                    value={assigneeId}
                    onChange={(e) => setAssigneeId(e.target.value)}
                    className="h-9 w-full rounded-md border bg-background px-2.5 text-xs"
                  >
                    <option value="">— Unassigned —</option>
                    {(catalog?.users || []).map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.fullName}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={isBlocker}
                  onChange={(e) => setIsBlocker(e.target.checked)}
                  className="h-4 w-4 rounded border-input"
                />
                Flag as Release Blocker (prevents QA Release Sign-Off until VERIFIED)
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setModalOpen(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={creating || !title.trim()}>
                  {creating && <Loader2 className="h-4 w-4 animate-spin" />}
                  Create Defect Ticket
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
