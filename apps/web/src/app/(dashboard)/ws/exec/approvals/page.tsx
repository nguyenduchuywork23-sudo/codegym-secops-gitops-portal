'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  ArrowUpRight,
  Check,
  CheckCircle2,
  Clock,
  Eye,
  GitPullRequest,
  Loader2,
  RefreshCw,
  Search,
  Workflow,
  X,
} from 'lucide-react';
import { ApprovalDecisionModal } from '@/app/(dashboard)/approvals/components/approval-decision-modal';
import { ApprovalDetailDrawer } from '@/app/(dashboard)/approvals/components/approval-detail-drawer';
import { StepProgressBar } from '@/app/(dashboard)/approvals/components/step-progress-bar';
import {
  ApprovalEntityType,
  ApprovalRequestItem,
  ApprovalStatus,
  ApprovalWorkflowItem,
  canUserDecideActiveStep,
  normalizeWorkflowSteps,
} from '@/app/(dashboard)/approvals/types';
import { Alert, AlertDescription } from '@/components/ui/alert';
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
import { useAuth } from '@/context/auth-context';
import { apiFetch } from '@/lib/api-client';

type StatusTab = 'PENDING' | 'APPROVED' | 'REJECTED' | 'ALL';
type EntityFilter = 'ALL' | ApprovalEntityType;

const STATUS_TABS: Array<{ key: StatusTab; label: string }> = [
  { key: 'PENDING', label: 'Pending' },
  { key: 'APPROVED', label: 'Approved' },
  { key: 'REJECTED', label: 'Rejected' },
  { key: 'ALL', label: 'All Requests' },
];

const ENTITY_FILTERS: Array<{ key: EntityFilter; label: string; wsHref?: string }> = [
  { key: 'ALL', label: 'All 4 Workflows' },
  { key: 'OFFER', label: 'ATS Offers (OFFER)', wsHref: '/ws/people/ats' },
  { key: 'DOCUMENT', label: 'DMS Docs (DOCUMENT)', wsHref: '/ws/people/dms' },
  { key: 'VULN_EXCEPTION', label: 'Risk Exceptions (VULN_EXCEPTION)', wsHref: '/ws/sec/vulnerabilities' },
  { key: 'DEPLOYMENT', label: 'CD Deployments (DEPLOYMENT)', wsHref: '/ws/infra/deployments' },
];

function resolveWorkspaceEntityHref(entityType: ApprovalEntityType): string {
  switch (entityType) {
    case 'OFFER':
      return '/ws/people/ats';
    case 'DOCUMENT':
      return '/ws/people/dms';
    case 'VULN_EXCEPTION':
      return '/ws/sec/vulnerabilities';
    case 'DEPLOYMENT':
      return '/ws/infra/deployments';
  }
}

export default function ExecPolymorphicApprovalsPage() {
  const { user } = useAuth();

  const [allRequests, setAllRequests] = useState<ApprovalRequestItem[]>([]);
  const [workflows, setWorkflows] = useState<ApprovalWorkflowItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [statusTab, setStatusTab] = useState<StatusTab>('PENDING');
  const [entityFilter, setEntityFilter] = useState<EntityFilter>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [showWorkflowsPanel, setShowWorkflowsPanel] = useState(false);

  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const [inspectedRequest, setInspectedRequest] = useState<ApprovalRequestItem | null>(null);
  const [decisionState, setDecisionState] = useState<{
    mode: 'APPROVE' | 'REJECT';
    request: ApprovalRequestItem;
  } | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [reqs, wfs] = await Promise.all([
        apiFetch<ApprovalRequestItem[]>('/approvals/requests'),
        apiFetch<ApprovalWorkflowItem[]>('/approvals/workflows').catch(() => []),
      ]);
      setAllRequests(reqs);
      setWorkflows(wfs);

      if (inspectedRequest) {
        const refreshed = reqs.find((r) => r.id === inspectedRequest.id);
        if (refreshed) {
          setInspectedRequest(refreshed);
        }
      }
    } catch (err: any) {
      setFeedback({
        type: 'error',
        message: err?.message || 'Failed to load polymorphic approval requests',
      });
    } finally {
      setLoading(false);
    }
  }, [inspectedRequest]);

  useEffect(() => {
    void loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const openDetailDrawer = async (req: ApprovalRequestItem) => {
    setInspectedRequest(req);
    try {
      const fresh = await apiFetch<ApprovalRequestItem>(`/approvals/requests/${req.id}`);
      setInspectedRequest(fresh);
    } catch {
      // Keep cached row
    }
  };

  const counts = useMemo(() => {
    const pending = allRequests.filter((r) => r.status === 'PENDING').length;
    const approved = allRequests.filter((r) => r.status === 'APPROVED').length;
    const rejected = allRequests.filter((r) => r.status === 'REJECTED').length;
    const actionable = allRequests.filter(
      (r) => canUserDecideActiveStep(r, user).allowed,
    ).length;
    return {
      PENDING: pending,
      APPROVED: approved,
      REJECTED: rejected,
      ALL: allRequests.length,
      actionable,
    };
  }, [allRequests, user]);

  const filteredRequests = useMemo(() => {
    return allRequests.filter((req) => {
      if (statusTab !== 'ALL' && req.status !== (statusTab as ApprovalStatus)) {
        return false;
      }
      if (entityFilter !== 'ALL' && req.entityType !== entityFilter) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const hay = [
          req.title,
          req.summary,
          req.entityId,
          req.entityType,
          req.requester?.fullName,
          req.requester?.email,
          req.workflow?.name,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allRequests, statusTab, entityFilter, searchQuery]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge className="bg-blue-600 font-mono text-xs text-white">EXEC-GRC</Badge>
            <h1 className="text-2xl font-bold tracking-tight">
              Unified Polymorphic Approval Inbox
            </h1>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Multi-step governance sign-off queue across all 4 enterprise workflows: `OFFER`, `DOCUMENT`, `VULN_EXCEPTION`, and `DEPLOYMENT`.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setShowWorkflowsPanel((v) => !v)}
          >
            <Workflow className="h-4 w-4" />
            {showWorkflowsPanel ? 'Hide Workflows' : `Workflows (${workflows.length})`}
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void loadData()}
            disabled={loading}
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
        </div>
      </div>

      {feedback && (
        <Alert variant={feedback.type === 'error' ? 'destructive' : 'success'}>
          {feedback.type === 'error' ? (
            <AlertCircle className="h-4 w-4" />
          ) : (
            <CheckCircle2 className="h-4 w-4" />
          )}
          <AlertDescription className="flex items-center justify-between">
            <span>{feedback.message}</span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="ml-3 text-xs underline opacity-80 hover:opacity-100"
            >
              Dismiss
            </button>
          </AlertDescription>
        </Alert>
      )}

      {/* KPI Metrics */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Actionable by You</p>
              <p className="mt-1 font-mono text-2xl font-bold">{counts.actionable}</p>
            </div>
            <div className="rounded-lg bg-primary/10 p-2.5 text-primary">
              <GitPullRequest className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Pending Queue</p>
              <p className="mt-1 font-mono text-2xl font-bold text-amber-600 dark:text-amber-400">
                {counts.PENDING}
              </p>
            </div>
            <div className="rounded-lg bg-amber-500/10 p-2.5 text-amber-600 dark:text-amber-400">
              <Clock className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Approved</p>
              <p className="mt-1 font-mono text-2xl font-bold text-emerald-600 dark:text-emerald-400">
                {counts.APPROVED}
              </p>
            </div>
            <div className="rounded-lg bg-emerald-500/10 p-2.5 text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Rejected</p>
              <p className="mt-1 font-mono text-2xl font-bold text-destructive">
                {counts.REJECTED}
              </p>
            </div>
            <div className="rounded-lg bg-destructive/10 p-2.5 text-destructive">
              <X className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Configured Workflows Panel */}
      {showWorkflowsPanel && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">
              Configured Polymorphic Workflows (`/api/approvals/workflows`)
            </CardTitle>
            <CardDescription>
              Step role gates enforced by `ApprovalEngineService` before domain event emission.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
            {workflows.map((wf) => {
              const steps = normalizeWorkflowSteps(wf.steps);
              return (
                <div key={wf.id} className="rounded-xl border bg-muted/20 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant="outline" className="font-mono text-[10px]">
                      {wf.entityType}
                    </Badge>
                    <Badge variant={wf.isActive ? 'success' : 'secondary'}>
                      {wf.isActive ? 'Active' : 'Inactive'}
                    </Badge>
                  </div>
                  <h4 className="mt-2 text-sm font-semibold">{wf.name}</h4>
                  <p className="font-mono text-[11px] text-muted-foreground">{wf.code}</p>
                  <div className="mt-3 space-y-1.5 border-t pt-2.5 text-xs">
                    {steps.map((s) => (
                      <div key={s.step} className="flex items-center justify-between gap-1">
                        <span className="truncate">
                          <strong>S{s.step}:</strong> {s.name}
                        </span>
                        {s.requiredRole && (
                          <code className="shrink-0 rounded bg-background px-1.5 py-0.5 text-[10px]">
                            {s.requiredRole}
                          </code>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}

      {/* Filter Bar */}
      <Card>
        <CardContent className="space-y-4 p-4">
          <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
            <div className="inline-flex flex-wrap gap-1 rounded-lg bg-muted p-1">
              {STATUS_TABS.map((tab) => {
                const active = statusTab === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setStatusTab(tab.key)}
                    className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition ${
                      active
                        ? 'bg-background text-foreground shadow-sm'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span className="rounded-full bg-muted px-1.5 py-0.2 font-mono text-[10px]">
                      {counts[tab.key]}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="relative w-full lg:w-80">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search title, entity ID, requester..."
                className="pl-9 text-xs"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {ENTITY_FILTERS.map((ef) => {
              const active = entityFilter === ef.key;
              return (
                <button
                  key={ef.key}
                  type="button"
                  data-testid={`entity-filter-${ef.key}`}
                  onClick={() => setEntityFilter(ef.key)}
                  className={`rounded-lg border px-2.5 py-1 font-mono text-xs font-medium transition ${
                    active
                      ? 'border-blue-600 bg-blue-600 text-white'
                      : 'border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground'
                  }`}
                >
                  {ef.label}
                </button>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Requests Queue */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">
            Approval Requests ({filteredRequests.length})
          </CardTitle>
          <CardDescription>
            Inspect multi-step state machines, approve/reject with audit comments, or jump to the originating department workspace.
          </CardDescription>
        </CardHeader>

        <CardContent>
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-12 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Loading polymorphic approval queue...
            </div>
          ) : filteredRequests.length === 0 ? (
            <div className="rounded-xl border border-dashed py-12 text-center text-sm text-muted-foreground">
              No approval requests match the selected status and entity filters.
            </div>
          ) : (
            <div className="divide-y">
              {filteredRequests.map((req) => {
                const access = canUserDecideActiveStep(req, user);
                const wsHref = resolveWorkspaceEntityHref(req.entityType);

                return (
                  <div
                    key={req.id}
                    className="flex flex-col justify-between gap-4 py-4 lg:flex-row lg:items-center"
                  >
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="outline" className="font-mono text-[10px]">
                          {req.entityType}
                        </Badge>
                        <Badge
                          variant={
                            req.status === 'APPROVED'
                              ? 'success'
                              : req.status === 'REJECTED'
                                ? 'destructive'
                                : 'warning'
                          }
                          className="font-mono text-[10px]"
                        >
                          {req.status} • Step {req.currentStep}/{req.totalSteps}
                        </Badge>
                        <Link
                          href={wsHref}
                          className="inline-flex items-center gap-0.5 text-[11px] font-medium text-blue-600 hover:underline dark:text-blue-400"
                        >
                          Origin Workspace
                          <ArrowUpRight className="h-3 w-3" />
                        </Link>
                      </div>

                      <div>
                        <h3 className="text-sm font-semibold">
                          {req.title || `${req.entityType} #${req.entityId.slice(0, 8)}`}
                        </h3>
                        {req.summary && (
                          <p className="mt-0.5 text-xs text-muted-foreground">{req.summary}</p>
                        )}
                      </div>

                      <StepProgressBar request={req} compact />

                      <p className="text-[11px] text-muted-foreground">
                        Requested by{' '}
                        <strong className="text-foreground">
                          {req.requester?.fullName || req.requesterId}
                        </strong>{' '}
                        • {new Date(req.createdAt).toLocaleString()}
                      </p>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => void openDetailDrawer(req)}
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Audit Trail ({req.logs?.length ?? 0})
                      </Button>

                      {req.status === 'PENDING' && (
                        <>
                          <Button
                            size="sm"
                            disabled={!access.allowed}
                            title={access.reason}
                            onClick={() => setDecisionState({ mode: 'APPROVE', request: req })}
                          >
                            <Check className="h-3.5 w-3.5" />
                            Approve
                          </Button>
                          <Button
                            size="sm"
                            variant="destructive"
                            disabled={!access.allowed}
                            title={access.reason}
                            onClick={() => setDecisionState({ mode: 'REJECT', request: req })}
                          >
                            <X className="h-3.5 w-3.5" />
                            Reject
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Audit Trail Drawer */}
      <ApprovalDetailDrawer
        request={inspectedRequest}
        user={user}
        onClose={() => setInspectedRequest(null)}
        onTriggerApprove={(req) => setDecisionState({ mode: 'APPROVE', request: req })}
        onTriggerReject={(req) => setDecisionState({ mode: 'REJECT', request: req })}
      />

      {/* Approve / Reject Modal */}
      <ApprovalDecisionModal
        open={Boolean(decisionState)}
        mode={decisionState?.mode ?? 'APPROVE'}
        request={decisionState?.request ?? null}
        onClose={() => setDecisionState(null)}
        onDecided={async () => {
          setFeedback({
            type: 'success',
            message:
              decisionState?.mode === 'REJECT'
                ? 'Approval request rejected and recorded in approval_logs.'
                : 'Approval request step approved and domain event emitted.',
          });
          await loadData();
        }}
      />
    </div>
  );
}
