import { AuditLogEntry } from '../audit-logs/json-diff-viewer';

export type VulnSeverityKey = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' | 'INFO';
export type CandidateStageKey =
  | 'APPLIED'
  | 'SCREENING'
  | 'INTERVIEW'
  | 'OFFER_PENDING'
  | 'OFFER'
  | 'OFFERED'
  | 'HIRED'
  | 'REJECTED';
export type ApprovalEntityKey = 'OFFER' | 'DOCUMENT' | 'VULN_EXCEPTION' | 'DEPLOYMENT';

export interface SlaFindingItem {
  id: string;
  code: string;
  title: string;
  severity: VulnSeverityKey;
  status: string;
  cvssScore: number;
  slaDeadline: string | null;
  hoursOverdue: number;
  hoursRemaining: number;
  project: {
    id: string;
    code: string;
    name: string;
  };
  assignedTo: {
    id: string;
    fullName: string;
    email: string;
  } | null;
}

export interface PendingApprovalItem {
  id: string;
  entityType: ApprovalEntityKey;
  entityId: string;
  title: string | null;
  summary: string | null;
  currentStep: number;
  totalSteps: number;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';
  createdAt: string;
  context?: Record<string, any> | null;
  workflow?: {
    id: string;
    code: string;
    name: string;
    steps: Array<{ step: number; name: string; requiredRole?: string }>;
  };
  requester?: {
    id: string;
    fullName: string;
    email: string;
  };
}

export interface DashboardSummaryPayload {
  generatedAt: string;
  user: {
    id: string;
    email: string;
    fullName: string;
    roles: string[];
    totpEnabled: boolean;
    isPrivileged: boolean;
  };
  metrics: {
    openJobsCount: number;
    candidatesCount: number;
    activeProjectsCount: number;
    openVulnsCount: number;
    documentsCount: number;
    publishedDocsCount?: number;
    pendingApprovalsCount: number;
    activeSessionsCount: number;
  };
  slaSummary: {
    overdueCount: number;
    dueSoonCount: number;
    onTrackCount: number;
    totalActiveCount: number;
    resolvedCount: number;
    riskAcceptedCount: number;
    bySeverity: Record<VulnSeverityKey, number>;
    byStatus: Record<string, number>;
    overdueItems: SlaFindingItem[];
    upcomingItems: SlaFindingItem[];
  };
  approvalsSummary: {
    pendingCount: number;
    approvedCount: number;
    rejectedCount: number;
    cancelledCount: number;
    byEntityType: Record<ApprovalEntityKey, number>;
    pendingByEntityType?: Record<ApprovalEntityKey, number>;
    recentPending: PendingApprovalItem[];
  };
  hiringFunnel: Record<CandidateStageKey, number> & {
    openJobsCount: number;
    totalCandidates: number;
  };
  dmsSummary?: {
    totalCount: number;
    publishedCount: number;
    pendingApprovalCount: number;
    draftCount: number;
  };
  recentAuditLogs: AuditLogEntry[];
}
