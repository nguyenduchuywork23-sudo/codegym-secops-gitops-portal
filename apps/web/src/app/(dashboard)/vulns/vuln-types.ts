export type VulnProjectStatus =
  | 'PLANNING'
  | 'ACTIVE'
  | 'RETESTING'
  | 'COMPLETED'
  | 'ARCHIVED';

export type VulnProjectRole = 'LEAD' | 'PENTESTER' | 'DEVELOPER' | 'VIEWER';

export type AccessLevel = 'READ' | 'WRITE' | 'ADMIN';

export type VulnSeverity = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' | 'INFO';

export type VulnStatus =
  | 'DRAFT'
  | 'OPEN'
  | 'IN_PROGRESS'
  | 'READY_FOR_RETEST'
  | 'CLOSED'
  | 'RISK_ACCEPTED';

export interface DirectoryUserItem {
  id: string;
  email: string;
  fullName: string;
  department?: string | null;
  jobTitle?: string | null;
  roles?: string[];
}

export interface ProjectMemberItem {
  id: string;
  projectId: string;
  userId: string;
  projectRole: VulnProjectRole;
  createdAt: string;
  user: {
    id: string;
    email: string;
    fullName: string;
    department?: string | null;
    jobTitle?: string | null;
  };
}

export interface VulnStats {
  total: number;
  bySeverity: Record<VulnSeverity, number>;
  byStatus: Record<VulnStatus, number>;
  overdueCount: number;
}

export interface VulnerabilitySummaryItem {
  id: string;
  projectId: string;
  code: string;
  title: string;
  description: string;
  impact?: string | null;
  remediation?: string | null;
  references?: string | null;
  affectedAsset?: string | null;
  cweId?: string | null;
  owaspCategory?: string | null;
  cvssVector?: string | null;
  cvssScore: number;
  severity: VulnSeverity;
  status: VulnStatus;
  slaDeadline?: string | null;
  reportedById: string;
  assignedToId?: string | null;
  verifiedById?: string | null;
  resolvedAt?: string | null;
  riskJustification?: string | null;
  approvalRequestId?: string | null;
  createdAt: string;
  updatedAt: string;
  reportedBy?: { id: string; email: string; fullName: string };
  assignedTo?: { id: string; email: string; fullName: string } | null;
  verifiedBy?: { id: string; email: string; fullName: string } | null;
  approvalRequest?: {
    id: string;
    status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';
    currentStep: number;
    totalSteps: number;
    summary?: string | null;
    decidedAt?: string | null;
  } | null;
  pocCount?: number;
  commentCount?: number;
}

export interface VulnPocItem {
  id: string;
  vulnerabilityId: string;
  fileId: string;
  caption?: string | null;
  createdAt: string;
  downloadUrl?: string | null;
  fileName?: string;
  mimeType?: string;
  sizeBytes?: number;
  file: {
    id: string;
    originalName: string;
    mimeType: string;
    sizeBytes: number;
    currentVersion: number;
  };
  uploadedBy: {
    id: string;
    email: string;
    fullName: string;
  };
}

export interface VulnCommentItem {
  id: string;
  vulnerabilityId: string;
  authorId: string;
  content: string;
  isInternal: boolean;
  createdAt: string;
  author: {
    id: string;
    email: string;
    fullName: string;
    department?: string | null;
    jobTitle?: string | null;
  };
}

export interface VulnerabilityDetail extends VulnerabilitySummaryItem {
  project: {
    id: string;
    code: string;
    name: string;
    clientName?: string | null;
    status: VulnProjectStatus;
    leadId: string;
  };
  pocFiles: VulnPocItem[];
  comments: VulnCommentItem[];
  approvalRequest?: {
    id: string;
    status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';
    currentStep: number;
    totalSteps: number;
    summary?: string | null;
    decidedAt?: string | null;
    logs?: Array<{
      id: string;
      step: number;
      action: string;
      comment?: string | null;
      createdAt: string;
      actor: { id: string; email: string; fullName: string };
    }>;
  } | null;
}

export interface VulnProjectItem {
  id: string;
  code: string;
  name: string;
  clientName?: string | null;
  description?: string | null;
  scopeAssets?: string[] | null;
  status: VulnProjectStatus;
  startDate?: string | null;
  endDate?: string | null;
  leadId: string;
  dmsFolderId?: string | null;
  createdAt: string;
  updatedAt: string;
  lead: {
    id: string;
    email: string;
    fullName: string;
    department?: string | null;
  };
  dmsFolder?: {
    id: string;
    name: string;
    slug: string;
    path: string;
  } | null;
  exportedReports?: Array<{
    id: string;
    code: string;
    title: string;
    currentVersionLabel: string;
    status: string;
    updatedAt: string;
  }>;
  members: ProjectMemberItem[];
  vulnerabilities?: VulnerabilitySummaryItem[];
  stats: VulnStats;
  myAccessLevel: AccessLevel;
  myProjectRole: VulnProjectRole | null;
}

export interface ExportReportResponse {
  document: {
    id: string;
    code: string;
    title: string;
    currentVersionLabel: string;
    status: string;
  };
  version: {
    id: string;
    versionNumber: number;
    versionLabel: string;
    status: string;
    isOfficial: boolean;
  };
  file: {
    id: string;
    originalName: string;
    sizeBytes: number;
  };
  folder: {
    id: string;
    name: string;
    path: string;
  };
}

// ============================================================================
// CVSS v3.1 CLIENT-SIDE CALCULATOR
// ============================================================================

export type CvssAV = 'N' | 'A' | 'L' | 'P';
export type CvssAC = 'L' | 'H';
export type CvssPR = 'N' | 'L' | 'H';
export type CvssUI = 'N' | 'R';
export type CvssS = 'U' | 'C';
export type CvssCIA = 'N' | 'L' | 'H';

export interface CvssMetricState {
  AV: CvssAV;
  AC: CvssAC;
  PR: CvssPR;
  UI: CvssUI;
  S: CvssS;
  C: CvssCIA;
  I: CvssCIA;
  A: CvssCIA;
}

export const DEFAULT_CVSS_METRICS: CvssMetricState = {
  AV: 'N',
  AC: 'L',
  PR: 'L',
  UI: 'N',
  S: 'U',
  C: 'H',
  I: 'L',
  A: 'N',
};

const AV_W: Record<CvssAV, number> = { N: 0.85, A: 0.62, L: 0.55, P: 0.2 };
const AC_W: Record<CvssAC, number> = { L: 0.77, H: 0.44 };
const PR_U_W: Record<CvssPR, number> = { N: 0.85, L: 0.62, H: 0.27 };
const PR_C_W: Record<CvssPR, number> = { N: 0.85, L: 0.68, H: 0.5 };
const UI_W: Record<CvssUI, number> = { N: 0.85, R: 0.62 };
const CIA_W: Record<CvssCIA, number> = { H: 0.56, L: 0.22, N: 0 };

function roundup31(val: number): number {
  const intInput = Math.round(val * 100000);
  if (intInput % 10000 === 0) return intInput / 100000;
  return (Math.floor(intInput / 10000) + 1) / 10;
}

export function severityFromScore(score: number): VulnSeverity {
  if (score >= 9.0) return 'CRITICAL';
  if (score >= 7.0) return 'HIGH';
  if (score >= 4.0) return 'MEDIUM';
  if (score > 0) return 'LOW';
  return 'INFO';
}

export function formatCvssVector(m: CvssMetricState): string {
  return `CVSS:3.1/AV:${m.AV}/AC:${m.AC}/PR:${m.PR}/UI:${m.UI}/S:${m.S}/C:${m.C}/I:${m.I}/A:${m.A}`;
}

export function parseCvssVectorSafe(vector?: string | null): CvssMetricState {
  if (!vector) return { ...DEFAULT_CVSS_METRICS };
  const map: Record<string, string> = {};
  for (const part of vector.trim().toUpperCase().split('/').slice(1)) {
    const [k, v] = part.split(':');
    if (k && v) map[k] = v;
  }
  return {
    AV: (map.AV in AV_W ? map.AV : 'N') as CvssAV,
    AC: (map.AC in AC_W ? map.AC : 'L') as CvssAC,
    PR: (map.PR in PR_U_W ? map.PR : 'N') as CvssPR,
    UI: (map.UI in UI_W ? map.UI : 'N') as CvssUI,
    S: map.S === 'C' ? 'C' : 'U',
    C: (map.C in CIA_W ? map.C : 'H') as CvssCIA,
    I: (map.I in CIA_W ? map.I : 'N') as CvssCIA,
    A: (map.A in CIA_W ? map.A : 'N') as CvssCIA,
  };
}

export function computeCvss31Client(m: CvssMetricState) {
  const av = AV_W[m.AV];
  const ac = AC_W[m.AC];
  const pr = m.S === 'C' ? PR_C_W[m.PR] : PR_U_W[m.PR];
  const ui = UI_W[m.UI];
  const iss = 1 - (1 - CIA_W[m.C]) * (1 - CIA_W[m.I]) * (1 - CIA_W[m.A]);
  const impact =
    m.S === 'U' ? 6.42 * iss : 7.52 * (iss - 0.029) - 3.25 * Math.pow(iss - 0.02, 15);
  const exploitability = 8.22 * av * ac * pr * ui;

  let score = 0;
  if (impact > 0) {
    score =
      m.S === 'U'
        ? roundup31(Math.min(impact + exploitability, 10))
        : roundup31(Math.min(1.08 * (impact + exploitability), 10));
  }
  const severity = severityFromScore(score);
  const defaultSlaDays =
    severity === 'CRITICAL'
      ? 3
      : severity === 'HIGH'
        ? 7
        : severity === 'MEDIUM'
          ? 30
          : severity === 'LOW'
            ? 90
            : null;

  return {
    vector: formatCvssVector(m),
    score,
    severity,
    impactSubScore: Math.max(0, Number(impact.toFixed(1))),
    exploitabilitySubScore: Number(exploitability.toFixed(1)),
    defaultSlaDays,
  };
}

// ============================================================================
// UI BADGE & LIVE SLA HELPERS
// ============================================================================

export function severityBadgeClass(severity: VulnSeverity): string {
  switch (severity) {
    case 'CRITICAL':
      return 'border-red-600/40 bg-red-600/15 text-red-700 dark:text-red-300';
    case 'HIGH':
      return 'border-orange-500/40 bg-orange-500/15 text-orange-700 dark:text-orange-300';
    case 'MEDIUM':
      return 'border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300';
    case 'LOW':
      return 'border-sky-500/40 bg-sky-500/15 text-sky-700 dark:text-sky-300';
    case 'INFO':
    default:
      return 'border-slate-400/40 bg-slate-500/10 text-slate-700 dark:text-slate-300';
  }
}

export function statusBadgeClass(status: VulnStatus): string {
  switch (status) {
    case 'DRAFT':
      return 'border-slate-400/40 bg-slate-500/10 text-slate-600 dark:text-slate-300';
    case 'OPEN':
      return 'border-red-500/35 bg-red-500/10 text-red-700 dark:text-red-300';
    case 'IN_PROGRESS':
      return 'border-blue-500/35 bg-blue-500/10 text-blue-700 dark:text-blue-300';
    case 'READY_FOR_RETEST':
      return 'border-purple-500/35 bg-purple-500/10 text-purple-700 dark:text-purple-300';
    case 'CLOSED':
      return 'border-emerald-500/35 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300';
    case 'RISK_ACCEPTED':
      return 'border-amber-500/40 bg-amber-500/15 text-amber-800 dark:text-amber-300';
  }
}

export function formatStatusLabel(status: VulnStatus): string {
  return status.replace(/_/g, ' ');
}

export interface SlaCountdownDisplay {
  label: string;
  tone: 'overdue' | 'warning' | 'ok' | 'resolved' | 'none';
  className: string;
}

export function computeSlaCountdown(
  slaDeadline?: string | null,
  status?: VulnStatus,
  nowMs: number = Date.now(),
): SlaCountdownDisplay {
  if (status === 'CLOSED') {
    return {
      label: 'Remediated',
      tone: 'resolved',
      className: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
    };
  }
  if (status === 'RISK_ACCEPTED') {
    return {
      label: 'Exception Approved',
      tone: 'resolved',
      className: 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300',
    };
  }
  if (!slaDeadline) {
    return {
      label: 'Advisory (No SLA)',
      tone: 'none',
      className: 'border-border bg-muted/50 text-muted-foreground',
    };
  }

  const dueMs = new Date(slaDeadline).getTime();
  const diffMs = dueMs - nowMs;
  const absHours = Math.floor(Math.abs(diffMs) / (1000 * 60 * 60));
  const absDays = Math.floor(absHours / 24);
  const remHours = absHours % 24;

  if (diffMs < 0) {
    const label =
      absDays >= 1
        ? `OVERDUE by ${absDays}d${remHours > 0 ? ` ${remHours}h` : ''}`
        : `OVERDUE by ${Math.max(1, absHours)}h`;
    return {
      label,
      tone: 'overdue',
      className:
        'border-red-500/50 bg-red-500/15 text-red-700 dark:text-red-300 font-semibold',
    };
  }

  if (absHours <= 48) {
    const label =
      absDays >= 1 ? `${absDays}d ${remHours}h left` : `${Math.max(1, absHours)}h left`;
    return {
      label,
      tone: 'warning',
      className:
        'border-amber-500/45 bg-amber-500/15 text-amber-800 dark:text-amber-300 font-semibold',
    };
  }

  return {
    label: `${absDays}d remaining`,
    tone: 'ok',
    className: 'border-emerald-500/35 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  };
}
