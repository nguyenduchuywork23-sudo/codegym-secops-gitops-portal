export type GitRepoKind =
  | 'APPLICATION'
  | 'INFRA_GITOPS'
  | 'SECURITY_RULES'
  | 'QA_AUTOMATION'
  | 'CORP_DOCS';

export type PipelineStatus =
  | 'PENDING'
  | 'QUEUED'
  | 'RUNNING'
  | 'LINT_BUILD'
  | 'UNIT_TEST'
  | 'SECURITY_SCAN'
  | 'AWAITING_APPROVAL'
  | 'DEPLOYING'
  | 'SUCCESS'
  | 'FAILED'
  | 'BLOCKED_GATE'
  | 'CANCELLED'
  | 'ROLLED_BACK';

export type PullRequestStatus = 'OPEN' | 'MERGED' | 'CLOSED' | 'DRAFT';
export type PrReviewState = 'APPROVED' | 'CHANGES_REQUESTED' | 'COMMENTED';
export type GateStatus = 'PENDING' | 'PASSED' | 'BLOCKED';

export interface EngRepositoryItem {
  id: string;
  departmentId: string;
  orgName: string;
  name: string;
  fullName: string;
  slug: string;
  description: string | null;
  repoKind: GitRepoKind;
  primaryLanguage: string | null;
  languageStats: Record<string, number>;
  defaultBranch: string;
  visibility: string;
  cloneHttpUrl: string | null;
  cloneSshUrl: string | null;
  webUrl: string | null;
  latestCommitSha: string | null;
  latestCommitMsg: string | null;
  latestBuildStatus: PipelineStatus;
  openPrCount: number;
  openVulnCount: number;
  criticalVulnCount: number;
  updatedAt: string;
  department?: {
    id: string;
    code: string;
    name: string;
    giteaOrgName: string;
  };
  _count?: {
    pullRequests: number;
    pipelines: number;
    vulnerabilities: number;
  };
}

export interface GiteaBranchItem {
  name: string;
  commitSha: string | null;
  commitMessage: string | null;
  timestamp: string | null;
  protected: boolean;
}

export interface GiteaTreeEntry {
  path: string;
  type: 'blob' | 'tree';
  size: number;
  sha: string;
  mode: string;
}

export interface GiteaCommitItem {
  sha: string;
  html_url?: string;
  commit?: {
    message?: string;
    author?: { name?: string; email?: string; date?: string };
  };
  stats?: { total?: number; additions?: number; deletions?: number };
}

export interface SecurityGateEval {
  blocked: boolean;
  gateStatus: GateStatus;
  reason: string | null;
  activePolicyCode: string | null;
  activePolicyName: string | null;
  openCriticalVulns: number;
  openHighVulns: number;
  totalOpenVulns: number;
  openVulns: Array<{
    id: string;
    code: string;
    title: string;
    severity: string;
    status: string;
    cvssScore: number;
    filePath: string | null;
  }>;
}

export interface RepoOverviewResponse {
  repository: EngRepositoryItem;
  activeRef: string;
  branches: GiteaBranchItem[];
  tree: {
    org: string;
    repo: string;
    ref: string;
    commitSha: string | null;
    truncated: boolean;
    entries: GiteaTreeEntry[];
  };
  recentCommits: GiteaCommitItem[];
  readmeContent: string | null;
  securityGate: SecurityGateEval;
}

export interface RepoBlobResponse {
  name: string;
  path: string;
  sha: string;
  size: number;
  ref: string;
  content: string;
  downloadUrl: string | null;
}

export interface ParsedDiffLine {
  type: 'context' | 'add' | 'del' | 'hunk';
  oldLine: number | null;
  newLine: number | null;
  content: string;
}

export interface SplitDiffRow {
  isHunkHeader?: boolean;
  hunkHeader?: string;
  leftLine: number | null;
  leftContent: string;
  leftType: 'context' | 'del' | 'empty';
  rightLine: number | null;
  rightContent: string;
  rightType: 'context' | 'add' | 'empty';
}

export interface ParsedFileDiff {
  filePath: string;
  oldPath: string;
  additions: number;
  deletions: number;
  unifiedLines: ParsedDiffLine[];
  splitRows: SplitDiffRow[];
}

export interface CommitDiffResponse {
  org: string;
  repo: string;
  sha: string;
  message: string;
  author: { name?: string; email?: string; date?: string } | null;
  stats: { total?: number; additions?: number; deletions?: number } | null;
  files: Array<{ filename: string; status?: string; additions?: number; deletions?: number }>;
  diff: string;
  parsedFiles: ParsedFileDiff[];
}

export interface PrReviewItem {
  id: string;
  pullRequestId: string;
  reviewerId: string;
  state: PrReviewState;
  body: string;
  commitSha: string | null;
  filePath: string | null;
  lineNumber: number | null;
  createdAt: string;
  reviewer: {
    id: string;
    fullName: string;
    email: string;
    jobTitle?: string | null;
  };
}

export interface PipelineStageItem {
  name: string;
  status: string;
  durationSeconds?: number;
  command?: string;
}

export interface CiCdPipelineItem {
  id: string;
  code: string;
  repoId: string;
  pullRequestId: string | null;
  triggerEvent: string;
  branch: string;
  commitSha: string;
  commitMessage: string | null;
  status: PipelineStatus;
  stages: PipelineStageItem[];
  logsText: string | null;
  securityFindingsCount: number;
  durationSeconds: number | null;
  startedAt: string | null;
  finishedAt: string | null;
  createdAt: string;
  repo?: {
    id: string;
    name: string;
    slug: string;
    fullName: string;
    orgName: string;
    primaryLanguage?: string | null;
  };
  pullRequest?: {
    id: string;
    giteaPrNumber: number;
    title: string;
    status: PullRequestStatus;
  } | null;
  triggeredBy?: {
    id: string;
    fullName: string;
    email: string;
  } | null;
}

export interface PullRequestItem {
  id: string;
  repoId: string;
  giteaPrNumber: number;
  title: string;
  description: string | null;
  sourceBranch: string;
  targetBranch: string;
  headCommitSha: string;
  baseCommitSha: string | null;
  status: PullRequestStatus;
  securityGateStatus: GateStatus;
  ciStatus: PipelineStatus;
  approvalsCount: number;
  isMergeable: boolean;
  mergedAt: string | null;
  createdAt: string;
  effectiveGateBlocked?: boolean;
  effectiveGateReason?: string | null;
  author: {
    id: string;
    fullName: string;
    email: string;
    giteaUsername?: string | null;
  };
  mergedBy?: {
    id: string;
    fullName: string;
    email: string;
  } | null;
  reviews: PrReviewItem[];
  pipelines: CiCdPipelineItem[];
}

export interface PullRequestDiffResponse {
  pullRequest: PullRequestItem;
  gitea: {
    state: string;
    mergeable: boolean;
    headSha: string | null;
    baseSha: string | null;
    files: Array<{ filename: string; additions?: number; deletions?: number; status?: string }>;
  };
  diff: string;
  parsedFiles: ParsedFileDiff[];
  reviews: PrReviewItem[];
  securityGate: SecurityGateEval;
}

export interface FileTreeNode {
  name: string;
  path: string;
  type: 'tree' | 'blob';
  size: number;
  children: FileTreeNode[];
}

export function buildNestedFileTree(entries: GiteaTreeEntry[]): FileTreeNode[] {
  const root: FileTreeNode[] = [];
  const dirMap = new Map<string, FileTreeNode>();

  const sorted = [...entries].sort((a, b) => {
    if (a.type !== b.type) return a.type === 'tree' ? -1 : 1;
    return a.path.localeCompare(b.path);
  });

  const ensureDir = (dirPath: string): FileTreeNode => {
    const existing = dirMap.get(dirPath);
    if (existing) return existing;

    const parts = dirPath.split('/');
    const name = parts[parts.length - 1] || dirPath;
    const node: FileTreeNode = {
      name,
      path: dirPath,
      type: 'tree',
      size: 0,
      children: [],
    };
    dirMap.set(dirPath, node);

    if (parts.length > 1) {
      const parentPath = parts.slice(0, -1).join('/');
      const parent = ensureDir(parentPath);
      if (!parent.children.some((c) => c.path === node.path)) {
        parent.children.push(node);
      }
    } else {
      root.push(node);
    }
    return node;
  };

  for (const entry of sorted) {
    if (entry.type === 'tree') {
      ensureDir(entry.path);
    } else {
      const parts = entry.path.split('/');
      const name = parts[parts.length - 1] || entry.path;
      const fileNode: FileTreeNode = {
        name,
        path: entry.path,
        type: 'blob',
        size: entry.size,
        children: [],
      };
      if (parts.length > 1) {
        const parent = ensureDir(parts.slice(0, -1).join('/'));
        parent.children.push(fileNode);
      } else {
        root.push(fileNode);
      }
    }
  }

  const sortNodes = (nodes: FileTreeNode[]) => {
    nodes.sort((a, b) => {
      if (a.type !== b.type) return a.type === 'tree' ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
    nodes.forEach((n) => sortNodes(n.children));
  };
  sortNodes(root);

  return root;
}

export function languageColorDot(lang: string): string {
  const normalized = lang.toLowerCase();
  if (normalized.includes('typescript')) return 'bg-blue-500';
  if (normalized.includes('javascript')) return 'bg-yellow-400';
  if (normalized.includes('yaml') || normalized.includes('yml')) return 'bg-rose-500';
  if (normalized.includes('docker')) return 'bg-sky-500';
  if (normalized.includes('go')) return 'bg-cyan-500';
  if (normalized.includes('python')) return 'bg-indigo-500';
  if (normalized.includes('markdown')) return 'bg-emerald-500';
  if (normalized.includes('shell')) return 'bg-lime-500';
  return 'bg-violet-500';
}

export function pipelineBadgeVariant(
  status?: string | null,
): 'success' | 'destructive' | 'warning' | 'secondary' {
  if (status === 'SUCCESS' || status === 'PASSED') return 'success';
  if (status === 'FAILED' || status === 'BLOCKED_GATE' || status === 'BLOCKED') {
    return 'destructive';
  }
  if (status === 'RUNNING' || status === 'QUEUED' || status === 'PENDING') {
    return 'warning';
  }
  return 'secondary';
}

export function shortSha(sha?: string | null): string {
  if (!sha) return '—';
  return sha.slice(0, 8);
}
