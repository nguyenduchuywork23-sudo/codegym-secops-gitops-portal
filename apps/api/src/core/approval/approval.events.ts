import { ApprovalEntityType, ApprovalStatus } from '@prisma/client';

export const ApprovalEvents = {
  REQUEST_CREATED: 'approval.request.created',
  STEP_APPROVED: 'approval.step.approved',
  REQUEST_APPROVED: 'approval.request.approved',
  REQUEST_REJECTED: 'approval.request.rejected',
  OFFER_APPROVED: 'approval.offer.approved',
  OFFER_REJECTED: 'approval.offer.rejected',
  DOCUMENT_APPROVED: 'approval.document.approved',
  DOCUMENT_REJECTED: 'approval.document.rejected',
  VULN_EXCEPTION_APPROVED: 'approval.vuln_exception.approved',
  VULN_EXCEPTION_REJECTED: 'approval.vuln_exception.rejected',
  DEPLOYMENT_APPROVED: 'approval.deployment.approved',
  DEPLOYMENT_REJECTED: 'approval.deployment.rejected',
} as const;

export interface ApprovalDecisionEventPayload {
  requestId: string;
  workflowId: string;
  entityType: ApprovalEntityType;
  entityId: string;
  status: ApprovalStatus;
  currentStep: number;
  totalSteps: number;
  requesterId: string;
  actorId: string;
  comment?: string | null;
  context?: Record<string, any> | null;
  decidedAt?: Date | null;
}
