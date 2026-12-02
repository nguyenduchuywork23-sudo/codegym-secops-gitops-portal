import { UserProfile } from '@/lib/api-client';

export type ApprovalEntityType = 'OFFER' | 'DOCUMENT' | 'VULN_EXCEPTION' | 'DEPLOYMENT';
export type ApprovalStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';
export type ApprovalAction = 'SUBMIT' | 'APPROVE' | 'REJECT' | 'CANCEL';

export interface ApprovalWorkflowStep {
  step: number;
  name: string;
  requiredRole?: string;
  approverUserId?: string;
}

export interface ApprovalWorkflowItem {
  id: string;
  code: string;
  name: string;
  entityType: ApprovalEntityType;
  description?: string | null;
  isActive: boolean;
  steps: ApprovalWorkflowStep[];
}

export interface ApprovalLogItem {
  id: string;
  requestId: string;
  step: number;
  actorId: string;
  action: ApprovalAction;
  comment?: string | null;
  createdAt: string;
  actor?: {
    id: string;
    email: string;
    fullName: string;
  } | null;
}

export interface ApprovalRequestItem {
  id: string;
  workflowId: string;
  entityType: ApprovalEntityType;
  entityId: string;
  title?: string | null;
  summary?: string | null;
  currentStep: number;
  totalSteps: number;
  status: ApprovalStatus;
  requesterId: string;
  context?: Record<string, any> | null;
  decidedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  workflow?: ApprovalWorkflowItem | null;
  requester?: {
    id: string;
    email: string;
    fullName: string;
  } | null;
  logs: ApprovalLogItem[];
}

export function normalizeWorkflowSteps(
  rawSteps: unknown,
  totalSteps = 1,
): ApprovalWorkflowStep[] {
  if (Array.isArray(rawSteps) && rawSteps.length > 0) {
    return [...(rawSteps as ApprovalWorkflowStep[])].sort((a, b) => a.step - b.step);
  }
  return Array.from({ length: Math.max(1, totalSteps) }, (_, idx) => ({
    step: idx + 1,
    name: `Approval Step ${idx + 1}`,
    requiredRole: 'ADMIN',
  }));
}

export function getActiveStepDefinition(
  req: ApprovalRequestItem,
): ApprovalWorkflowStep | undefined {
  const steps = normalizeWorkflowSteps(req.workflow?.steps, req.totalSteps);
  return steps.find((s) => s.step === req.currentStep) ?? steps[req.currentStep - 1];
}

export function canUserDecideActiveStep(
  req: ApprovalRequestItem,
  user: UserProfile | null,
): { allowed: boolean; reason?: string } {
  if (!user) return { allowed: false, reason: 'Not signed in' };
  if (req.status !== 'PENDING') {
    return { allowed: false, reason: `Request is already ${req.status}` };
  }
  const hasDecidePerm =
    user.roles.includes('ADMIN') ||
    user.permissions.includes('approvals:decide') ||
    user.permissions.includes('approvals:*');
  if (!hasDecidePerm) {
    return { allowed: false, reason: 'Missing approvals:decide permission' };
  }
  if (user.roles.includes('ADMIN')) {
    return { allowed: true };
  }

  const stepDef = getActiveStepDefinition(req);
  if (stepDef?.approverUserId && stepDef.approverUserId !== user.id) {
    return { allowed: false, reason: 'Assigned to a specific approver' };
  }
  if (stepDef?.requiredRole && !user.roles.includes(stepDef.requiredRole)) {
    return {
      allowed: false,
      reason: `Step ${req.currentStep} requires ${stepDef.requiredRole}`,
    };
  }
  return { allowed: true };
}

export function getEntityModuleHref(entityType: ApprovalEntityType): string {
  switch (entityType) {
    case 'OFFER':
      return '/ats';
    case 'DOCUMENT':
      return '/dms';
    case 'VULN_EXCEPTION':
      return '/vulns';
    case 'DEPLOYMENT':
      return '/approvals';
  }
}
