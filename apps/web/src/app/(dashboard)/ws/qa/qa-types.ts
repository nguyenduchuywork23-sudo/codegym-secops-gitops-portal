export type ReleaseTrainStatus =
  | 'PLANNED'
  | 'FROZEN'
  | 'TESTING'
  | 'READY_FOR_DEPLOY'
  | 'RELEASED'
  | 'ABORTED';

export type TestSuiteType =
  | 'UNIT'
  | 'INTEGRATION'
  | 'E2E_PLAYWRIGHT'
  | 'SECURITY_DAST'
  | 'PERFORMANCE';

export type TestRunStatus =
  | 'RUNNING'
  | 'PASSED'
  | 'FAILED'
  | 'FLAKY'
  | 'ABORTED';

export type QaDefectStatus =
  | 'OPEN'
  | 'TRIAGED'
  | 'IN_PROGRESS'
  | 'FIXED_IN_PR'
  | 'VERIFIED'
  | 'WONT_FIX';

export type QaSignOffStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'REVOKED';

export type VulnSeverity = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' | 'INFO';

export type DeployEnvironment = 'DEV' | 'STAGING' | 'UAT' | 'PRODUCTION';

export interface QaCatalogResponse {
  systems: Array<{
    id: string;
    code: string;
    name: string;
    environment: DeployEnvironment;
    liveCommitSha: string;
    desiredCommitSha: string;
    syncStatus: string;
    governingRepoId: string;
  }>;
  repos: Array<{
    id: string;
    name: string;
    slug: string;
    fullName: string;
    orgName: string;
    repoKind: string;
    defaultBranch: string;
    latestCommitSha: string | null;
  }>;
  pullRequests: Array<{
    id: string;
    giteaPrNumber: number;
    title: string;
    status: string;
    headCommitSha: string;
    repoId: string;
    repo?: { fullName: string };
  }>;
  users: Array<{
    id: string;
    fullName: string;
    email: string;
    jobTitle?: string | null;
    department?: string | null;
  }>;
  releaseTrains: Array<{
    id: string;
    code: string;
    name: string;
    versionTag: string;
    status: ReleaseTrainStatus;
    targetSystemId: string | null;
    repoId: string | null;
    candidateCommitSha: string | null;
  }>;
}

export interface QaChecklistItem {
  key: string;
  label: string;
  checked: boolean;
}

export interface QaSignOffItem {
  id: string;
  code: string;
  releaseTrainId: string;
  targetSystemId: string | null;
  commitSha: string;
  status: QaSignOffStatus;
  checklistItems: QaChecklistItem[];
  allChecksPassed: boolean;
  decisionNotes: string | null;
  signedOffAt: string | null;
  createdAt: string;
  releaseTrain?: {
    id: string;
    code: string;
    name: string;
    versionTag: string;
    status: ReleaseTrainStatus;
    releaseBranch?: string;
    candidateCommitSha?: string | null;
    plannedReleaseAt?: string;
  };
  targetSystem?: {
    id: string;
    code: string;
    name: string;
    environment: DeployEnvironment;
    liveCommitSha?: string;
    desiredCommitSha?: string;
    syncStatus?: string;
  } | null;
  signedOffBy?: {
    id: string;
    fullName: string;
    email: string;
    jobTitle?: string | null;
  } | null;
  deployments?: Array<{
    id: string;
    code: string;
    status: string;
    environment: DeployEnvironment;
  }>;
}

export interface TestSuiteRunItem {
  id: string;
  code: string;
  releaseTrainId: string | null;
  repoId: string;
  pipelineId: string | null;
  suiteName: string;
  suiteType: TestSuiteType;
  commitSha: string;
  environment: DeployEnvironment;
  status: TestRunStatus;
  totalTests: number;
  passedTests: number;
  failedTests: number;
  skippedTests: number;
  coveragePercent: number | null;
  durationMs: number | null;
  executedAt: string;
  releaseTrain?: {
    id: string;
    code: string;
    name: string;
    versionTag: string;
    status?: ReleaseTrainStatus;
  } | null;
  repo?: {
    id: string;
    name: string;
    slug?: string;
    fullName: string;
    orgName?: string;
  };
  triggeredBy?: {
    id: string;
    fullName: string;
    email: string;
  };
  defects?: Array<{
    id: string;
    code: string;
    title: string;
    severity: VulnSeverity;
    status: QaDefectStatus;
    isBlocker: boolean;
  }>;
}

export interface QaDefectItem {
  id: string;
  code: string;
  releaseTrainId: string | null;
  testSuiteRunId: string | null;
  repoId: string | null;
  pullRequestId: string | null;
  commitSha: string | null;
  title: string;
  description: string;
  stepsToReproduce: string | null;
  severity: VulnSeverity;
  status: QaDefectStatus;
  isBlocker: boolean;
  resolvedAt: string | null;
  createdAt: string;
  releaseTrain?: {
    id: string;
    code: string;
    name: string;
    versionTag: string;
  } | null;
  testSuiteRun?: {
    id: string;
    code: string;
    suiteName: string;
    status?: TestRunStatus;
  } | null;
  repo?: {
    id: string;
    name: string;
    slug?: string;
    fullName: string;
  } | null;
  pullRequest?: {
    id: string;
    giteaPrNumber: number;
    title: string;
    status?: string;
    headCommitSha?: string;
  } | null;
  reporter?: {
    id: string;
    fullName: string;
    email: string;
  };
  assignee?: {
    id: string;
    fullName: string;
    email: string;
  } | null;
}

export interface ReleaseTrainItem {
  id: string;
  code: string;
  name: string;
  versionTag: string;
  releaseBranch: string;
  candidateCommitSha: string | null;
  status: ReleaseTrainStatus;
  freezeAt: string | null;
  plannedReleaseAt: string;
  releasedAt: string | null;
  notes: string | null;
  openDefectsCount: number;
  blockerDefectsCount: number;
  latestSignOff: QaSignOffItem | null;
  targetSystem?: {
    id: string;
    code: string;
    name: string;
    environment: DeployEnvironment;
    liveCommitSha: string;
    desiredCommitSha: string;
    syncStatus: string;
  } | null;
  repo?: {
    id: string;
    name: string;
    slug: string;
    fullName: string;
    latestCommitSha: string | null;
  } | null;
  manager?: {
    id: string;
    fullName: string;
    email: string;
  };
  testSuiteRuns?: TestSuiteRunItem[];
}

export function releaseStatusBadgeVariant(
  status: ReleaseTrainStatus,
): 'success' | 'warning' | 'destructive' | 'secondary' | 'default' {
  if (status === 'READY_FOR_DEPLOY' || status === 'RELEASED') return 'success';
  if (status === 'FROZEN' || status === 'TESTING') return 'warning';
  if (status === 'ABORTED') return 'destructive';
  return 'secondary';
}

export function severityBadgeVariant(
  sev: VulnSeverity,
): 'destructive' | 'warning' | 'secondary' | 'outline' {
  if (sev === 'CRITICAL' || sev === 'HIGH') return 'destructive';
  if (sev === 'MEDIUM') return 'warning';
  if (sev === 'LOW') return 'secondary';
  return 'outline';
}

export function formatFreezeCountdown(freezeAt: string | null): string {
  if (!freezeAt) return 'No freeze window scheduled';
  const target = new Date(freezeAt).getTime();
  const diffMs = target - Date.now();
  const absHours = Math.round(Math.abs(diffMs) / 3_600_000);
  if (diffMs <= 0) {
    return `Branch frozen (${absHours}h ago)`;
  }
  return `Freeze in ${absHours}h`;
}

export function shortSha(sha?: string | null): string {
  if (!sha) return '—';
  return sha.slice(0, 8);
}
