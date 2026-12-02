'use client';

import React, { useEffect, useState } from 'react';
import { Check, Loader2, X } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { apiFetch } from '@/lib/api-client';
import { ApprovalRequestItem, getActiveStepDefinition } from '../types';

interface ApprovalDecisionModalProps {
  open: boolean;
  mode: 'APPROVE' | 'REJECT';
  request: ApprovalRequestItem | null;
  onClose: () => void;
  onDecided: () => Promise<void>;
}

export function ApprovalDecisionModal({
  open,
  mode,
  request,
  onClose,
  onDecided,
}: ApprovalDecisionModalProps) {
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setComment('');
      setError(null);
    }
  }, [open, mode, request]);

  if (!open || !request) return null;

  const activeStep = getActiveStepDefinition(request);
  const isReject = mode === 'REJECT';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isReject && !comment.trim()) {
      setError('A rejection justification comment is required.');
      return;
    }

    setBusy(true);
    setError(null);
    try {
      const endpoint = isReject
        ? `/approvals/requests/${request.id}/reject`
        : `/approvals/requests/${request.id}/approve`;

      await apiFetch(endpoint, {
        method: 'POST',
        body: JSON.stringify({
          comment: comment.trim() || undefined,
        }),
      });

      await onDecided();
      onClose();
    } catch (err: any) {
      setError(err.message || `Failed to ${mode.toLowerCase()} approval step`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
      <div className="w-full max-w-lg rounded-xl border bg-card p-6 shadow-2xl">
        <div className="flex items-start justify-between border-b pb-3">
          <div>
            <div className="flex items-center gap-2">
              <Badge variant={isReject ? 'destructive' : 'success'}>
                {isReject ? 'Reject Request' : `Approve Step ${request.currentStep}`}
              </Badge>
              <Badge variant="outline">{request.entityType}</Badge>
            </div>
            <h3 className="mt-1.5 text-lg font-semibold">
              {request.title || `${request.entityType} #${request.entityId}`}
            </h3>
            {activeStep && (
              <p className="mt-0.5 text-xs text-muted-foreground">
                Active Step {request.currentStep} of {request.totalSteps}:{' '}
                <strong>{activeStep.name}</strong>
                {activeStep.requiredRole ? ` (Role: ${activeStep.requiredRole})` : ''}
              </p>
            )}
          </div>

          <Button variant="ghost" size="icon" onClick={onClose}>
            <X className="h-4 w-4" />
          </Button>
        </div>

        {error && (
          <Alert variant="destructive" className="mt-4">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="decision-comment">
              {isReject
                ? 'Rejection Reason / Audit Comment * (Required)'
                : 'Approval Audit Comment (Optional)'}
            </Label>
            <textarea
              id="decision-comment"
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              rows={4}
              required={isReject}
              placeholder={
                isReject
                  ? 'Explain why this request is rejected and what remediation is needed...'
                  : 'Optional governance sign-off note recorded in approval_logs...'
              }
              className="w-full rounded-md border border-input bg-background p-3 text-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              autoFocus
            />
          </div>

          <div className="flex justify-end gap-2 border-t pt-4">
            <Button type="button" variant="outline" onClick={onClose} disabled={busy}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant={isReject ? 'destructive' : 'default'}
              disabled={busy || (isReject && !comment.trim())}
            >
              {busy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : isReject ? (
                <X className="h-4 w-4" />
              ) : (
                <Check className="h-4 w-4" />
              )}
              {isReject
                ? 'Confirm Rejection'
                : request.currentStep >= request.totalSteps
                  ? 'Approve Final Step'
                  : `Approve Step ${request.currentStep}`}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
