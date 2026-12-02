'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  ArrowUpRight,
  Check,
  CheckCircle2,
  FileText,
  Loader2,
  Rocket,
  ShieldAlert,
  UserPlus,
  X,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { apiFetch } from '@/lib/api-client';
import { cn } from '@/lib/utils';
import { ApprovalEntityKey, DashboardSummaryPayload, PendingApprovalItem } from './types';

const ENTITY_CONFIG: Record<
  ApprovalEntityKey,
  { label: string; badgeClass: string; icon: React.ComponentType<{ className?: string }> }
> = {
  OFFER: {
    label: 'ATS Offer',
    badgeClass: 'border-indigo-500/40 bg-indigo-500/15 text-indigo-700 dark:text-indigo-300',
    icon: UserPlus,
  },
  DOCUMENT: {
    label: 'DMS Publish',
    badgeClass: 'border-sky-500/40 bg-sky-500/15 text-sky-700 dark:text-sky-300',
    icon: FileText,
  },
  VULN_EXCEPTION: {
    label: 'Risk Exception',
    badgeClass: 'border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300',
    icon: ShieldAlert,
  },
  DEPLOYMENT: {
    label: 'CD Deploy',
    badgeClass: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
    icon: Rocket,
  },
};

interface PendingApprovalsWidgetProps {
  approvalsSummary: DashboardSummaryPayload['approvalsSummary'];
  userRoles: string[];
  canDecideApprovals: boolean;
  onActionComplete: () => void;
}

export function PendingApprovalsWidget({
  approvalsSummary,
  userRoles,
  canDecideApprovals,
  onActionComplete,
}: PendingApprovalsWidgetProps) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectComment, setRejectComment] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const isAdmin = userRoles.includes('ADMIN');

  const canActOnItem = (item: PendingApprovalItem): boolean => {
    if (!canDecideApprovals) return false;
    if (isAdmin) return true;
    const steps = Array.isArray(item.workflow?.steps) ? item.workflow!.steps : [];
    const activeStep = steps.find((s) => s.step === item.currentStep);
    if (!activeStep?.requiredRole) return true;
    return userRoles.includes(activeStep.requiredRole);
  };

  const getStepLabel = (item: PendingApprovalItem): string => {
    const steps = Array.isArray(item.workflow?.steps) ? item.workflow!.steps : [];
    const activeStep = steps.find((s) => s.step === item.currentStep);
    if (activeStep) {
      return `Step ${item.currentStep}/${item.totalSteps}: ${activeStep.name}${
        activeStep.requiredRole ? ` (${activeStep.requiredRole})` : ''
      }`;
    }
    return `Step ${item.currentStep} of ${item.totalSteps}`;
  };

  const handleQuickApprove = async (item: PendingApprovalItem) => {
    setBusyId(item.id);
    setFeedback(null);
    try {
      await apiFetch(`/approvals/requests/${item.id}/approve`, {
        method: 'POST',
        body: JSON.stringify({
          comment: 'Approved via Executive Command Center quick-action',
        }),
      });
      setFeedback({
        type: 'ok',
        text: `Approved step ${item.currentStep} for "${item.title || item.entityType}".`,
      });
      onActionComplete();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Approval failed.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmReject = async (item: PendingApprovalItem) => {
    if (!rejectComment.trim()) return;
    setBusyId(item.id);
    setFeedback(null);
    try {
      await apiFetch(`/approvals/requests/${item.id}/reject`, {
        method: 'POST',
        body: JSON.stringify({ comment: rejectComment.trim() }),
      });
      setRejectingId(null);
      setRejectComment('');
      setFeedback({
        type: 'ok',
        text: `Rejected "${item.title || item.entityType}".`,
      });
      onActionComplete();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Rejection failed.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const pendingByType = approvalsSummary.pendingByEntityType ?? approvalsSummary.byEntityType;

  return (
    <Card className="flex flex-col">
      <CardHeader className="flex flex-row items-start justify-between pb-3">
        <div>
          <div className="flex items-center gap-2">
            <CardTitle className="text-base">Approval Engine Queue</CardTitle>
            <Badge
              variant={approvalsSummary.pendingCount > 0 ? 'warning' : 'secondary'}
              className="font-mono text-[10px]"
            >
              {approvalsSummary.pendingCount} Pending
            </Badge>
          </div>
          <CardDescription>
            Polymorphic multi-step sign-offs across Offers, Docs & Risk Exceptions
          </CardDescription>
        </div>

        <Link
          href="/approvals"
          className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline dark:text-blue-400"
        >
          Full Inbox
          <ArrowUpRight className="h-3.5 w-3.5" />
        </Link>
      </CardHeader>

      <CardContent className="flex flex-1 flex-col justify-between space-y-4">
        {/* Entity Breakdown Pills */}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {(['OFFER', 'DOCUMENT', 'VULN_EXCEPTION', 'DEPLOYMENT'] as ApprovalEntityKey[]).map((key) => {
            const cfg = ENTITY_CONFIG[key];
            const Icon = cfg.icon;
            const pendingCount = pendingByType[key] ?? 0;
            const totalCount = approvalsSummary.byEntityType[key] ?? 0;
            return (
              <div
                key={key}
                className="rounded-lg border bg-slate-50/70 p-2.5 dark:bg-slate-900/40"
              >
                <div className="flex items-center justify-between text-muted-foreground">
                  <span className="text-[10px] font-semibold uppercase tracking-wide">
                    {cfg.label}
                  </span>
                  <Icon className="h-3.5 w-3.5" />
                </div>
                <div className="mt-1 flex items-baseline gap-1.5 font-mono">
                  <span className="text-lg font-bold">{pendingCount}</span>
                  <span className="text-[10px] text-muted-foreground">/ {totalCount} total</span>
                </div>
              </div>
            );
          })}
        </div>

        {feedback && (
          <div
            className={cn(
              'rounded-md border px-3 py-2 text-xs',
              feedback.type === 'ok'
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                : 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300',
            )}
          >
            {feedback.text}
          </div>
        )}

        {/* Recent Pending Items */}
        {approvalsSummary.recentPending.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed py-8 text-center">
            <CheckCircle2 className="h-8 w-8 text-emerald-500/80" />
            <p className="mt-2 text-xs font-semibold">Inbox Zero — No Pending Sign-Offs</p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              {approvalsSummary.approvedCount} approved • {approvalsSummary.rejectedCount} rejected historically
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {approvalsSummary.recentPending.slice(0, 5).map((item) => {
              const cfg = ENTITY_CONFIG[item.entityType] ?? ENTITY_CONFIG.DOCUMENT;
              const actionable = canActOnItem(item);
              const isBusy = busyId === item.id;
              const isRejecting = rejectingId === item.id;

              return (
                <div
                  key={item.id}
                  className="rounded-lg border p-3 transition-colors hover:border-slate-300 dark:hover:border-slate-700"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={cn(
                            'rounded border px-1.5 py-0.2 font-mono text-[10px] font-bold',
                            cfg.badgeClass,
                          )}
                        >
                          {item.entityType}
                        </span>
                        <span className="truncate text-xs font-semibold">
                          {item.title || `${item.entityType} Request`}
                        </span>
                      </div>
                      <p className="text-[11px] text-muted-foreground">
                        {getStepLabel(item)} • by {item.requester?.fullName || 'System'}
                      </p>
                    </div>

                    {actionable && !isRejecting && (
                      <div className="flex shrink-0 items-center gap-1">
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={isBusy}
                          onClick={() => handleQuickApprove(item)}
                          className="h-7 border-emerald-500/40 bg-emerald-500/10 px-2 text-[11px] text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300"
                        >
                          {isBusy ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <Check className="h-3 w-3" />
                          )}
                          Approve
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={isBusy}
                          onClick={() => {
                            setRejectingId(item.id);
                            setRejectComment('');
                          }}
                          className="h-7 px-2 text-[11px] text-rose-600 hover:bg-rose-500/10 dark:text-rose-400"
                        >
                          <X className="h-3 w-3" />
                        </Button>
                      </div>
                    )}
                  </div>

                  {isRejecting && (
                    <div className="mt-2 flex items-center gap-1.5 border-t pt-2">
                      <input
                        type="text"
                        value={rejectComment}
                        onChange={(e) => setRejectComment(e.target.value)}
                        placeholder="Rejection reason (required)..."
                        className="h-7 flex-1 rounded border bg-background px-2 text-xs"
                      />
                      <Button
                        size="sm"
                        variant="destructive"
                        disabled={isBusy || !rejectComment.trim()}
                        onClick={() => handleConfirmReject(item)}
                        className="h-7 px-2.5 text-[11px]"
                      >
                        Reject
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setRejectingId(null)}
                        className="h-7 px-2 text-[11px]"
                      >
                        Cancel
                      </Button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        <div className="flex items-center justify-between border-t pt-2.5 text-[11px] text-muted-foreground">
          <span>
            Historical Decisions:{' '}
            <strong className="text-emerald-600 dark:text-emerald-400">
              {approvalsSummary.approvedCount} approved
            </strong>{' '}
            •{' '}
            <strong className="text-rose-600 dark:text-rose-400">
              {approvalsSummary.rejectedCount} rejected
            </strong>
          </span>
          <Link href="/approvals" className="font-medium hover:underline">
            View Audit Logs →
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}
