'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  GitBranch,
  GitMerge,
  GitPullRequest,
  Loader2,
  MessageSquare,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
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
import { DiffViewer } from '../../../components/diff-viewer';
import { RepoHeader } from '../../../components/repo-header';
import {
  GiteaBranchItem,
  pipelineBadgeVariant,
  PrReviewState,
  PullRequestDiffResponse,
  PullRequestItem,
  PullRequestStatus,
  SecurityGateEval,
  shortSha,
} from '../../../eng-types';

interface ListPullsResponse {
  repository: {
    id: string;
    name: string;
    slug: string;
    fullName: string;
    defaultBranch: string;
  };
  securityGate: SecurityGateEval;
  pullRequests: PullRequestItem[];
}

export default function EngRepoPullRequestsPage({
  params,
}: {
  params: { repo: string };
}) {
  const repoSlug = decodeURIComponent(params.repo);
  const { hasPermission } = useAuth();
  const canWrite = hasPermission('git:write');

  const [repoInfo, setRepoInfo] = useState<ListPullsResponse['repository'] | null>(null);
  const [gateOverview, setGateOverview] = useState<SecurityGateEval | null>(null);
  const [prs, setPrs] = useState<PullRequestItem[]>([]);
  const [branches, setBranches] = useState<GiteaBranchItem[]>([]);
  const [statusFilter, setStatusFilter] = useState<'ALL' | PullRequestStatus>('ALL');

  const [selectedPrNum, setSelectedPrNum] = useState<number | null>(null);
  const [prDetail, setPrDetail] = useState<PullRequestDiffResponse | null>(null);

  const [loadingList, setLoadingList] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  // Create Pull Request Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [creatingPr, setCreatingPr] = useState(false);
  const [prTitle, setPrTitle] = useState('');
  const [prBody, setPrBody] = useState('');
  const [prHead, setPrHead] = useState('');
  const [prBase, setPrBase] = useState('main');

  // Review Submission State
  const [reviewState, setReviewState] = useState<PrReviewState>('APPROVED');
  const [reviewBody, setReviewBody] = useState('');
  const [inlineFile, setInlineFile] = useState<string>('');
  const [inlineLine, setInlineLine] = useState<number | ''>('');
  const [submittingReview, setSubmittingReview] = useState(false);

  // Merge State
  const [mergeStyle, setMergeStyle] = useState<'merge' | 'squash' | 'rebase'>('merge');
  const [merging, setMerging] = useState(false);

  const loadPrDiff = useCallback(
    async (prNumber: number) => {
      setSelectedPrNum(prNumber);
      setLoadingDetail(true);
      try {
        const detail = await apiFetch<PullRequestDiffResponse>(
          `/eng/repos/${encodeURIComponent(repoSlug)}/pulls/${prNumber}/diff`,
        );
        setPrDetail(detail);
      } catch (err: any) {
        setError(err?.message || `Failed to load PR #${prNumber} diff`);
      } finally {
        setLoadingDetail(false);
      }
    },
    [repoSlug],
  );

  const loadPullRequests = useCallback(async () => {
    setLoadingList(true);
    setError(null);
    try {
      const qs = statusFilter !== 'ALL' ? `?status=${statusFilter}` : '';
      const [listRes, overviewRes] = await Promise.all([
        apiFetch<ListPullsResponse>(
          `/eng/repos/${encodeURIComponent(repoSlug)}/pulls${qs}`,
        ),
        apiFetch<{ branches: GiteaBranchItem[] }>(
          `/eng/repos/${encodeURIComponent(repoSlug)}/overview`,
        ).catch(() => ({ branches: [] })),
      ]);

      setRepoInfo(listRes.repository);
      setGateOverview(listRes.securityGate);
      setPrs(listRes.pullRequests || []);
      setBranches(overviewRes.branches || []);

      if (overviewRes.branches && overviewRes.branches.length > 0) {
        const nonMain = overviewRes.branches.find(
          (b) => b.name !== (listRes.repository.defaultBranch || 'main'),
        );
        setPrHead(nonMain?.name || overviewRes.branches[0]!.name);
        setPrBase(listRes.repository.defaultBranch || 'main');
      }

      const firstPr = listRes.pullRequests?.[0];
      if (firstPr) {
        const targetNum =
          selectedPrNum &&
          listRes.pullRequests.some((p) => p.giteaPrNumber === selectedPrNum)
            ? selectedPrNum
            : firstPr.giteaPrNumber;
        await loadPrDiff(targetNum);
      } else {
        setSelectedPrNum(null);
        setPrDetail(null);
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to load Pull Requests');
    } finally {
      setLoadingList(false);
    }
  }, [repoSlug, statusFilter, selectedPrNum, loadPrDiff]);

  useEffect(() => {
    loadPullRequests();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [repoSlug, statusFilter]);

  const handleCreatePr = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prTitle.trim() || !prHead.trim()) return;
    setCreatingPr(true);
    setError(null);
    try {
      const created = await apiFetch<PullRequestItem>(
        `/eng/repos/${encodeURIComponent(repoSlug)}/pulls`,
        {
          method: 'POST',
          body: JSON.stringify({
            title: prTitle.trim(),
            body: prBody.trim() || undefined,
            head: prHead.trim(),
            base: prBase.trim() || 'main',
          }),
        },
      );
      setCreateOpen(false);
      setPrTitle('');
      setPrBody('');
      setActionSuccess(`Opened Pull Request #${created.giteaPrNumber} in live Gitea.`);
      await loadPullRequests();
      await loadPrDiff(created.giteaPrNumber);
    } catch (err: any) {
      setError(err?.message || 'Failed to create Pull Request');
    } finally {
      setCreatingPr(false);
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPrNum || !reviewBody.trim()) return;
    setSubmittingReview(true);
    setError(null);
    setActionSuccess(null);
    try {
      await apiFetch(
        `/eng/repos/${encodeURIComponent(repoSlug)}/pulls/${selectedPrNum}/reviews`,
        {
          method: 'POST',
          body: JSON.stringify({
            state: reviewState,
            body: reviewBody.trim(),
            filePath: inlineFile.trim() || undefined,
            lineNumber: inlineLine ? Number(inlineLine) : undefined,
          }),
        },
      );
      setReviewBody('');
      setInlineFile('');
      setInlineLine('');
      setActionSuccess(`Submitted ${reviewState} review on PR #${selectedPrNum}.`);
      await loadPullRequests();
      await loadPrDiff(selectedPrNum);
    } catch (err: any) {
      setError(err?.message || 'Failed to submit Pull Request review');
    } finally {
      setSubmittingReview(false);
    }
  };

  const handleMergePr = async () => {
    if (!selectedPrNum) return;
    setMerging(true);
    setError(null);
    setActionSuccess(null);
    try {
      const res = await apiFetch<{
        mergedCommitSha: string;
        pipeline?: { code: string; status: string };
      }>(`/eng/repos/${encodeURIComponent(repoSlug)}/pulls/${selectedPrNum}/merge`, {
        method: 'POST',
        body: JSON.stringify({ mergeStyle }),
      });
      setActionSuccess(
        `Merged PR #${selectedPrNum} (${shortSha(res.mergedCommitSha)}) and triggered CI pipeline ${res.pipeline?.code || ''}!`,
      );
      await loadPullRequests();
      await loadPrDiff(selectedPrNum);
    } catch (err: any) {
      setError(err?.message || 'Security Gate or Gitea blocked Pull Request merge');
    } finally {
      setMerging(false);
    }
  };

  const activePr = prDetail?.pullRequest;
  const activeGate = prDetail?.securityGate ?? gateOverview;
  const openCount = prs.filter((p) => p.status === 'OPEN').length;

  return (
    <div className="space-y-5">
      <RepoHeader
        repoSlug={repoSlug}
        fullName={repoInfo?.fullName || `eng-prod/${repoSlug}`}
        defaultBranch={repoInfo?.defaultBranch}
        openPrCount={openCount}
        openVulnCount={gateOverview?.totalOpenVulns ?? 0}
        criticalVulnCount={gateOverview?.openCriticalVulns ?? 0}
        activeTab="pulls"
        actions={
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={loadPullRequests}
              disabled={loadingList}
            >
              <RefreshCw className={cn('h-3.5 w-3.5', loadingList && 'animate-spin')} />
              Refresh
            </Button>
            {canWrite && (
              <Button size="sm" onClick={() => setCreateOpen(true)}>
                <Plus className="h-4 w-4" />
                New Pull Request
              </Button>
            )}
          </div>
        }
      />

      {error && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Pull Request Gate / API Error</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {actionSuccess && (
        <Alert className="border-emerald-500/40 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200">
          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          <AlertTitle>GitOps Operation Succeeded</AlertTitle>
          <AlertDescription>{actionSuccess}</AlertDescription>
        </Alert>
      )}

      <div className="grid gap-5 lg:grid-cols-12">
        {/* Left Pull Request Selector List */}
        <Card className="lg:col-span-4">
          <CardHeader className="flex flex-row items-center justify-between border-b px-4 py-3">
            <div>
              <CardTitle className="text-sm">Pull Requests</CardTitle>
              <CardDescription className="text-xs">
                {prs.length} total in {repoSlug}
              </CardDescription>
            </div>
            <select
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as 'ALL' | PullRequestStatus)
              }
              className="h-8 rounded-md border bg-background px-2 text-xs"
            >
              <option value="ALL">All States</option>
              <option value="OPEN">OPEN</option>
              <option value="MERGED">MERGED</option>
              <option value="CLOSED">CLOSED</option>
            </select>
          </CardHeader>

          <CardContent className="max-h-[700px] divide-y overflow-y-auto p-0">
            {loadingList ? (
              <div className="flex items-center justify-center py-12">
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                <span className="text-xs text-muted-foreground">Loading PRs...</span>
              </div>
            ) : prs.length === 0 ? (
              <div className="p-8 text-center text-xs text-muted-foreground">
                No Pull Requests found for this repository.
              </div>
            ) : (
              prs.map((pr) => {
                const selected = pr.giteaPrNumber === selectedPrNum;
                return (
                  <button
                    key={pr.id}
                    type="button"
                    onClick={() => loadPrDiff(pr.giteaPrNumber)}
                    className={cn(
                      'flex w-full flex-col gap-1.5 px-4 py-3.5 text-left transition-colors',
                      selected ? 'bg-primary/10' : 'hover:bg-muted/60',
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-semibold text-sm leading-snug">
                        #{pr.giteaPrNumber} {pr.title}
                      </span>
                      <Badge
                        variant={
                          pr.status === 'MERGED'
                            ? 'secondary'
                            : pr.status === 'OPEN'
                              ? 'success'
                              : 'outline'
                        }
                      >
                        {pr.status}
                      </Badge>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-muted-foreground">
                      <span>
                        {pr.sourceBranch} → {pr.targetBranch}
                      </span>
                      <span>·</span>
                      <span>{pr.approvalsCount} approvals</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge
                        variant={pipelineBadgeVariant(pr.ciStatus)}
                        className="text-[10px]"
                      >
                        CI: {pr.ciStatus}
                      </Badge>
                      <Badge
                        variant={pr.effectiveGateBlocked ? 'destructive' : 'success'}
                        className="text-[10px]"
                      >
                        Gate: {pr.effectiveGateBlocked ? 'BLOCKED' : 'PASSED'}
                      </Badge>
                    </div>
                  </button>
                );
              })
            )}
          </CardContent>
        </Card>

        {/* Right Pull Request Detail, Security Gate, Unified/Split Diff & Review Console */}
        <div className="space-y-4 lg:col-span-8">
          {loadingDetail ? (
            <Card>
              <CardContent className="flex items-center justify-center py-20">
                <Loader2 className="mr-2 h-5 w-5 animate-spin text-primary" />
                <span className="text-sm text-muted-foreground">
                  Fetching live Gitea PR diff & Security Gate policy state...
                </span>
              </CardContent>
            </Card>
          ) : !activePr || !prDetail ? (
            <Card>
              <CardContent className="py-16 text-center text-sm text-muted-foreground">
                Select a Pull Request on the left or open a new Pull Request.
              </CardContent>
            </Card>
          ) : (
            <>
              {/* PR Metadata + CI & Security Gate Check Banner + Gated Merge Button */}
              <Card>
                <CardHeader className="border-b pb-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge
                          variant={
                            activePr.status === 'MERGED'
                              ? 'secondary'
                              : activePr.status === 'OPEN'
                                ? 'success'
                                : 'outline'
                          }
                        >
                          <GitPullRequest className="mr-1 h-3 w-3" />
                          {activePr.status}
                        </Badge>
                        <span className="font-mono text-xs text-muted-foreground">
                          PR #{activePr.giteaPrNumber}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded bg-muted px-2 py-0.5 font-mono text-xs">
                          <GitBranch className="h-3 w-3 text-primary" />
                          {activePr.sourceBranch} → {activePr.targetBranch}
                        </span>
                        <code className="font-mono text-xs text-muted-foreground">
                          ({shortSha(activePr.headCommitSha)})
                        </code>
                      </div>
                      <CardTitle className="text-lg">{activePr.title}</CardTitle>
                      {activePr.description && (
                        <CardDescription>{activePr.description}</CardDescription>
                      )}
                    </div>

                    <div className="text-right text-xs text-muted-foreground">
                      <div>Author: {activePr.author?.fullName}</div>
                      <div>Approvals: {activePr.approvalsCount}</div>
                    </div>
                  </div>
                </CardHeader>

                <CardContent className="space-y-4 pt-4">
                  {/* CI & Security Gate Check Banner */}
                  <div
                    className={cn(
                      'flex flex-col gap-3 rounded-lg border p-3.5 sm:flex-row sm:items-center sm:justify-between',
                      activeGate?.blocked
                        ? 'border-rose-500/40 bg-rose-500/10'
                        : 'border-emerald-500/40 bg-emerald-500/10',
                    )}
                  >
                    <div className="flex items-start gap-3">
                      {activeGate?.blocked ? (
                        <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
                      ) : (
                        <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
                      )}
                      <div className="space-y-1 text-xs">
                        <p className="font-semibold text-sm">
                          {activeGate?.blocked
                            ? `Security Gate BLOCKED (${activeGate.activePolicyCode || 'GATE-SEC-CRIT-01'})`
                            : `CI & Security Gate Checks PASSED (${activeGate?.activePolicyCode || 'GATE-SEC-CRIT-01'})`}
                        </p>
                        <p className="text-muted-foreground">
                          {activeGate?.blocked
                            ? activeGate.reason
                            : `CI Status: ${activePr.ciStatus} · Open Critical Vulns: ${activeGate?.openCriticalVulns ?? 0} · Open High Vulns: ${activeGate?.openHighVulns ?? 0}`}
                        </p>
                      </div>
                    </div>

                    {/* Gated Merge Action */}
                    {activePr.status === 'OPEN' && canWrite && (
                      <div className="flex items-center gap-2">
                        <select
                          value={mergeStyle}
                          onChange={(e) =>
                            setMergeStyle(
                              e.target.value as 'merge' | 'squash' | 'rebase',
                            )
                          }
                          className="h-8 rounded-md border bg-background px-2 text-xs"
                        >
                          <option value="merge">Merge commit</option>
                          <option value="squash">Squash & merge</option>
                          <option value="rebase">Rebase & merge</option>
                        </select>
                        <Button
                          size="sm"
                          variant={activeGate?.blocked ? 'destructive' : 'default'}
                          disabled={merging || Boolean(activeGate?.blocked)}
                          onClick={handleMergePr}
                        >
                          {merging ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : activeGate?.blocked ? (
                            <XCircle className="h-3.5 w-3.5" />
                          ) : (
                            <GitMerge className="h-3.5 w-3.5" />
                          )}
                          {activeGate?.blocked
                            ? 'Merge Blocked by Gate'
                            : 'Merge Pull Request'}
                        </Button>
                      </div>
                    )}
                  </div>

                  {/* Unified & Split Side-by-Side Diff Viewer */}
                  <DiffViewer
                    parsedFiles={prDetail.parsedFiles}
                    rawDiff={prDetail.diff}
                    onSelectInlineComment={(filePath, lineNumber) => {
                      setInlineFile(filePath);
                      setInlineLine(lineNumber);
                    }}
                  />
                </CardContent>
              </Card>

              {/* Review Comment Thread & Submit Review Form */}
              <Card>
                <CardHeader className="border-b pb-3">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <MessageSquare className="h-4 w-4 text-primary" />
                    Code Review Thread ({prDetail.reviews.length})
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4 pt-4">
                  {prDetail.reviews.length === 0 ? (
                    <p className="text-xs text-muted-foreground">
                      No review comments submitted yet on PR #{activePr.giteaPrNumber}.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {prDetail.reviews.map((rev) => (
                        <div
                          key={rev.id}
                          className="rounded-lg border bg-muted/20 p-3 text-xs space-y-1.5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-foreground">
                                {rev.reviewer.fullName}
                              </span>
                              <Badge
                                variant={
                                  rev.state === 'APPROVED'
                                    ? 'success'
                                    : rev.state === 'CHANGES_REQUESTED'
                                      ? 'destructive'
                                      : 'secondary'
                                }
                              >
                                {rev.state}
                              </Badge>
                              {rev.filePath && (
                                <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-[11px]">
                                  {rev.filePath}
                                  {rev.lineNumber ? `:${rev.lineNumber}` : ''}
                                </code>
                              )}
                            </div>
                            <span className="text-muted-foreground">
                              {new Date(rev.createdAt).toLocaleString()}
                            </span>
                          </div>
                          <p className="whitespace-pre-wrap text-foreground">
                            {rev.body}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}

                  {canWrite && (
                    <form
                      onSubmit={handleSubmitReview}
                      className="space-y-3 rounded-lg border bg-card p-3.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <Label className="text-xs font-semibold">
                          Submit Peer / Security Code Review
                        </Label>
                        {inlineFile && (
                          <div className="flex items-center gap-1.5 text-xs">
                            <Badge variant="outline" className="font-mono">
                              Inline: {inlineFile}:{inlineLine}
                            </Badge>
                            <button
                              type="button"
                              onClick={() => {
                                setInlineFile('');
                                setInlineLine('');
                              }}
                              className="text-muted-foreground hover:text-foreground"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
                      </div>

                      <textarea
                        required
                        rows={3}
                        value={reviewBody}
                        onChange={(e) => setReviewBody(e.target.value)}
                        placeholder="Document code review findings, @CheckResourceAcl verification, or requested fixes..."
                        className="w-full rounded-md border bg-background p-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-ring"
                      />

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          {(
                            [
                              'APPROVED',
                              'CHANGES_REQUESTED',
                              'COMMENTED',
                            ] as PrReviewState[]
                          ).map((st) => (
                            <button
                              key={st}
                              type="button"
                              onClick={() => setReviewState(st)}
                              className={cn(
                                'rounded-md border px-2.5 py-1 text-xs font-medium transition-colors',
                                reviewState === st
                                  ? 'border-primary bg-primary text-primary-foreground'
                                  : 'bg-background text-muted-foreground hover:text-foreground',
                              )}
                            >
                              {st === 'APPROVED'
                                ? 'Approve'
                                : st === 'CHANGES_REQUESTED'
                                  ? 'Request Changes'
                                  : 'Comment'}
                            </button>
                          ))}
                        </div>

                        <Button
                          type="submit"
                          size="sm"
                          disabled={submittingReview || !reviewBody.trim()}
                        >
                          {submittingReview && (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          )}
                          Submit Review
                        </Button>
                      </div>
                    </form>
                  )}
                </CardContent>
              </Card>
            </>
          )}
        </div>
      </div>

      {/* New Pull Request Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4">
          <Card className="w-full max-w-lg shadow-2xl">
            <CardHeader className="flex flex-row items-center justify-between border-b pb-3">
              <div>
                <CardTitle>Open Pull Request</CardTitle>
                <CardDescription>
                  Creates a live Pull Request in Gitea and runs automated CI + Security Gate evaluation.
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
            <form onSubmit={handleCreatePr}>
              <CardContent className="space-y-4 pt-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="pr-head">Source Branch (head)</Label>
                    {branches.length > 0 ? (
                      <select
                        id="pr-head"
                        value={prHead}
                        onChange={(e) => setPrHead(e.target.value)}
                        className="h-9 w-full rounded-md border bg-background px-2.5 font-mono text-xs"
                      >
                        {branches.map((b) => (
                          <option key={b.name} value={b.name}>
                            {b.name}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <Input
                        id="pr-head"
                        required
                        value={prHead}
                        onChange={(e) => setPrHead(e.target.value)}
                        placeholder="fix/invoice-idor-acl"
                      />
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="pr-base">Target Branch (base)</Label>
                    <Input
                      id="pr-base"
                      required
                      value={prBase}
                      onChange={(e) => setPrBase(e.target.value)}
                      className="font-mono text-xs"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="pr-title">Pull Request Title</Label>
                  <Input
                    id="pr-title"
                    required
                    value={prTitle}
                    onChange={(e) => setPrTitle(e.target.value)}
                    placeholder="fix(security): enforce ResourceAcl check on settlement route"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="pr-body">Description</Label>
                  <textarea
                    id="pr-body"
                    rows={4}
                    value={prBody}
                    onChange={(e) => setPrBody(e.target.value)}
                    placeholder="Summary of changes, test plan, and linked vulnerability/defect IDs..."
                    className="w-full rounded-md border bg-background p-2.5 text-xs"
                  />
                </div>

                <div className="flex justify-end gap-2 border-t pt-3">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setCreateOpen(false)}
                  >
                    Cancel
                  </Button>
                  <Button type="submit" disabled={creatingPr}>
                    {creatingPr && <Loader2 className="h-4 w-4 animate-spin" />}
                    Create Pull Request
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
