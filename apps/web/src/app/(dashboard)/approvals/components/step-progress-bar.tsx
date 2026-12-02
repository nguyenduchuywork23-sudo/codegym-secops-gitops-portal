'use client';

import React from 'react';
import { Check, Clock, X } from 'lucide-react';
import { ApprovalRequestItem, normalizeWorkflowSteps } from '../types';

export function StepProgressBar({
  request,
  compact = false,
}: {
  request: ApprovalRequestItem;
  compact?: boolean;
}) {
  const steps = normalizeWorkflowSteps(request.workflow?.steps, request.totalSteps);

  return (
    <div className="flex flex-wrap items-center gap-2">
      {steps.map((step, idx) => {
        let state: 'completed' | 'active' | 'rejected' | 'upcoming' = 'upcoming';

        if (request.status === 'APPROVED') {
          state = 'completed';
        } else if (request.status === 'REJECTED') {
          if (step.step < request.currentStep) state = 'completed';
          else if (step.step === request.currentStep) state = 'rejected';
          else state = 'upcoming';
        } else {
          if (step.step < request.currentStep) state = 'completed';
          else if (step.step === request.currentStep) state = 'active';
          else state = 'upcoming';
        }

        const pillStyles =
          state === 'completed'
            ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
            : state === 'active'
              ? 'border-amber-500/50 bg-amber-500/15 text-amber-800 dark:text-amber-300 ring-1 ring-amber-500/30'
              : state === 'rejected'
                ? 'border-destructive/50 bg-destructive/15 text-destructive'
                : 'border-border bg-muted/40 text-muted-foreground';

        return (
          <React.Fragment key={step.step}>
            <div
              className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-xs transition ${pillStyles}`}
              title={`${step.name}${step.requiredRole ? ` (Role: ${step.requiredRole})` : ''}`}
            >
              {state === 'completed' ? (
                <Check className="h-3 w-3 shrink-0" />
              ) : state === 'active' ? (
                <Clock className="h-3 w-3 shrink-0" />
              ) : state === 'rejected' ? (
                <X className="h-3 w-3 shrink-0" />
              ) : (
                <span className="flex h-3.5 w-3.5 items-center justify-center rounded-full bg-background text-[10px] font-bold">
                  {step.step}
                </span>
              )}

              <span className="font-medium">
                {compact ? `S${step.step}: ${step.name}` : `Step ${step.step}: ${step.name}`}
              </span>
              {step.requiredRole && (
                <span className="rounded bg-background/70 px-1 py-0.2 font-mono text-[10px]">
                  {step.requiredRole}
                </span>
              )}
            </div>

            {idx < steps.length - 1 && (
              <span className="text-xs text-muted-foreground">→</span>
            )}
          </React.Fragment>
        );
      })}
    </div>
  );
}
