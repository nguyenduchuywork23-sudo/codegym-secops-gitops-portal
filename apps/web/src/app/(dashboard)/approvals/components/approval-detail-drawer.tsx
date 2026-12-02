'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  Check,
  Code2,
  ExternalLink,
  FileJson,
  History,
  Send,
  X,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { UserProfile } from '@/lib/api-client';
import {
  ApprovalRequestItem,
  canUserDecideActiveStep,
  getEntityModuleHref,
} from '../types';
import { StepProgressBar } from './step-progress-bar';

interface ApprovalDetailDrawerProps {
  request: ApprovalRequestItem | null;
  user: UserProfile | null;
  onClose: () => void;
  onTriggerApprove: (req: ApprovalRequestItem) => void;
  onTriggerReject: (req: ApprovalRequestItem) => void;
}

export function ApprovalDetailDrawer({
  request,
  user,
  onClose,
  onTriggerApprove,
  onTriggerReject,
}: ApprovalDetailDrawerProps) {
  const [showRawJson, setShowRawJson] = useState(false);

  if (!request) return null;

  const decisionAccess = canUserDecideActiveStep(request, user);
  const contextEntries =
    request.context && typeof request.context === 'object'
      ? Object.entries(request.context)
      : [];

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-black/45">
      <div className="flex h-full w-full max-w-2xl flex-col border-l bg-card shadow-2xl">
        {/* Header */}
        <div className="border-b px-6 py-4">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="outline">{request.entityType}</Badge>
                <Badge
                  variant={
                    request.status === 'APPROVED'
                      ? 'success'
                      : request.status === 'REJECTED'
                        ? 'destructive'
                        : 'warning'
                  }
                >
                  {request.status} (Step {request.currentStep}/{request.totalSteps})
                </Badge>
                {request.workflow && (
                  <span className="font-mono text-xs text-muted-foreground">
                    {request.workflow.code}
                  </span>
                )}
              </div>
              <h2 className="text-xl font-bold tracking-tight">
                {request.title || `${request.entityType} Request`}
              </h2>
              {request.summary && (
                <p className="text-xs text-muted-foreground">{request.summary}</p>
              )}
            </div>

            <Button variant="ghost" size="icon" onClick={onClose}>
              <X className="h-4 w-4" />
            </Button>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
            <span>
              Requested by:{' '}
              <strong className="text-foreground">
                {request.requester?.fullName || request.requesterId}
              </strong>{' '}
              ({request.requester?.email})
            </span>
            <span>Submitted: {new Date(request.createdAt).toLocaleString()}</span>
            {request.decidedAt && (
              <span>Decided: {new Date(request.decidedAt).toLocaleString()}</span>
            )}
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
            <Button size="sm" variant="outline" asChild>
              <Link href={getEntityModuleHref(request.entityType)}>
                Open {request.entityType} Module
                <ExternalLink className="h-3.5 w-3.5" />
              </Link>
            </Button>

            {request.status === 'PENDING' && (
              <div className="flex items-center gap-2">
                {!decisionAccess.allowed && decisionAccess.reason && (
                  <span className="text-xs text-muted-foreground">
                    {decisionAccess.reason}
                  </span>
                )}
                <Button
                  size="sm"
                  disabled={!decisionAccess.allowed}
                  onClick={() => onTriggerApprove(request)}
                >
                  <Check className="h-3.5 w-3.5" />
                  Approve Step {request.currentStep}
                </Button>
                <Button
                  size="sm"
                  variant="destructive"
                  disabled={!decisionAccess.allowed}
                  onClick={() => onTriggerReject(request)}
                >
                  <X className="h-3.5 w-3.5" />
                  Reject
                </Button>
              </div>
            )}
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-6 overflow-y-auto p-6">
          {/* 1. Workflow Step Progress */}
          <section className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Multi-Step Workflow Progression
            </h3>
            <div className="rounded-xl border bg-background p-4">
              <StepProgressBar request={request} />
            </div>
          </section>

          {/* 2. Context Payload */}
          <section className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                <FileJson className="h-3.5 w-3.5" />
                Entity Context Payload
              </h3>
              {contextEntries.length > 0 && (
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-6 px-2 text-[11px]"
                  onClick={() => setShowRawJson((v) => !v)}
                >
                  <Code2 className="h-3 w-3" />
                  {showRawJson ? 'Structured Table' : 'Raw JSON'}
                </Button>
              )}
            </div>

            <div className="rounded-xl border bg-background p-4">
              <div className="mb-2 flex items-center justify-between border-b pb-2 text-xs">
                <span className="font-medium text-muted-foreground">Target Entity ID</span>
                <code className="rounded bg-muted px-1.5 py-0.5 font-mono">
                  {request.entityId}
                </code>
              </div>

              {contextEntries.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  No extra context metadata attached to this request.
                </p>
              ) : showRawJson ? (
                <pre className="overflow-x-auto rounded-lg bg-slate-950 p-3 font-mono text-xs text-slate-100">
                  {JSON.stringify(request.context, null, 2)}
                </pre>
              ) : (
                <dl className="divide-y text-xs">
                  {contextEntries.map(([key, val]) => (
                    <div
                      key={key}
                      className="grid grid-cols-3 gap-2 py-2 first:pt-0 last:pb-0"
                    >
                      <dt className="font-mono text-muted-foreground">{key}</dt>
                      <dd className="col-span-2 break-words font-medium text-foreground">
                        {typeof val === 'object' && val !== null
                          ? JSON.stringify(val)
                          : String(val ?? '—')}
                      </dd>
                    </div>
                  ))}
                </dl>
              )}
            </div>
          </section>

          {/* 3. Full approval_logs Decision Audit Trail */}
          <section className="space-y-2">
            <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <History className="h-3.5 w-3.5" />
              Immutable Decision Audit Trail (`approval_logs`)
            </h3>

            {!request.logs || request.logs.length === 0 ? (
              <p className="text-xs text-muted-foreground">No decision logs recorded.</p>
            ) : (
              <div className="relative space-y-3 before:absolute before:bottom-2 before:left-3.5 before:top-2 before:w-0.5 before:bg-border">
                {request.logs.map((log) => {
                  const dotColor =
                    log.action === 'APPROVE'
                      ? 'bg-emerald-500 text-white'
                      : log.action === 'REJECT'
                        ? 'bg-destructive text-destructive-foreground'
                        : 'bg-primary text-primary-foreground';

                  return (
                    <div key={log.id} className="relative pl-9">
                      <span
                        className={`absolute left-1.5 top-3 flex h-4 w-4 items-center justify-center rounded-full ring-4 ring-card ${dotColor}`}
                      >
                        {log.action === 'APPROVE' ? (
                          <Check className="h-2.5 w-2.5" />
                        ) : log.action === 'REJECT' ? (
                          <X className="h-2.5 w-2.5" />
                        ) : (
                          <Send className="h-2.5 w-2.5" />
                        )}
                      </span>

                      <div className="rounded-xl border bg-background p-3.5 shadow-sm">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <Badge
                              variant={
                                log.action === 'APPROVE'
                                  ? 'success'
                                  : log.action === 'REJECT'
                                    ? 'destructive'
                                    : 'secondary'
                              }
                            >
                              {log.action}
                            </Badge>
                            <span className="text-xs font-medium">Step {log.step}</span>
                          </div>
                          <span className="text-[11px] text-muted-foreground">
                            {new Date(log.createdAt).toLocaleString()}
                          </span>
                        </div>

                        <p className="mt-1.5 text-xs text-muted-foreground">
                          Actor:{' '}
                          <strong className="text-foreground">
                            {log.actor?.fullName || log.actorId}
                          </strong>
                          {log.actor?.email ? ` (${log.actor.email})` : ''}
                        </p>

                        {log.comment && (
                          <div className="mt-2 rounded-md bg-muted/40 px-3 py-2 text-xs text-foreground">
                            “{log.comment}”
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
