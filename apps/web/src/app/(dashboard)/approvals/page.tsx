'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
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
import { ApprovalDecisionModal } from './components/approval-decision-modal';
import { ApprovalDetailDrawer } from './components/approval-detail-drawer';
import { StepProgressBar } from './components/step-progress-bar';
import {
  ApprovalEntityType,
  ApprovalRequestItem,
  ApprovalStatus,
  ApprovalWorkflowItem,
  canUserDecideActiveStep,
  normalizeWorkflowSteps,
} from './types';

type StatusTab = 'PENDING' | 'APPROVED' | 'REJECTED' | 'ALL';
type EntityFilter = 'ALL' | ApprovalEntityType;

const STATUS_TABS: Array<{ key: StatusTab; label: string }> = [
  { key: 'PENDING', label: 'Pending' },
  { key: 'APPROVED', label: 'Approved' },
  { key: 'REJECTED', label: 'Rejected' },
  { key: 'ALL', label: 'All Requests' },
];

const ENTITY_FILTERS: Array<{ key: EntityFilter; label: string }> = [
  { key: 'ALL', label: 'All Entities' },
  { key: 'OFFER', label: 'ATS Offers' },
  { key: 'DOCUMENT', label: 'DMS Documents' },
  { key: 'VULN_EXCEPTION', label: 'Vuln Exceptions' },
  { key: 'DEPLOYMENT', label: 'CD Deployments' },
];

export default function ApprovalsPage() {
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

  // Detail drawer & Decision modal state
  const [inspectedRequest, setInspectedRequest] = useState<ApprovalRequestItem | null>(
    null,
  );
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
        message: err.message || 'Failed to load approval requests',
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
      // Keep list item if single fetch fails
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
          <h1 className="text-2xl font-bold tracking-tight">
            Polymorphic Approval Inbox
          </h1>
          <p className="text-sm text-muted-foreground">
            Centralized multi-step governance queue for Candidate Offers (`OFFER`), Official DMS Publications (`DOCUMENT`), and Risk Exceptions (`VULN_EXCEPTION`).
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

      {/* KPI Metrics Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Actionable by You</p>
              <p className="mt-1 text-2xl font-bold">{counts.actionable}</p>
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
              <p className="mt-1 text-2xl font-bold text-amber-600 dark:text-amber-400">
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
              <p className="mt-1 text-2xl font-bold text-emerald-600 dark:text-emerald-400">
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
              <p className="mt-1 text-2xl font-bold text-destructive">
                {counts.REJECTED}
              </p>
            </div>
            <div className="rounded-lg bg-destructive/10 p-2.5 text-destructive">
              <X className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Optional Active Workflow Definitions Panel */}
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
          <CardContent className="grid gap-3 md:grid-cols-3">
            {workflows.map((wf) => {
              const steps = normalizeWorkflowSteps(wf.steps);
              return (
                <div key={wf.id} className="rounded-xl border bg-muted/20 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant="outline">{wf.entityType}</Badge>
                    <Badge variant={wf.isActive ? 'success' : 'secondary'}>
                      {wf.isActive ? 'Active' : 'Inactive'}
                    </Badge>
                  </div>
                  <h4 className="mt-2 text-sm font-semibold">{wf.name}</h4>
                  <p className="font-mono text-[11px] text-muted-foreground">{wf.code}</p>
                  {wf.description && (
                    <p className="mt-1 text-xs text-muted-foreground">{wf.description}</p>
                  )}
                  <div className="mt-3 space-y-1.5 border-t pt-2.5 text-xs">
                    {steps.map((s) => (
                      <div key={s.step} className="flex items-center justify-between">
                        <span>
                          <strong>Step {s.step}:</strong> {s.name}
                        </span>
                        {s.requiredRole && (
                          <code className="rounded bg-background px-1.5 py-0.5 text-[10px]">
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

      {/* Filter Bar: Status Tabs + Entity Filter Pills + Search */}
      <Card>
        <CardContent className="space-y-4 p-4">
          <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
            {/* Status Tabs */}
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
                    <span
                      className={`rounded-full px-1.5 py-0.2 text-[10px] ${
                        active ? 'bg-primary/15 text-primary' : 'bg-background/60'
                      }`}
                    >
                      {counts[tab.key]}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Entity Type Filter Pills */}
            <div className="flex flex-wrap items-center gap-1.5">
              {ENTITY_FILTERS.map((ef) => {
                const active = entityFilter === ef.key;
                return (
                  <Button
                    key={ef.key}
                    type="button"
                    size="sm"
                    variant={active ? 'default' : 'outline'}
                    className="h-8 text-xs"
                    onClick={() => setEntityFilter(ef.key)}
                  >
                    {ef.label}
                  </Button>
                );
              })}
            </div>
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter requests by title, summary, requester, workflow, or entity ID..."
              className="pl-9"
            />
          </div>
        </CardContent>
      </Card>

      {/* Main Inbox List */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-lg">
                {STATUS_TABS.find((t) => t.key === statusTab)?.label} Queue
              </CardTitle>
              <CardDescription>
                Showing {filteredRequests.length} request(s)
                {entityFilter !== 'ALL' ? ` filtered by ${entityFilter}` : ''}
              </CardDescription>
            </div>
          </div>
        </CardHeader>

        <CardContent>
          {loading ? (
            <div className="flex items-center gap-2 py-10 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Loading approval inbox...
            </div>
          ) : filteredRequests.length === 0 ? (
            <div className="rounded-xl border border-dashed py-12 text-center">
              <GitPullRequest className="mx-auto h-9 w-9 text-muted-foreground" />
              <p className="mt-2 text-sm font-medium">
                No approval requests match your filters
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Requests appear here automatically when offers, documents, or vulnerability risk exceptions are submitted.
              </p>
            </div>
          ) : (
            <div className="divide-y">
              {filteredRequests.map((req) => {
                const decisionCheck = canUserDecideActiveStep(req, user);

                return (
                  <div
                    key={req.id}
                    className="flex flex-col justify-between gap-4 py-4 transition hover:bg-muted/20 lg:flex-row lg:items-center lg:px-2"
                  >
                    <div
                      onClick={() => void openDetailDrawer(req)}
                      className="min-w-0 flex-1 cursor-pointer space-y-2"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="outline">{req.entityType}</Badge>
                        <Badge
                          variant={
                            req.status === 'APPROVED'
                              ? 'success'
                              : req.status === 'REJECTED'
                                ? 'destructive'
                                : 'warning'
                          }
                        >
                          {req.status} (Step {req.currentStep}/{req.totalSteps})
                        </Badge>
                        {req.status === 'PENDING' && decisionCheck.allowed && (
                          <Badge variant="default" className="text-[10px]">
                            Your Sign-Off Ready
                          </Badge>
                        )}
                        <span className="font-mono text-[11px] text-muted-foreground">
                          #{req.entityId.slice(0, 8)}
                        </span>
                      </div>

                      <h3 className="text-sm font-semibold text-foreground hover:text-primary">
                        {req.title || `${req.entityType} Approval Request`}
                      </h3>

                      {req.summary && (
                        <p className="line-clamp-2 text-xs text-muted-foreground">
                          {req.summary}
                        </p>
                      )}

                      <StepProgressBar request={req} compact />

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
                        <span>
                          Requested by{' '}
                          <strong className="font-medium text-foreground">
                            {req.requester?.fullName || req.requesterId}
                          </strong>
                        </span>
                        <span>{new Date(req.createdAt).toLocaleString()}</span>
                        <span>{req.logs?.length ?? 0} audit log(s)</span>
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => void openDetailDrawer(req)}
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Inspect Trail
                      </Button>

                      {req.status === 'PENDING' && decisionCheck.allowed && (
                        <>
                          <Button
                            size="sm"
                            onClick={() =>
                              setDecisionState({ mode: 'APPROVE', request: req })
                            }
                          >
                            <Check className="h-3.5 w-3.5" />
                            Approve
                          </Button>
                          <Button
                            size="sm"
                            variant="destructive"
                            onClick={() =>
                              setDecisionState({ mode: 'REJECT', request: req })
                            }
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

      {/* Request Detail Drawer (Context Payload + Full approval_logs Trail) */}
      <ApprovalDetailDrawer
        request={inspectedRequest}
        user={user}
        onClose={() => setInspectedRequest(null)}
        onTriggerApprove={(req) => setDecisionState({ mode: 'APPROVE', request: req })}
        onTriggerReject={(req) => setDecisionState({ mode: 'REJECT', request: req })}
      />

      {/* Approve / Reject Decision Modal (with required rejection comment) */}
      <ApprovalDecisionModal
        open={Boolean(decisionState)}
        mode={decisionState?.mode ?? 'APPROVE'}
        request={decisionState?.request ?? null}
        onClose={() => setDecisionState(null)}
        onDecided={async () => {
          const actionVerb =
            decisionState?.mode === 'REJECT' ? 'rejected' : 'approved';
          setFeedback({
            type: 'success',
            message: `Approval request step ${actionVerb} and logged to approval_logs.`,
          });
          await loadData();
        }}
      />
    </div>
  );
}
