import {
  AccessLevel,
  ApprovalAction,
  ApprovalEntityType,
  ApprovalStatus,
  CandidateStage,
  DepartmentMemberRole,
  DeployEnvironment,
  DeploymentStatus,
  DocumentCategory,
  DocumentStatus,
  EmploymentType,
  GateStatus,
  GitRepoKind,
  JobStatus,
  NotificationType,
  PipelineStatus,
  PipelineTrigger,
  PrismaClient,
  PullRequestStatus,
  QaDefectStatus,
  QaSignOffStatus,
  ReleaseTrainStatus,
  RequisitionStatus,
  SystemHealthStatus,
  SystemSyncStatus,
  TestRunStatus,
  TestSuiteType,
  VulnProjectRole,
  VulnProjectStatus,
  VulnSeverity,
  VulnStatus,
} from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { createHash } from 'crypto';
import * as fs from 'fs';
import * as Minio from 'minio';
import * as path from 'path';

function loadEnvFile(filePath: string) {
  if (!fs.existsSync(filePath)) return;
  const content = fs.readFileSync(filePath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIdx = line.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = line.slice(0, eqIdx).trim();
    let val = line.slice(eqIdx + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

loadEnvFile(path.resolve(__dirname, '../.env'));
loadEnvFile(path.resolve(__dirname, '../../../.env'));

const prisma = new PrismaClient();

export const SEED_DEFAULT_PASSWORD = 'Password123!';

const PERMISSIONS_CATALOG: Array<{
  code: string;
  module: string;
  action: string;
  description: string;
}> = [
  // IAM & RBAC
  { code: 'iam:read', module: 'iam', action: 'read', description: 'View users, departments, and directory profiles' },
  { code: 'iam:write', module: 'iam', action: 'write', description: 'Create and update user accounts' },
  { code: 'iam:manage', module: 'iam', action: 'manage', description: 'Manage users, departments, sessions, and security settings' },
  { code: 'roles:read', module: 'roles', action: 'read', description: 'View roles and permissions' },
  { code: 'roles:manage', module: 'roles', action: 'manage', description: 'Create, update, and assign roles/permissions' },
  { code: 'acl:read', module: 'acl', action: 'read', description: 'Inspect resource ACL entries' },
  { code: 'acl:manage', module: 'acl', action: 'manage', description: 'Grant and revoke per-resource ACL entries' },
  // Approvals
  { code: 'approvals:read', module: 'approvals', action: 'read', description: 'View approval workflows and requests' },
  { code: 'approvals:create', module: 'approvals', action: 'create', description: 'Submit items for polymorphic approval' },
  { code: 'approvals:decide', module: 'approvals', action: 'decide', description: 'Approve or reject workflow steps' },
  { code: 'approvals:manage', module: 'approvals', action: 'manage', description: 'Configure approval workflow definitions' },
  // Storage
  { code: 'storage:read', module: 'storage', action: 'read', description: 'Generate download URLs and view file metadata' },
  { code: 'storage:upload', module: 'storage', action: 'upload', description: 'Upload files and new file versions' },
  { code: 'storage:delete', module: 'storage', action: 'delete', description: 'Soft-delete stored files' },
  // Audit
  { code: 'audit:read', module: 'audit', action: 'read', description: 'View system-wide immutable audit logs' },
  // Git & CI/CD (ENG-PROD)
  { code: 'git:read', module: 'git', action: 'read', description: 'Browse department Git repositories, commits, and diffs' },
  { code: 'git:write', module: 'git', action: 'write', description: 'Create repositories, push commits, and open pull requests' },
  { code: 'git:manage', module: 'git', action: 'manage', description: 'Administer repository webhooks, branch protection, and gates' },
  { code: 'cicd:read', module: 'cicd', action: 'read', description: 'Inspect CI/CD pipeline runs and stage logs' },
  { code: 'cicd:manage', module: 'cicd', action: 'manage', description: 'Trigger, retry, or configure CI/CD pipelines' },
  // Infra & GitOps (INFRA-SRE)
  { code: 'infra:read', module: 'infra', action: 'read', description: 'View managed systems, GitOps sync health, and quotas' },
  { code: 'infra:deploy', module: 'infra', action: 'deploy', description: 'Execute production CD syncs and 1-click rollbacks' },
  { code: 'infra:manage', module: 'infra', action: 'manage', description: 'Register managed systems and configure GitOps bindings' },
  // QA & Release Management (QA-REL)
  { code: 'qa:read', module: 'qa', action: 'read', description: 'View release trains, test suite runs, and defects' },
  { code: 'qa:write', module: 'qa', action: 'write', description: 'Manage release trains, trigger E2E runs, and triage defects' },
  { code: 'qa:signoff', module: 'qa', action: 'signoff', description: 'Execute mandatory QA release checklist sign-off' },
  // ATS (PEOPLE-OPS)
  { code: 'ats:read', module: 'ats', action: 'read', description: 'View requisitions, jobs, candidates, interviews, and scorecards' },
  { code: 'ats:write', module: 'ats', action: 'write', description: 'Manage candidates, interviews, scorecards, and offers' },
  { code: 'ats:manage', module: 'ats', action: 'manage', description: 'Approve requisitions, publish jobs, and manage pipelines' },
  { code: 'ats:onboard', module: 'ats', action: 'onboard', description: 'Execute atomic onboarding to IAM, Gitea Org, and DMS' },
  // Vulnerability Tracker (CYBER-SEC)
  { code: 'vuln:read', module: 'vuln', action: 'read', description: 'View assigned pentest projects and vulnerabilities' },
  { code: 'vuln:write', module: 'vuln', action: 'write', description: 'Create and update vulnerabilities, PoCs, and security gates' },
  { code: 'vuln:manage', module: 'vuln', action: 'manage', description: 'Create pentest projects, assign members, and verify fixes' },
  { code: 'vuln:export', module: 'vuln', action: 'export', description: 'Export vulnerability assessment reports to DMS' },
  // Document Management System (PEOPLE-OPS / Corporate DMS)
  { code: 'dms:read', module: 'dms', action: 'read', description: 'Browse folders and preview permitted documents' },
  { code: 'dms:write', module: 'dms', action: 'write', description: 'Create folders, documents, and upload versions' },
  { code: 'dms:publish', module: 'dms', action: 'publish', description: 'Submit official document versions for publication' },
  { code: 'dms:manage', module: 'dms', action: 'manage', description: 'Administer DMS folder structure and document ACLs' },
];

const ALL_PERMISSION_CODES = PERMISSIONS_CATALOG.map((p) => p.code);

const ROLE_DEFINITIONS: Array<{
  name: string;
  displayName: string;
  description: string;
  isSystem: boolean;
  isPrivileged: boolean;
  permissions: string[];
}> = [
  {
    name: 'ADMIN',
    displayName: 'System Administrator',
    description: 'Full administrative control across all 6 Corporate Departments, GitOps, IAM, and GRC.',
    isSystem: true,
    isPrivileged: true,
    permissions: ALL_PERMISSION_CODES,
  },
  {
    name: 'SUPER_ADMIN',
    displayName: 'Enterprise Super Administrator',
    description: 'Executive root governance role with TOTP 2FA enforcement across all 6 Corporate Workspaces.',
    isSystem: true,
    isPrivileged: true,
    permissions: ALL_PERMISSION_CODES,
  },
  {
    name: 'EXEC_AUDITOR',
    displayName: 'Executive GRC & Compliance Auditor',
    description: 'Audits immutable logs, SLA compliance, RBAC matrices, and multi-department approvals.',
    isSystem: true,
    isPrivileged: true,
    permissions: [
      'iam:read',
      'roles:read',
      'acl:read',
      'audit:read',
      'approvals:read',
      'approvals:decide',
      'git:read',
      'cicd:read',
      'infra:read',
      'qa:read',
      'vuln:read',
      'ats:read',
      'dms:read',
      'storage:read',
    ],
  },
  {
    name: 'SECURITY_LEAD',
    displayName: 'Security Operations Lead',
    description: 'Leads CYBER-SEC vulnerability lifecycle, CI security gates, risk exceptions, and compliance sign-offs.',
    isSystem: true,
    isPrivileged: true,
    permissions: [
      'iam:read',
      'roles:read',
      'acl:read',
      'acl:manage',
      'git:read',
      'git:write',
      'cicd:read',
      'vuln:read',
      'vuln:write',
      'vuln:manage',
      'vuln:export',
      'dms:read',
      'dms:write',
      'dms:publish',
      'dms:manage',
      'approvals:read',
      'approvals:create',
      'approvals:decide',
      'storage:read',
      'storage:upload',
      'storage:delete',
      'audit:read',
    ],
  },
  {
    name: 'PENTESTER',
    displayName: 'Offensive Security Pentester',
    description: 'Conducts penetration tests, logs vulnerabilities tied to Git commits, uploads PoCs, and exports reports.',
    isSystem: true,
    isPrivileged: false,
    permissions: [
      'git:read',
      'cicd:read',
      'vuln:read',
      'vuln:write',
      'vuln:export',
      'dms:read',
      'dms:write',
      'dms:publish',
      'approvals:read',
      'approvals:create',
      'storage:read',
      'storage:upload',
    ],
  },
  {
    name: 'ENG_LEAD',
    displayName: 'Product Engineering Lead',
    description: 'Leads ENG-PROD repositories, code reviews, pull requests, and CI build pipelines.',
    isSystem: true,
    isPrivileged: false,
    permissions: [
      'iam:read',
      'git:read',
      'git:write',
      'git:manage',
      'cicd:read',
      'cicd:manage',
      'vuln:read',
      'vuln:write',
      'qa:read',
      'dms:read',
      'approvals:read',
      'approvals:create',
      'approvals:decide',
      'storage:read',
      'storage:upload',
    ],
  },
  {
    name: 'DEVELOPER',
    displayName: 'Software Developer',
    description: 'Develops application services, submits pull requests, remediates assigned vulnerabilities, and reads docs.',
    isSystem: true,
    isPrivileged: false,
    permissions: [
      'git:read',
      'git:write',
      'cicd:read',
      'vuln:read',
      'vuln:write',
      'qa:read',
      'dms:read',
      'approvals:read',
      'approvals:create',
      'storage:read',
      'storage:upload',
    ],
  },
  {
    name: 'INFRA_LEAD',
    displayName: 'Infrastructure & SRE Lead',
    description: 'Governs INFRA-SRE managed systems, GitOps manifest repos, and gated production CD deployments.',
    isSystem: true,
    isPrivileged: true,
    permissions: [
      'iam:read',
      'git:read',
      'git:write',
      'git:manage',
      'cicd:read',
      'cicd:manage',
      'infra:read',
      'infra:deploy',
      'infra:manage',
      'qa:read',
      'dms:read',
      'approvals:read',
      'approvals:create',
      'approvals:decide',
      'storage:read',
      'storage:upload',
      'audit:read',
    ],
  },
  {
    name: 'QA_LEAD',
    displayName: 'QA & Release Management Lead',
    description: 'Manages QA-REL release trains, automated E2E suites, regression defects, and production QA sign-offs.',
    isSystem: true,
    isPrivileged: false,
    permissions: [
      'iam:read',
      'git:read',
      'git:write',
      'cicd:read',
      'cicd:manage',
      'qa:read',
      'qa:write',
      'qa:signoff',
      'infra:read',
      'vuln:read',
      'dms:read',
      'approvals:read',
      'approvals:create',
      'approvals:decide',
      'storage:read',
      'storage:upload',
    ],
  },
  {
    name: 'HR',
    displayName: 'People Ops & Talent Lead',
    description: 'Manages PEOPLE-OPS headcount requisitions, ATS Kanban, candidate onboarding, and corporate DMS.',
    isSystem: true,
    isPrivileged: false,
    permissions: [
      'iam:read',
      'iam:write',
      'roles:read',
      'git:read',
      'git:write',
      'ats:read',
      'ats:write',
      'ats:manage',
      'ats:onboard',
      'dms:read',
      'dms:write',
      'dms:publish',
      'dms:manage',
      'approvals:read',
      'approvals:create',
      'approvals:decide',
      'storage:read',
      'storage:upload',
    ],
  },
];

const DEPARTMENTS_CATALOG = [
  {
    code: 'EXEC-GRC',
    name: 'Executive & Governance / Risk / Compliance',
    slug: 'exec',
    workspacePath: '/ws/exec',
    giteaOrgName: 'exec-grc',
    description: 'Enterprise KPIs, Unified Polymorphic Approvals, Dynamic IAM Matrix, and Immutable Audit Trail.',
    leadEmail: 'admin@secops.local',
  },
  {
    code: 'ENG-PROD',
    name: 'Product Engineering',
    slug: 'eng',
    workspacePath: '/ws/eng',
    giteaOrgName: 'eng-prod',
    description: 'Application Git repositories, source code browser, Pull Requests, and CI build/test/scan pipelines.',
    leadEmail: 'englead@secops.local',
  },
  {
    code: 'CYBER-SEC',
    name: 'Cybersecurity & AppSec',
    slug: 'sec',
    workspacePath: '/ws/sec',
    giteaOrgName: 'cyber-sec',
    description: 'CVSS v3.1 risk telemetry, Vulnerability lifecycle, CI/CD Security Gates, and DMS executive reports.',
    leadEmail: 'seclead@secops.local',
  },
  {
    code: 'INFRA-SRE',
    name: 'Infrastructure, Cloud & GitOps',
    slug: 'infra',
    workspacePath: '/ws/infra',
    giteaOrgName: 'infra-sre',
    description: 'Managed production systems, GitOps declarative repositories, gated CD deployments, and resource health.',
    leadEmail: 'infra@secops.local',
  },
  {
    code: 'QA-REL',
    name: 'Quality Assurance & Release Management',
    slug: 'qa',
    workspacePath: '/ws/qa',
    giteaOrgName: 'qa-rel',
    description: 'Release Train calendar, automated Playwright E2E runs, regression defect triage, and QA release sign-off.',
    leadEmail: 'qa@secops.local',
  },
  {
    code: 'PEOPLE-OPS',
    name: 'People Operations, Talent & Corporate DMS',
    slug: 'people',
    workspacePath: '/ws/people',
    giteaOrgName: 'people-ops',
    description: 'Headcount requisitions, ATS Kanban pipeline, atomic employee onboarding, and versioned Corporate DMS.',
    leadEmail: 'hr@secops.local',
  },
] as const;

const SEED_USERS: Array<{
  email: string;
  giteaUsername: string;
  fullName: string;
  department: string;
  departmentCode: string;
  memberRole: DepartmentMemberRole;
  jobTitle: string;
  roles: string[];
}> = [
  {
    email: 'admin@secops.local',
    giteaUsername: 'ada-admin',
    fullName: 'Ada Lovelace (Admin)',
    department: 'Platform & Governance',
    departmentCode: 'EXEC-GRC',
    memberRole: DepartmentMemberRole.HEAD,
    jobTitle: 'Chief Information Security & Platform Admin',
    roles: ['ADMIN', 'SUPER_ADMIN'],
  },
  {
    email: 'auditor@secops.local',
    giteaUsername: 'claire-auditor',
    fullName: 'Claire Sterling (Exec Auditor)',
    department: 'Governance, Risk & Compliance',
    departmentCode: 'EXEC-GRC',
    memberRole: DepartmentMemberRole.AUDITOR,
    jobTitle: 'VP of Enterprise Risk & Internal Audit',
    roles: ['EXEC_AUDITOR'],
  },
  {
    email: 'englead@secops.local',
    giteaUsername: 'victor-englead',
    fullName: 'Victor Tran (Engineering Lead)',
    department: 'Product Engineering',
    departmentCode: 'ENG-PROD',
    memberRole: DepartmentMemberRole.HEAD,
    jobTitle: 'VP of Product Engineering',
    roles: ['ENG_LEAD', 'DEVELOPER'],
  },
  {
    email: 'developer@secops.local',
    giteaUsername: 'devon-dev',
    fullName: 'Devon Lin (Developer)',
    department: 'Core Engineering',
    departmentCode: 'ENG-PROD',
    memberRole: DepartmentMemberRole.MEMBER,
    jobTitle: 'Staff Backend Engineer',
    roles: ['DEVELOPER'],
  },
  {
    email: 'seclead@secops.local',
    giteaUsername: 'marcus-seclead',
    fullName: 'Marcus Vance (Security Lead)',
    department: 'Application Security',
    departmentCode: 'CYBER-SEC',
    memberRole: DepartmentMemberRole.HEAD,
    jobTitle: 'Head of Offensive & Compliance Security',
    roles: ['SECURITY_LEAD'],
  },
  {
    email: 'pentester@secops.local',
    giteaUsername: 'alex-pentester',
    fullName: 'Alex Mercer (Pentester)',
    department: 'Offensive Security',
    departmentCode: 'CYBER-SEC',
    memberRole: DepartmentMemberRole.MEMBER,
    jobTitle: 'Senior Penetration Tester',
    roles: ['PENTESTER'],
  },
  {
    email: 'infra@secops.local',
    giteaUsername: 'sanjay-sre',
    fullName: 'Sanjay Patel (Infra & SRE Lead)',
    department: 'Cloud Infrastructure & SRE',
    departmentCode: 'INFRA-SRE',
    memberRole: DepartmentMemberRole.HEAD,
    jobTitle: 'Principal Cloud & GitOps Architect',
    roles: ['INFRA_LEAD'],
  },
  {
    email: 'qa@secops.local',
    giteaUsername: 'minh-qalead',
    fullName: 'Minh Nguyen (QA & Release Lead)',
    department: 'Quality Assurance & Release',
    departmentCode: 'QA-REL',
    memberRole: DepartmentMemberRole.HEAD,
    jobTitle: 'Head of Quality Engineering & Release Train',
    roles: ['QA_LEAD'],
  },
  {
    email: 'hr@secops.local',
    giteaUsername: 'hannah-hr',
    fullName: 'Hannah Reyes (HR)',
    department: 'People & Talent',
    departmentCode: 'PEOPLE-OPS',
    memberRole: DepartmentMemberRole.HEAD,
    jobTitle: 'Director of People Operations & Talent',
    roles: ['HR'],
  },
];

// ============================================================================
// Lightweight Live Gitea Seeder Helper (Talks to real Gitea on port 3002)
// ============================================================================
class GiteaSeedHelper {
  private readonly baseUrl: string;
  private readonly adminUser: string;
  private readonly adminPassword: string;
  private readonly webhookSecret: string;
  private readonly webhookUrl: string;
  private token: string | null;

  constructor() {
    this.baseUrl = (process.env.GITEA_URL || 'http://localhost:3002').replace(/\/+$/, '');
    this.adminUser = process.env.GITEA_ADMIN_USER || 'secopsadmin';
    this.adminPassword = process.env.GITEA_ADMIN_PASSWORD || 'SecOpsGitAdmin123!';
    this.webhookSecret =
      process.env.GITEA_WEBHOOK_SECRET || 'secops-gitea-webhook-hmac-secret-2026';
    this.webhookUrl =
      process.env.GITEA_WEBHOOK_TARGET_URL ||
      'http://host.docker.internal:4000/api/gitea/webhooks';
    this.token = (process.env.GITEA_ADMIN_TOKEN || '').trim() || null;
  }

  private basicHeader(): string {
    return `Basic ${Buffer.from(`${this.adminUser}:${this.adminPassword}`, 'utf8').toString('base64')}`;
  }

  async ensureReady(): Promise<boolean> {
    try {
      const vRes = await fetch(`${this.baseUrl}/api/v1/version`);
      if (!vRes.ok) return false;

      if (!this.token) {
        const tokRes = await fetch(
          `${this.baseUrl}/api/v1/users/${encodeURIComponent(this.adminUser)}/tokens`,
          {
            method: 'POST',
            headers: {
              Authorization: this.basicHeader(),
              'Content-Type': 'application/json',
              Accept: 'application/json',
            },
            body: JSON.stringify({
              name: `seed-token-${Date.now()}`,
              scopes: ['all'],
            }),
          },
        );
        if (tokRes.ok) {
          const json = (await tokRes.json()) as { sha1?: string };
          this.token = json.sha1 || null;
        }
      }
      return true;
    } catch {
      return false;
    }
  }

  async request<T = any>(
    apiPath: string,
    init: RequestInit = {},
    allow404 = false,
  ): Promise<T | null> {
    const authHeader = this.token ? `token ${this.token}` : this.basicHeader();
    let res = await fetch(`${this.baseUrl}${apiPath}`, {
      ...init,
      headers: {
        Accept: 'application/json',
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
        Authorization: authHeader,
        ...(init.headers || {}),
      },
    });

    if (res.status === 401 && this.token) {
      this.token = null;
      res = await fetch(`${this.baseUrl}${apiPath}`, {
        ...init,
        headers: {
          Accept: 'application/json',
          ...(init.body ? { 'Content-Type': 'application/json' } : {}),
          Authorization: this.basicHeader(),
          ...(init.headers || {}),
        },
      });
    }

    if (allow404 && res.status === 404) return null;
    if (!res.ok) {
      const errBody = await res.text().catch(() => '');
      throw new Error(`Gitea ${init.method || 'GET'} ${apiPath} -> ${res.status}: ${errBody}`);
    }
    if (res.status === 204) return null;
    return (await res.json()) as T;
  }

  async ensureOrg(orgName: string, fullName: string, description: string): Promise<number> {
    let org = await this.request<{ id: number }>(
      `/api/v1/orgs/${encodeURIComponent(orgName)}`,
      { method: 'GET' },
      true,
    );
    if (!org) {
      org = await this.request<{ id: number }>('/api/v1/orgs', {
        method: 'POST',
        body: JSON.stringify({
          username: orgName,
          full_name: fullName,
          description,
          visibility: 'public',
          repo_admin_change_team_access: true,
        }),
      });
    }
    return org!.id;
  }

  async ensureUserAndOrgMember(params: {
    username: string;
    email: string;
    fullName: string;
    orgName: string;
  }): Promise<number | null> {
    let gUser = await this.request<{ id: number }>(
      `/api/v1/users/${encodeURIComponent(params.username)}`,
      { method: 'GET' },
      true,
    );
    if (!gUser) {
      gUser = await this.request<{ id: number }>('/api/v1/admin/users', {
        method: 'POST',
        body: JSON.stringify({
          username: params.username,
          email: params.email,
          full_name: params.fullName,
          password: SEED_DEFAULT_PASSWORD,
          must_change_password: false,
          send_notify: false,
          visibility: 'public',
        }),
      });
    }

    const teams =
      (await this.request<Array<{ id: number }>>(
        `/api/v1/orgs/${encodeURIComponent(params.orgName)}/teams`,
        { method: 'GET' },
        true,
      )) ?? [];
    if (teams[0]) {
      await this.request(
        `/api/v1/teams/${teams[0].id}/members/${encodeURIComponent(params.username)}`,
        { method: 'PUT' },
      );
    }
    return gUser?.id ?? null;
  }

  async ensureRepoWithFiles(params: {
    orgName: string;
    repoName: string;
    description: string;
    files: Array<{ path: string; content: string }>;
    commitMessage: string;
  }): Promise<{
    id: number;
    cloneUrl: string;
    sshUrl: string;
    webUrl: string;
    headSha: string;
    headMsg: string;
    webhookId: number | null;
  }> {
    let repo = await this.request<{
      id: number;
      clone_url: string;
      ssh_url: string;
      html_url: string;
    }>(
      `/api/v1/repos/${encodeURIComponent(params.orgName)}/${encodeURIComponent(params.repoName)}`,
      { method: 'GET' },
      true,
    );

    const isFresh = !repo;
    if (!repo) {
      repo = await this.request(
        `/api/v1/orgs/${encodeURIComponent(params.orgName)}/repos`,
        {
          method: 'POST',
          body: JSON.stringify({
            name: params.repoName,
            description: params.description,
            private: false,
            auto_init: true,
            default_branch: 'main',
            readme: 'Default',
          }),
        },
      );
    }

    if (isFresh && params.files.length > 0) {
      await this.commitFiles(params.orgName, params.repoName, {
        branch: 'main',
        message: params.commitMessage,
        files: params.files,
      });
    }

    const hooks =
      (await this.request<Array<{ id: number; config?: { url?: string } }>>(
        `/api/v1/repos/${encodeURIComponent(params.orgName)}/${encodeURIComponent(params.repoName)}/hooks`,
        { method: 'GET' },
        true,
      )) ?? [];
    let webhookId = hooks.find((h) => h.config?.url === this.webhookUrl)?.id ?? null;
    if (!webhookId) {
      const hook = await this.request<{ id: number }>(
        `/api/v1/repos/${encodeURIComponent(params.orgName)}/${encodeURIComponent(params.repoName)}/hooks`,
        {
          method: 'POST',
          body: JSON.stringify({
            type: 'gitea',
            active: true,
            branch_filter: '*',
            events: ['push', 'pull_request', 'create'],
            config: {
              url: this.webhookUrl,
              content_type: 'json',
              secret: this.webhookSecret,
            },
          }),
        },
      );
      webhookId = hook?.id ?? null;
    }

    const commits =
      (await this.request<Array<{ sha: string; commit?: { message?: string } }>>(
        `/api/v1/repos/${encodeURIComponent(params.orgName)}/${encodeURIComponent(params.repoName)}/commits?sha=main&limit=1`,
      )) ?? [];
    const headSha = commits[0]?.sha || '0000000000000000000000000000000000000000';
    const headMsg = commits[0]?.commit?.message?.split('\n')[0] || params.commitMessage;

    return {
      id: repo!.id,
      cloneUrl: repo!.clone_url,
      sshUrl: repo!.ssh_url,
      webUrl: repo!.html_url,
      headSha,
      headMsg,
      webhookId,
    };
  }

  async commitFiles(
    orgName: string,
    repoName: string,
    input: {
      branch: string;
      newBranch?: string;
      message: string;
      files: Array<{ path: string; content: string }>;
    },
  ): Promise<string | null> {
    const targetRef = input.newBranch || input.branch;
    if (input.newBranch) {
      const existingBranch = await this.request<{ commit?: { id?: string } }>(
        `/api/v1/repos/${encodeURIComponent(orgName)}/${encodeURIComponent(repoName)}/branches/${encodeURIComponent(input.newBranch)}`,
        { method: 'GET' },
        true,
      );
      if (existingBranch?.commit?.id) {
        return existingBranch.commit.id;
      }
    }

    const ops: Array<{
      operation: 'create' | 'update';
      path: string;
      content: string;
      sha?: string;
    }> = [];

    for (const f of input.files) {
      const existing = await this.request<{ sha?: string }>(
        `/api/v1/repos/${encodeURIComponent(orgName)}/${encodeURIComponent(repoName)}/contents/${f.path}?ref=${encodeURIComponent(input.branch)}`,
        { method: 'GET' },
        true,
      );
      ops.push({
        operation: existing?.sha ? 'update' : 'create',
        path: f.path,
        content: Buffer.from(f.content, 'utf8').toString('base64'),
        ...(existing?.sha ? { sha: existing.sha } : {}),
      });
    }

    const res = await this.request<{ commit?: { sha?: string } }>(
      `/api/v1/repos/${encodeURIComponent(orgName)}/${encodeURIComponent(repoName)}/contents`,
      {
        method: 'POST',
        body: JSON.stringify({
          branch: input.branch,
          ...(input.newBranch ? { new_branch: input.newBranch } : {}),
          message: input.message,
          files: ops,
        }),
      },
    );

    return res?.commit?.sha || targetRef;
  }

  async ensurePullRequest(params: {
    orgName: string;
    repoName: string;
    head: string;
    base: string;
    title: string;
    body: string;
  }): Promise<{
    id: number;
    number: number;
    headSha: string;
    baseSha: string;
  }> {
    const openPrs =
      (await this.request<
        Array<{
          id: number;
          number: number;
          head: { ref: string; sha: string };
          base: { ref: string; sha: string };
        }>
      >(
        `/api/v1/repos/${encodeURIComponent(params.orgName)}/${encodeURIComponent(params.repoName)}/pulls?state=open`,
        { method: 'GET' },
        true,
      )) ?? [];

    let pr = openPrs.find(
      (item) => item.head?.ref === params.head && item.base?.ref === params.base,
    );
    if (!pr) {
      pr =
        (await this.request(
          `/api/v1/repos/${encodeURIComponent(params.orgName)}/${encodeURIComponent(params.repoName)}/pulls`,
          {
            method: 'POST',
            body: JSON.stringify({
              title: params.title,
              body: params.body,
              head: params.head,
              base: params.base,
            }),
          },
        )) ?? undefined;
    }

    return {
      id: pr!.id,
      number: pr!.number,
      headSha: pr!.head?.sha || '0000000',
      baseSha: pr!.base?.sha || '0000000',
    };
  }
}

async function uploadSeedBufferToMinio(params: {
  fileName: string;
  mimeType: string;
  content: string;
  module: string;
  uploadedById: string;
}) {
  const bucket = process.env.MINIO_BUCKET || 'secops-files';
  const buf = Buffer.from(params.content, 'utf8');
  const sha256 = createHash('sha256').update(buf).digest('hex');
  const s3Key = `${params.module.toLowerCase()}/seed/${params.fileName}`;

  try {
    const minio = new Minio.Client({
      endPoint: process.env.MINIO_ENDPOINT || 'localhost',
      port: Number(process.env.MINIO_PORT || '9000'),
      useSSL: process.env.MINIO_USE_SSL === 'true',
      accessKey: process.env.MINIO_ACCESS_KEY || 'minioadmin',
      secretKey: process.env.MINIO_SECRET_KEY || 'minioadmin123',
    });
    const exists = await minio.bucketExists(bucket);
    if (!exists) {
      await minio.makeBucket(bucket, 'us-east-1');
    }
    await minio.putObject(bucket, s3Key, buf, buf.length, {
      'Content-Type': params.mimeType,
    });
  } catch (err) {
    console.warn(`⚠️ MinIO seed upload fallback (${(err as Error).message})`);
  }

  const stored = await prisma.storedFile.create({
    data: {
      originalName: params.fileName,
      mimeType: params.mimeType,
      bucket,
      currentVersion: 1,
      sizeBytes: buf.length,
      uploadedById: params.uploadedById,
      module: params.module.toUpperCase(),
      versions: {
        create: {
          versionNumber: 1,
          versionLabel: 'v1.0',
          s3Key,
          sha256,
          checksum: sha256,
          sizeBytes: buf.length,
          mimeType: params.mimeType,
          uploadedById: params.uploadedById,
          changeNote: 'Seeded initial v1.0 corporate artifact',
          isUploaded: true,
        },
      },
    },
    include: { versions: true },
  });

  return stored;
}

async function main() {
  console.log('🌱 Starting Enterprise SEC-OPS, GitOps & GRC 6-Department Seed...');

  // 1. Seed Permissions
  const permissionMap = new Map<string, string>();
  for (const perm of PERMISSIONS_CATALOG) {
    const record = await prisma.permission.upsert({
      where: { code: perm.code },
      update: {
        module: perm.module,
        action: perm.action,
        description: perm.description,
        deletedAt: null,
      },
      create: perm,
    });
    permissionMap.set(perm.code, record.id);
  }
  console.log(`✅ Seeded ${permissionMap.size} RBAC permissions.`);

  // 2. Seed Roles & RolePermissions
  const roleMap = new Map<string, string>();
  for (const roleDef of ROLE_DEFINITIONS) {
    const role = await prisma.role.upsert({
      where: { name: roleDef.name },
      update: {
        displayName: roleDef.displayName,
        description: roleDef.description,
        isSystem: roleDef.isSystem,
        isPrivileged: roleDef.isPrivileged,
        deletedAt: null,
      },
      create: {
        name: roleDef.name,
        displayName: roleDef.displayName,
        description: roleDef.description,
        isSystem: roleDef.isSystem,
        isPrivileged: roleDef.isPrivileged,
      },
    });
    roleMap.set(role.name, role.id);

    for (const permCode of roleDef.permissions) {
      const permissionId = permissionMap.get(permCode);
      if (!permissionId) continue;
      await prisma.rolePermission.upsert({
        where: {
          roleId_permissionId: {
            roleId: role.id,
            permissionId,
          },
        },
        update: { deletedAt: null },
        create: {
          roleId: role.id,
          permissionId,
        },
      });
    }
  }
  console.log(`✅ Seeded ${roleMap.size} enterprise roles with permission mappings.`);

  // 3. Seed Users & UserRoles
  const passwordHash = await bcrypt.hash(SEED_DEFAULT_PASSWORD, 10);
  const userByEmail = new Map<string, string>();
  const userByRole = new Map<string, string>();

  for (const u of SEED_USERS) {
    const user = await prisma.user.upsert({
      where: { email: u.email },
      update: {
        fullName: u.fullName,
        department: u.department,
        jobTitle: u.jobTitle,
        giteaUsername: u.giteaUsername,
        passwordHash,
        isActive: true,
        emailVerified: true,
        deletedAt: null,
      },
      create: {
        email: u.email,
        giteaUsername: u.giteaUsername,
        passwordHash,
        fullName: u.fullName,
        department: u.department,
        jobTitle: u.jobTitle,
        isActive: true,
        emailVerified: true,
      },
    });
    userByEmail.set(u.email, user.id);

    for (const rName of u.roles) {
      if (!userByRole.has(rName)) {
        userByRole.set(rName, user.id);
      }
      const roleId = roleMap.get(rName)!;
      await prisma.userRole.upsert({
        where: {
          userId_roleId: {
            userId: user.id,
            roleId,
          },
        },
        update: { deletedAt: null },
        create: {
          userId: user.id,
          roleId,
        },
      });
    }
  }
  console.log(
    `✅ Seeded ${userByEmail.size} user accounts across all 6 departments (password: ${SEED_DEFAULT_PASSWORD}).`,
  );

  // 4. Seed 6 Corporate Departments & Sync 1-to-1 with 6 Gitea Organizations
  const gitea = new GiteaSeedHelper();
  const giteaReady = await gitea.ensureReady();
  if (!giteaReady) {
    throw new Error(
      'Gitea container is unreachable on GITEA_URL (http://localhost:3002). Ensure docker compose is running!',
    );
  }

  const deptByCode = new Map<string, { id: string; giteaOrgName: string }>();
  for (const d of DEPARTMENTS_CATALOG) {
    const giteaOrgId = await gitea.ensureOrg(
      d.giteaOrgName,
      `${d.code} — ${d.name}`,
      d.description,
    );
    const headUserId = userByEmail.get(d.leadEmail) ?? null;

    const dept = await prisma.department.upsert({
      where: { code: d.code },
      update: {
        name: d.name,
        slug: d.slug,
        workspacePath: d.workspacePath,
        giteaOrgName: d.giteaOrgName,
        giteaOrgId,
        description: d.description,
        headUserId,
        isActive: true,
        deletedAt: null,
      },
      create: {
        code: d.code,
        name: d.name,
        slug: d.slug,
        workspacePath: d.workspacePath,
        giteaOrgName: d.giteaOrgName,
        giteaOrgId,
        description: d.description,
        headUserId,
        isActive: true,
      },
    });
    deptByCode.set(d.code, { id: dept.id, giteaOrgName: dept.giteaOrgName });
  }

  // Link DepartmentMembers & provision real Gitea users + Org team memberships
  for (const u of SEED_USERS) {
    const userId = userByEmail.get(u.email)!;
    const deptInfo = deptByCode.get(u.departmentCode)!;

    await prisma.departmentMember.upsert({
      where: {
        departmentId_userId: {
          departmentId: deptInfo.id,
          userId,
        },
      },
      update: {
        memberRole: u.memberRole,
        isPrimary: true,
        deletedAt: null,
      },
      create: {
        departmentId: deptInfo.id,
        userId,
        memberRole: u.memberRole,
        isPrimary: true,
      },
    });

    const giteaUserId = await gitea.ensureUserAndOrgMember({
      username: u.giteaUsername,
      email: u.email,
      fullName: u.fullName,
      orgName: deptInfo.giteaOrgName,
    });
    await prisma.user.update({
      where: { id: userId },
      data: {
        primaryDepartmentId: deptInfo.id,
        ...(giteaUserId ? { giteaUserId } : {}),
      },
    });
  }
  console.log('✅ Synced 6 Corporate Departments <-> 6 Gitea Orgs & provisioned Gitea users.');

  // 5. Seed Real Gitea Repositories Across All 6 Departments
  const adminId = userByEmail.get('admin@secops.local')!;
  const engLeadId = userByEmail.get('englead@secops.local')!;
  const devId = userByEmail.get('developer@secops.local')!;
  const secLeadId = userByEmail.get('seclead@secops.local')!;
  const pentesterId = userByEmail.get('pentester@secops.local')!;
  const infraLeadId = userByEmail.get('infra@secops.local')!;
  const qaLeadId = userByEmail.get('qa@secops.local')!;
  const hrId = userByEmail.get('hr@secops.local')!;

  const REPO_SPECS: Array<{
    deptCode: string;
    name: string;
    kind: GitRepoKind;
    language: string;
    createdById: string;
    description: string;
    commitMessage: string;
    files: Array<{ path: string; content: string }>;
  }> = [
    {
      deptCode: 'EXEC-GRC',
      name: 'iso27001-governance-policies',
      kind: GitRepoKind.CORP_DOCS,
      language: 'Markdown',
      createdById: adminId,
      description: 'ISO/IEC 27001:2022 & SOC2 Type II policy-as-code controls and executive charter.',
      commitMessage: 'docs(grc): baseline ISO 27001 access control & risk acceptance charter',
      files: [
        {
          path: 'README.md',
          content: '# EXEC-GRC Governance Policies\n\nPolicy-as-code baseline for ISO 27001 & SOC2 CC6/CC7 controls.\n',
        },
        {
          path: 'policies/access-control-policy.md',
          content: '# Access Control Policy (ISO 27001 A.5.15)\n\n1. Privileged roles MUST enforce RFC 6238 TOTP 2FA.\n2. Cross-department resources require explicit `ResourceAcl` grants.\n',
        },
        {
          path: 'controls/soc2-matrix.yaml',
          content: 'framework: SOC2-2026\ncontrols:\n  - id: CC6.1\n    guard: RbacPermissionGuard\n  - id: CC7.2\n    guard: AuditLogInterceptor\n',
        },
      ],
    },
    {
      deptCode: 'ENG-PROD',
      name: 'core-payment-gateway',
      kind: GitRepoKind.APPLICATION,
      language: 'TypeScript',
      createdById: engLeadId,
      description: 'High-throughput settlement & invoice microservice governed by AppSec CI gates.',
      commitMessage: 'feat(payments): initial invoice settlement API & CI pipeline config',
      files: [
        {
          path: 'README.md',
          content: '# Core Payment Gateway\n\nEnterprise settlement API (`ENG-PROD`).\n',
        },
        {
          path: 'src/invoices/invoices.controller.ts',
          content: `import { Controller, Get, Param } from '@nestjs/common';\n\n@Controller('v1/invoices')\nexport class InvoicesController {\n  @Get(':id')\n  async getInvoice(@Param('id') id: string) {\n    // TODO(VULN-2026-001): Enforce tenant ResourceAcl verification\n    return { id, amountCents: 249900, currency: 'USD', status: 'PAID' };\n  }\n}\n`,
        },
        {
          path: '.secops-ci.yml',
          content: 'stages:\n  - LINT_BUILD\n  - UNIT_TEST\n  - SECURITY_SCAN\nsecurity_gate: GATE-SEC-CRIT-01\n',
        },
      ],
    },
    {
      deptCode: 'ENG-PROD',
      name: 'portal-web-client',
      kind: GitRepoKind.APPLICATION,
      language: 'TypeScript',
      createdById: engLeadId,
      description: 'Next.js 14 App Router unified multi-workspace frontend portal.',
      commitMessage: 'feat(web): initialize workspace switcher and OpenAPI client SDK',
      files: [
        {
          path: 'README.md',
          content: '# Portal Web Client\n\nNext.js App Router frontend with 6 Corporate Department workspaces.\n',
        },
        {
          path: 'src/config/workspaces.ts',
          content: `export const WORKSPACES = ['/ws/exec', '/ws/eng', '/ws/sec', '/ws/infra', '/ws/qa', '/ws/people'] as const;\n`,
        },
      ],
    },
    {
      deptCode: 'CYBER-SEC',
      name: 'semgrep-security-rules',
      kind: GitRepoKind.SECURITY_RULES,
      language: 'YAML',
      createdById: secLeadId,
      description: 'Custom Semgrep SAST & OWASP API Top 10 rule pack enforced on Pull Requests.',
      commitMessage: 'sec(sast): add BOLA/IDOR and raw SQL injection detection rules',
      files: [
        {
          path: 'README.md',
          content: '# CYBER-SEC Semgrep SAST Rules\n\nBlocks Pull Requests introducing Critical CWE-639 / CWE-89 patterns.\n',
        },
        {
          path: 'rules/bola-missing-acl.yaml',
          content: 'rules:\n  - id: secops-nestjs-missing-resource-acl\n    severity: ERROR\n    languages: [typescript]\n    message: Controller route reads :id parameter without @CheckResourceAcl guard.\n',
        },
      ],
    },
    {
      deptCode: 'INFRA-SRE',
      name: 'k8s-gitops-manifests',
      kind: GitRepoKind.INFRA_GITOPS,
      language: 'YAML',
      createdById: infraLeadId,
      description: 'Declarative Kubernetes deployments, network policies, and Docker Compose manifests.',
      commitMessage: 'infra(k8s): baseline production manifests for payment-gateway & portal-web',
      files: [
        {
          path: 'README.md',
          content: '# INFRA-SRE GitOps Manifests\n\nDeclarative production state gated by DEPLOYMENT approval + QA Sign-off.\n',
        },
        {
          path: 'clusters/prod/payment-gateway-deployment.yaml',
          content: 'apiVersion: apps/v1\nkind: Deployment\nmetadata:\n  name: core-payment-gateway\n  namespace: prod-payments\nspec:\n  replicas: 3\n  template:\n    spec:\n      containers:\n        - name: payment-api\n          image: registry.secops.local/eng-prod/core-payment-gateway:v2.4.0\n',
        },
        {
          path: 'firewall/egress-policy.yaml',
          content: 'apiVersion: networking.k8s.io/v1\nkind: NetworkPolicy\nmetadata:\n  name: deny-unapproved-egress\nspec:\n  policyTypes: [Egress]\n',
        },
      ],
    },
    {
      deptCode: 'QA-REL',
      name: 'playwright-e2e-suite',
      kind: GitRepoKind.QA_AUTOMATION,
      language: 'TypeScript',
      createdById: qaLeadId,
      description: 'Automated cross-department Playwright E2E & IDOR security regression suite.',
      commitMessage: 'test(e2e): add checkout authorization & approval inbox regression suite',
      files: [
        {
          path: 'README.md',
          content: '# QA-REL Playwright E2E Suite\n\nMandatory regression verification before Release Train sign-off.\n',
        },
        {
          path: 'tests/payment-idor.spec.ts',
          content: `import { test, expect } from '@playwright/test';\n\ntest('cross-tenant invoice access returns 403 Forbidden', async ({ request }) => {\n  const res = await request.get('/api/v1/invoices/other-tenant-uuid');\n  expect(res.status()).toBe(403);\n});\n`,
        },
      ],
    },
    {
      deptCode: 'PEOPLE-OPS',
      name: 'employee-handbook',
      kind: GitRepoKind.CORP_DOCS,
      language: 'Markdown',
      createdById: hrId,
      description: 'Corporate Employee Handbook & Onboarding Guide synchronized directly into Corporate DMS.',
      commitMessage: 'docs(handbook): publish 2026 Corporate Employee Handbook v1.0',
      files: [
        {
          path: 'README.md',
          content: '# SEC-OPS Corporate Employee Handbook (2026)\n\nOfficial handbook synchronized with `/ws/people/dms`.\n',
        },
        {
          path: 'chapters/01-security-and-acceptable-use.md',
          content: '# Chapter 1: Security & Acceptable Use\n\nAll employees receive scoped RBAC roles, Department Gitea Org access, and hardware-backed 2FA upon atomic ATS onboarding.\n',
        },
      ],
    },
  ];

  const repoByFullName = new Map<
    string,
    { id: string; headSha: string; fullName: string; deptId: string }
  >();

  for (const spec of REPO_SPECS) {
    const dept = deptByCode.get(spec.deptCode)!;
    const liveRepo = await gitea.ensureRepoWithFiles({
      orgName: dept.giteaOrgName,
      repoName: spec.name,
      description: spec.description,
      files: spec.files,
      commitMessage: spec.commitMessage,
    });

    const fullName = `${dept.giteaOrgName}/${spec.name}`;
    const dbRepo = await prisma.gitRepository.upsert({
      where: { fullName },
      update: {
        departmentId: dept.id,
        giteaRepoId: liveRepo.id,
        orgName: dept.giteaOrgName,
        name: spec.name,
        slug: spec.name,
        description: spec.description,
        repoKind: spec.kind,
        primaryLanguage: spec.language,
        defaultBranch: 'main',
        visibility: 'public',
        cloneHttpUrl: liveRepo.cloneUrl,
        cloneSshUrl: liveRepo.sshUrl,
        webUrl: liveRepo.webUrl,
        latestCommitSha: liveRepo.headSha,
        latestCommitMsg: liveRepo.headMsg,
        latestBuildStatus: PipelineStatus.SUCCESS,
        webhookId: liveRepo.webhookId,
        deletedAt: null,
      },
      create: {
        departmentId: dept.id,
        giteaRepoId: liveRepo.id,
        orgName: dept.giteaOrgName,
        name: spec.name,
        fullName,
        slug: spec.name,
        description: spec.description,
        repoKind: spec.kind,
        primaryLanguage: spec.language,
        defaultBranch: 'main',
        visibility: 'public',
        cloneHttpUrl: liveRepo.cloneUrl,
        cloneSshUrl: liveRepo.sshUrl,
        webUrl: liveRepo.webUrl,
        latestCommitSha: liveRepo.headSha,
        latestCommitMsg: liveRepo.headMsg,
        latestBuildStatus: PipelineStatus.SUCCESS,
        webhookId: liveRepo.webhookId,
        createdById: spec.createdById,
      },
    });

    repoByFullName.set(fullName, {
      id: dbRepo.id,
      headSha: liveRepo.headSha,
      fullName,
      deptId: dept.id,
    });
  }

  // Create real feature branches & Open Pull Requests in Gitea
  const paymentRepo = repoByFullName.get('eng-prod/core-payment-gateway')!;
  await gitea.commitFiles('eng-prod', 'core-payment-gateway', {
    branch: 'main',
    newBranch: 'fix/invoice-idor-acl',
    message: 'fix(security): enforce @CheckResourceAcl on GET /v1/invoices/:id (VULN-2026-001)',
    files: [
      {
        path: 'src/invoices/invoices.controller.ts',
        content: `import { Controller, Get, Param, UseGuards } from '@nestjs/common';\nimport { CheckResourceAcl } from '../security/check-resource-acl.decorator';\n\n@Controller('v1/invoices')\nexport class InvoicesController {\n  @Get(':id')\n  @CheckResourceAcl({ resourceType: 'INVOICE', param: 'id' })\n  async getInvoice(@Param('id') id: string) {\n    return { id, amountCents: 249900, currency: 'USD', status: 'PAID', aclVerified: true };\n  }\n}\n`,
      },
    ],
  });

  const livePaymentPr = await gitea.ensurePullRequest({
    orgName: 'eng-prod',
    repoName: 'core-payment-gateway',
    head: 'fix/invoice-idor-acl',
    base: 'main',
    title: 'fix(security): remediate invoice BOLA/IDOR with @CheckResourceAcl (VULN-2026-001)',
    body: 'Adds `@CheckResourceAcl` guard enforcement to `InvoicesController.getInvoice` to close `VULN-2026-001`.',
  });

  const paymentPrRecord = await prisma.gitPullRequest.upsert({
    where: {
      repoId_giteaPrNumber: {
        repoId: paymentRepo.id,
        giteaPrNumber: livePaymentPr.number,
      },
    },
    update: {
      giteaPrId: livePaymentPr.id,
      headCommitSha: livePaymentPr.headSha,
      baseCommitSha: livePaymentPr.baseSha,
      status: PullRequestStatus.OPEN,
      securityGateStatus: GateStatus.PASSED,
      ciStatus: PipelineStatus.SUCCESS,
      deletedAt: null,
    },
    create: {
      repoId: paymentRepo.id,
      giteaPrNumber: livePaymentPr.number,
      giteaPrId: livePaymentPr.id,
      title: 'fix(security): remediate invoice BOLA/IDOR with @CheckResourceAcl (VULN-2026-001)',
      description: 'Closes VULN-2026-001 by enforcing per-tenant ResourceAcl guard checks.',
      sourceBranch: 'fix/invoice-idor-acl',
      targetBranch: 'main',
      headCommitSha: livePaymentPr.headSha,
      baseCommitSha: livePaymentPr.baseSha,
      status: PullRequestStatus.OPEN,
      securityGateStatus: GateStatus.PASSED,
      ciStatus: PipelineStatus.SUCCESS,
      approvalsCount: 1,
      authorId: devId,
    },
  });

  const gitopsRepo = repoByFullName.get('infra-sre/k8s-gitops-manifests')!;
  const gitopsBranchSha = await gitea.commitFiles('infra-sre', 'k8s-gitops-manifests', {
    branch: 'main',
    newBranch: 'release/payment-v2.4.1',
    message: 'chore(gitops): bump core-payment-gateway image to v2.4.1-secfix',
    files: [
      {
        path: 'clusters/prod/payment-gateway-deployment.yaml',
        content: 'apiVersion: apps/v1\nkind: Deployment\nmetadata:\n  name: core-payment-gateway\n  namespace: prod-payments\nspec:\n  replicas: 4\n  template:\n    spec:\n      containers:\n        - name: payment-api\n          image: registry.secops.local/eng-prod/core-payment-gateway:v2.4.1\n',
      },
    ],
  });

  const liveGitopsPr = await gitea.ensurePullRequest({
    orgName: 'infra-sre',
    repoName: 'k8s-gitops-manifests',
    head: 'release/payment-v2.4.1',
    base: 'main',
    title: 'chore(gitops): roll out core-payment-gateway v2.4.1 to prod-payments',
    body: 'Promotes patched payment gateway container `v2.4.1` pending QA Sign-off and `DEPLOYMENT` approval.',
  });

  await prisma.gitPullRequest.upsert({
    where: {
      repoId_giteaPrNumber: {
        repoId: gitopsRepo.id,
        giteaPrNumber: liveGitopsPr.number,
      },
    },
    update: {
      giteaPrId: liveGitopsPr.id,
      headCommitSha: liveGitopsPr.headSha,
      baseCommitSha: liveGitopsPr.baseSha,
      deletedAt: null,
    },
    create: {
      repoId: gitopsRepo.id,
      giteaPrNumber: liveGitopsPr.number,
      giteaPrId: liveGitopsPr.id,
      title: 'chore(gitops): roll out core-payment-gateway v2.4.1 to prod-payments',
      description: 'Production GitOps manifest promotion for Release Train REL-2026.12.',
      sourceBranch: 'release/payment-v2.4.1',
      targetBranch: 'main',
      headCommitSha: liveGitopsPr.headSha,
      baseCommitSha: liveGitopsPr.baseSha,
      status: PullRequestStatus.OPEN,
      securityGateStatus: GateStatus.PASSED,
      ciStatus: PipelineStatus.SUCCESS,
      authorId: infraLeadId,
    },
  });

  console.log(
    `✅ Provisioned ${repoByFullName.size} live Gitea repositories with real commits, branches, webhooks, and PRs.`,
  );

  // 6. Seed Polymorphic Approval Workflows (OFFER, DOCUMENT, VULN_EXCEPTION, DEPLOYMENT) + ApprovalStep rows
  const workflowDefs = [
    {
      code: 'DEFAULT_OFFER_WORKFLOW',
      name: 'Standard Candidate Offer Approval',
      entityType: ApprovalEntityType.OFFER,
      departmentId: deptByCode.get('PEOPLE-OPS')!.id,
      description: 'Two-step offer verification by HR and Executive Admin.',
      steps: [
        { step: 1, name: 'HR Compensation Review', requiredRole: 'HR' },
        { step: 2, name: 'Executive Sign-Off', requiredRole: 'ADMIN' },
      ],
    },
    {
      code: 'DEFAULT_DOCUMENT_WORKFLOW',
      name: 'Official Document Publication Workflow',
      entityType: ApprovalEntityType.DOCUMENT,
      departmentId: deptByCode.get('PEOPLE-OPS')!.id,
      description: 'Security & Compliance Lead approval before official DMS publication.',
      steps: [
        { step: 1, name: 'Security & Compliance Sign-Off', requiredRole: 'SECURITY_LEAD' },
      ],
    },
    {
      code: 'DEFAULT_VULN_EXCEPTION_WORKFLOW',
      name: 'Vulnerability Risk Acceptance Exception',
      entityType: ApprovalEntityType.VULN_EXCEPTION,
      departmentId: deptByCode.get('CYBER-SEC')!.id,
      description: 'Two-stage approval required to mark a vulnerability as RISK_ACCEPTED.',
      steps: [
        { step: 1, name: 'Security Lead Risk Triage', requiredRole: 'SECURITY_LEAD' },
        { step: 2, name: 'CISO / Admin Final Acceptance', requiredRole: 'ADMIN' },
      ],
    },
    {
      code: 'DEFAULT_DEPLOYMENT_WORKFLOW',
      name: 'Production GitOps CD Deployment Gate',
      entityType: ApprovalEntityType.DEPLOYMENT,
      departmentId: deptByCode.get('INFRA-SRE')!.id,
      description: 'Two-step production release gate requiring QA Lead verification and Infra/SRE Lead approval.',
      steps: [
        { step: 1, name: 'QA Release Verification', requiredRole: 'QA_LEAD' },
        { step: 2, name: 'SRE Production Unlock', requiredRole: 'INFRA_LEAD' },
      ],
    },
  ];

  const workflowByCode = new Map<string, string>();
  for (const wf of workflowDefs) {
    const savedWf = await prisma.approvalWorkflow.upsert({
      where: { code: wf.code },
      update: {
        name: wf.name,
        entityType: wf.entityType,
        departmentId: wf.departmentId,
        description: wf.description,
        steps: wf.steps,
        isActive: true,
        deletedAt: null,
      },
      create: {
        code: wf.code,
        name: wf.name,
        entityType: wf.entityType,
        departmentId: wf.departmentId,
        description: wf.description,
        steps: wf.steps,
        isActive: true,
      },
    });
    workflowByCode.set(wf.code, savedWf.id);

    for (const st of wf.steps) {
      await prisma.approvalStep.upsert({
        where: {
          workflowId_stepOrder: {
            workflowId: savedWf.id,
            stepOrder: st.step,
          },
        },
        update: {
          name: st.name,
          requiredRole: st.requiredRole,
          deletedAt: null,
        },
        create: {
          workflowId: savedWf.id,
          stepOrder: st.step,
          name: st.name,
          requiredRole: st.requiredRole,
        },
      });
    }
  }
  console.log(`✅ Seeded ${workflowDefs.length} Polymorphic Approval Workflows & ApprovalSteps.`);

  // 7. Seed CI/CD Pipelines & Security Gate Policy
  const rulesRepo = repoByFullName.get('cyber-sec/semgrep-security-rules')!;
  await prisma.securityGatePolicy.upsert({
    where: { code: 'GATE-SEC-CRIT-01' },
    update: { deletedAt: null },
    create: {
      code: 'GATE-SEC-CRIT-01',
      name: 'Zero-Critical PR & CD Security Gate',
      description: 'Blocks PR merges and production CD deployments when CRITICAL findings or SAST errors exist.',
      departmentId: deptByCode.get('CYBER-SEC')!.id,
      ruleRepoId: rulesRepo.id,
      maxCriticalVulns: 0,
      maxHighVulns: 2,
      blockPrMerge: true,
      blockProdDeploy: true,
      requireSastPass: true,
      isActive: true,
      createdById: secLeadId,
    },
  });

  await prisma.ciCdPipeline.upsert({
    where: { code: 'PIPE-2026-0001' },
    update: { commitSha: paymentRepo.headSha, deletedAt: null },
    create: {
      code: 'PIPE-2026-0001',
      repoId: paymentRepo.id,
      departmentId: paymentRepo.deptId,
      triggerEvent: PipelineTrigger.PUSH,
      branch: 'main',
      commitSha: paymentRepo.headSha,
      commitMessage: 'feat(payments): initial invoice settlement API & CI pipeline config',
      status: PipelineStatus.FAILED,
      securityFindingsCount: 1,
      stages: [
        { name: 'LINT_BUILD', status: 'SUCCESS', durationSeconds: 16 },
        { name: 'UNIT_TEST', status: 'SUCCESS', durationSeconds: 29 },
        { name: 'SECURITY_SCAN', status: 'FAILED', durationSeconds: 21 },
      ],
      logsText:
        '[LINT_BUILD] NestJS build succeeded\n[UNIT_TEST] 42/42 unit specs passed\n[SECURITY_SCAN] Semgrep rule secops-nestjs-missing-resource-acl flagged src/invoices/invoices.controller.ts (VULN-2026-001)',
      durationSeconds: 66,
      triggeredById: engLeadId,
      startedAt: new Date(Date.now() - 3600_000),
      finishedAt: new Date(Date.now() - 3534_000),
    },
  });

  await prisma.ciCdPipeline.upsert({
    where: { code: 'PIPE-2026-0002' },
    update: { commitSha: livePaymentPr.headSha, pullRequestId: paymentPrRecord.id, deletedAt: null },
    create: {
      code: 'PIPE-2026-0002',
      repoId: paymentRepo.id,
      pullRequestId: paymentPrRecord.id,
      departmentId: paymentRepo.deptId,
      triggerEvent: PipelineTrigger.PULL_REQUEST,
      branch: 'fix/invoice-idor-acl',
      commitSha: livePaymentPr.headSha,
      commitMessage: 'fix(security): enforce @CheckResourceAcl on GET /v1/invoices/:id (VULN-2026-001)',
      status: PipelineStatus.SUCCESS,
      securityFindingsCount: 0,
      stages: [
        { name: 'LINT_BUILD', status: 'SUCCESS', durationSeconds: 15 },
        { name: 'UNIT_TEST', status: 'SUCCESS', durationSeconds: 31 },
        { name: 'SECURITY_SCAN', status: 'SUCCESS', durationSeconds: 19 },
      ],
      logsText:
        '[LINT_BUILD] NestJS build clean\n[UNIT_TEST] 44/44 unit specs passed\n[SECURITY_SCAN] 0 blocking findings (GATE-SEC-CRIT-01 PASSED)',
      durationSeconds: 65,
      triggeredById: devId,
      startedAt: new Date(Date.now() - 1800_000),
      finishedAt: new Date(Date.now() - 1735_000),
    },
  });

  // 8. Seed INFRA-SRE Managed Systems, QA-REL Release Train, Test Suite Run, Defect, QA Sign-off & Pending DEPLOYMENT Approval
  const portalRepo = repoByFullName.get('eng-prod/portal-web-client')!;
  const qaRepo = repoByFullName.get('qa-rel/playwright-e2e-suite')!;

  const paymentSystem = await prisma.managedSystem.upsert({
    where: { code: 'SYS-PAY-PROD' },
    update: {
      liveCommitSha: paymentRepo.headSha,
      desiredCommitSha: gitopsBranchSha || livePaymentPr.headSha,
      syncStatus: SystemSyncStatus.OUT_OF_SYNC,
      deletedAt: null,
    },
    create: {
      code: 'SYS-PAY-PROD',
      name: 'Core Payment Gateway Cluster',
      description: 'Tier-1 PCI-DSS settlement cluster governed by GitOps & QA Release Sign-off.',
      departmentId: deptByCode.get('INFRA-SRE')!.id,
      governingRepoId: paymentRepo.id,
      gitopsRepoId: gitopsRepo.id,
      environment: DeployEnvironment.PRODUCTION,
      targetBranch: 'main',
      liveCommitSha: paymentRepo.headSha,
      desiredCommitSha: gitopsBranchSha || livePaymentPr.headSha,
      syncStatus: SystemSyncStatus.OUT_OF_SYNC,
      healthStatus: SystemHealthStatus.HEALTHY,
      resourceMetrics: { cpuPercent: 28.4, memoryPercent: 52.1, replicasReady: '3/3' },
      endpointUrl: 'https://pay.secops.local',
      ownerId: infraLeadId,
      lastSyncedAt: new Date(Date.now() - 86400_000),
    },
  });

  await prisma.managedSystem.upsert({
    where: { code: 'SYS-PORTAL-PROD' },
    update: {
      liveCommitSha: portalRepo.headSha,
      desiredCommitSha: portalRepo.headSha,
      syncStatus: SystemSyncStatus.SYNCED,
      deletedAt: null,
    },
    create: {
      code: 'SYS-PORTAL-PROD',
      name: 'Enterprise SEC-OPS Web Portal',
      description: 'Unified 6-Department Next.js App Router control plane.',
      departmentId: deptByCode.get('INFRA-SRE')!.id,
      governingRepoId: portalRepo.id,
      gitopsRepoId: gitopsRepo.id,
      environment: DeployEnvironment.PRODUCTION,
      targetBranch: 'main',
      liveCommitSha: portalRepo.headSha,
      desiredCommitSha: portalRepo.headSha,
      syncStatus: SystemSyncStatus.SYNCED,
      healthStatus: SystemHealthStatus.HEALTHY,
      resourceMetrics: { cpuPercent: 14.2, memoryPercent: 39.8, replicasReady: '2/2' },
      endpointUrl: 'http://localhost:3000',
      ownerId: infraLeadId,
      lastSyncedAt: new Date(),
    },
  });

  const releaseTrain = await prisma.releaseTrain.upsert({
    where: { code: 'REL-2026.12' },
    update: {
      candidateCommitSha: livePaymentPr.headSha,
      deletedAt: null,
    },
    create: {
      code: 'REL-2026.12',
      name: 'December 2026 Payment Security & GitOps Release Train',
      versionTag: 'v2.4.1',
      notes: 'Ships invoice BOLA remediation (VULN-2026-001) and updated egress policies.',
      departmentId: deptByCode.get('QA-REL')!.id,
      targetSystemId: paymentSystem.id,
      repoId: paymentRepo.id,
      releaseBranch: 'release/payment-v2.4.1',
      candidateCommitSha: livePaymentPr.headSha,
      status: ReleaseTrainStatus.READY_FOR_DEPLOY,
      freezeAt: new Date(Date.now() - 12 * 3600_000),
      plannedReleaseAt: new Date(Date.now() + 24 * 3600_000),
      managerId: qaLeadId,
    },
  });

  const testRun = await prisma.testSuiteRun.upsert({
    where: { code: 'TRUN-2026-001' },
    update: { commitSha: livePaymentPr.headSha, deletedAt: null },
    create: {
      code: 'TRUN-2026-001',
      suiteName: 'Playwright Full Regression & Cross-Dept IDOR Suite',
      suiteType: TestSuiteType.E2E_PLAYWRIGHT,
      releaseTrainId: releaseTrain.id,
      repoId: qaRepo.id,
      commitSha: livePaymentPr.headSha,
      environment: DeployEnvironment.STAGING,
      status: TestRunStatus.PASSED,
      totalTests: 48,
      passedTests: 48,
      failedTests: 0,
      skippedTests: 0,
      coveragePercent: 91.4,
      durationMs: 84000,
      triggeredById: qaLeadId,
      executedAt: new Date(),
    },
  });

  await prisma.qaDefect.upsert({
    where: { code: 'DEF-2026-001' },
    update: { deletedAt: null },
    create: {
      code: 'DEF-2026-001',
      title: 'Invoice PDF export returned 500 when currency symbol missing',
      description: 'Caught during exploratory QA on release branch; fixed in PR #1.',
      severity: VulnSeverity.MEDIUM,
      status: QaDefectStatus.VERIFIED,
      releaseTrainId: releaseTrain.id,
      testSuiteRunId: testRun.id,
      repoId: paymentRepo.id,
      pullRequestId: paymentPrRecord.id,
      commitSha: livePaymentPr.headSha,
      reporterId: qaLeadId,
      assigneeId: devId,
      resolvedAt: new Date(),
    },
  });

  const qaSignOff = await prisma.qaSignOff.upsert({
    where: { code: 'QASO-2026-001' },
    update: { commitSha: livePaymentPr.headSha, deletedAt: null },
    create: {
      code: 'QASO-2026-001',
      releaseTrainId: releaseTrain.id,
      targetSystemId: paymentSystem.id,
      commitSha: livePaymentPr.headSha,
      status: QaSignOffStatus.APPROVED,
      allChecksPassed: true,
      checklistItems: [
        { key: 'e2e_green', label: '100% Playwright E2E regression suite passing', checked: true },
        { key: 'zero_crit_vulns', label: 'Zero open CRITICAL vulnerabilities on target SHA', checked: true },
        { key: 'rollback_verified', label: 'Previous liveCommitSha verified for 1-click rollback', checked: true },
      ],
      decisionNotes: 'QA verified PR #1 IDOR fix and full 48-spec Playwright suite.',
      signedOffById: qaLeadId,
      signedOffAt: new Date(),
    },
  });

  // Create a pending SystemDeployment + polymorphic DEPLOYMENT ApprovalRequest
  const existingDeploy = await prisma.systemDeployment.findUnique({
    where: { code: 'DEPLOY-2026-001' },
  });
  if (!existingDeploy) {
    const deployWfId = workflowByCode.get('DEFAULT_DEPLOYMENT_WORKFLOW')!;
    const targetDeploySha = gitopsBranchSha || livePaymentPr.headSha;
    const pendingDeploy = await prisma.systemDeployment.create({
      data: {
        code: 'DEPLOY-2026-001',
        systemId: paymentSystem.id,
        releaseTrainId: releaseTrain.id,
        qaSignOffId: qaSignOff.id,
        environment: DeployEnvironment.PRODUCTION,
        versionTag: 'v2.4.1',
        commitSha: targetDeploySha,
        previousCommitSha: paymentRepo.headSha,
        status: DeploymentStatus.PENDING_APPROVAL,
        deployedById: infraLeadId,
        notes: 'Awaiting polymorphic DEPLOYMENT approval before syncing prod-payments cluster.',
      },
    });

    const deployApproval = await prisma.approvalRequest.create({
      data: {
        workflowId: deployWfId,
        entityType: ApprovalEntityType.DEPLOYMENT,
        entityId: pendingDeploy.id,
        departmentId: deptByCode.get('INFRA-SRE')!.id,
        title: 'Production CD Sync: Core Payment Gateway v2.4.1 (SYS-PAY-PROD)',
        summary: 'Sync k8s-gitops-manifests release/payment-v2.4.1 to production cluster.',
        currentStep: 1,
        totalSteps: 2,
        status: ApprovalStatus.PENDING,
        requesterId: infraLeadId,
        context: {
          systemCode: 'SYS-PAY-PROD',
          releaseTrain: 'REL-2026.12',
          targetCommitSha: pendingDeploy.commitSha,
          qaSignOffStatus: 'APPROVED',
        },
        logs: {
          create: {
            step: 0,
            actorId: infraLeadId,
            action: ApprovalAction.SUBMIT,
            comment: 'QA Sign-off completed; requesting production deployment unlock.',
          },
        },
      },
    });

    await prisma.systemDeployment.update({
      where: { id: pendingDeploy.id },
      data: { approvalRequestId: deployApproval.id },
    });
  }

  // 9. Seed DMS Folders, Employee Handbook Synced Document, Vuln Project + ACLs, and People Ops Requisitions/ATS
  const existingSecFolder = await prisma.dmsFolder.findFirst({
    where: { slug: 'security-assessments', parentId: null },
  });
  const secFolder =
    existingSecFolder ??
    (await prisma.dmsFolder.create({
      data: {
        name: 'Security Assessments',
        slug: 'security-assessments',
        path: '/security-assessments',
        department: 'Application Security',
        departmentId: deptByCode.get('CYBER-SEC')!.id,
        isSystem: true,
        createdById: secLeadId,
      },
    }));

  const existingHrFolder = await prisma.dmsFolder.findFirst({
    where: { slug: 'hr-onboarding', parentId: null },
  });
  const hrFolder =
    existingHrFolder ??
    (await prisma.dmsFolder.create({
      data: {
        name: 'HR & Onboarding',
        slug: 'hr-onboarding',
        path: '/hr-onboarding',
        department: 'People & Talent',
        departmentId: deptByCode.get('PEOPLE-OPS')!.id,
        isSystem: true,
        createdById: hrId,
      },
    }));

  const existingPolicyFolder = await prisma.dmsFolder.findFirst({
    where: { slug: 'corporate-policies', parentId: null },
  });
  const policyFolder =
    existingPolicyFolder ??
    (await prisma.dmsFolder.create({
      data: {
        name: 'Corporate Policies & Handbook',
        slug: 'corporate-policies',
        path: '/corporate-policies',
        department: 'People & Talent',
        departmentId: deptByCode.get('PEOPLE-OPS')!.id,
        isSystem: true,
        createdById: hrId,
      },
    }));

  // Seed Employee Handbook DMS Document linked to people-ops/employee-handbook Gitea repo
  const handbookRepo = repoByFullName.get('people-ops/employee-handbook')!;
  const existingHandbookDoc = await prisma.dmsDocument.findUnique({
    where: { code: 'DOC-POL-2026-001' },
  });
  if (!existingHandbookDoc) {
    const handbookMd =
      '# SEC-OPS Corporate Employee Handbook (v1.0)\n\nSynchronized from Gitea repository `people-ops/employee-handbook`.\n\n## Mandatory Controls\n- Zero-Trust RBAC + Department Scope + Resource ACL.\n- Atomic onboarding grants scoped Gitea Organization access.\n';
    const storedHandbook = await uploadSeedBufferToMinio({
      fileName: 'Corporate_Employee_Handbook_v1.0.md',
      mimeType: 'text/markdown',
      content: handbookMd,
      module: 'DMS',
      uploadedById: hrId,
    });

    const doc = await prisma.dmsDocument.create({
      data: {
        folderId: policyFolder.id,
        departmentId: deptByCode.get('PEOPLE-OPS')!.id,
        code: 'DOC-POL-2026-001',
        title: 'Corporate Employee Handbook 2026',
        description: 'Official Employee Handbook synchronized with people-ops/employee-handbook repository.',
        category: DocumentCategory.HANDBOOK,
        mimeType: 'text/markdown',
        status: DocumentStatus.PUBLISHED,
        currentVersionLabel: 'v1.0',
        currentFileId: storedHandbook.id,
        syncedRepoId: handbookRepo.id,
        syncedFilePath: 'chapters/01-security-and-acceptable-use.md',
        syncedCommitSha: handbookRepo.headSha,
        tags: ['handbook', 'policy', 'people-ops', 'git-synced'],
        ownerId: hrId,
        publishedAt: new Date(),
        versions: {
          create: {
            fileId: storedHandbook.id,
            fileVersionId: storedHandbook.versions[0]?.id ?? null,
            versionNumber: 1,
            versionLabel: 'v1.0',
            changeLog: `Synced from people-ops/employee-handbook @ ${handbookRepo.headSha.slice(0, 8)}`,
            contentMarkdown: handbookMd,
            status: DocumentStatus.PUBLISHED,
            isOfficial: true,
            uploadedById: hrId,
            publishedAt: new Date(),
          },
        },
      },
    });

    for (const uid of [adminId, hrId, secLeadId, devId, pentesterId, infraLeadId, qaLeadId]) {
      await prisma.resourceAcl.upsert({
        where: {
          resourceType_resourceId_userId: {
            resourceType: 'DOCUMENT',
            resourceId: doc.id,
            userId: uid,
          },
        },
        update: { accessLevel: uid === hrId ? AccessLevel.ADMIN : AccessLevel.READ, deletedAt: null },
        create: {
          resourceType: 'DOCUMENT',
          resourceId: doc.id,
          userId: uid,
          accessLevel: uid === hrId ? AccessLevel.ADMIN : AccessLevel.READ,
          grantedById: hrId,
        },
      });
    }
  }

  // VulnProject + Project Members + ResourceAcl (preserving exact E2E IDOR test expectations)
  const vulnProject = await prisma.vulnProject.upsert({
    where: { code: 'PRJ-2026-CORE' },
    update: {
      name: 'Core Payment Gateway Q4 Pentest',
      departmentId: deptByCode.get('CYBER-SEC')!.id,
      repoId: paymentRepo.id,
      status: VulnProjectStatus.ACTIVE,
      leadId: secLeadId,
      dmsFolderId: secFolder.id,
      deletedAt: null,
    },
    create: {
      code: 'PRJ-2026-CORE',
      name: 'Core Payment Gateway Q4 Pentest',
      departmentId: deptByCode.get('CYBER-SEC')!.id,
      repoId: paymentRepo.id,
      clientName: 'ENG-PROD / Internal Platform',
      description: 'Grey-box web, API, and Git commit review of core-payment-gateway.',
      scopeAssets: ['https://pay-staging.secops.local', 'eng-prod/core-payment-gateway'],
      status: VulnProjectStatus.ACTIVE,
      leadId: secLeadId,
      dmsFolderId: secFolder.id,
      createdById: secLeadId,
    },
  });

  const projectMembers: Array<{
    userId: string;
    role: VulnProjectRole;
    acl: AccessLevel;
  }> = [
    { userId: secLeadId, role: VulnProjectRole.LEAD, acl: AccessLevel.ADMIN },
    { userId: pentesterId, role: VulnProjectRole.PENTESTER, acl: AccessLevel.WRITE },
    { userId: devId, role: VulnProjectRole.DEVELOPER, acl: AccessLevel.READ },
  ];

  for (const pm of projectMembers) {
    await prisma.vulnProjectMember.upsert({
      where: {
        projectId_userId: {
          projectId: vulnProject.id,
          userId: pm.userId,
        },
      },
      update: { projectRole: pm.role, deletedAt: null },
      create: {
        projectId: vulnProject.id,
        userId: pm.userId,
        projectRole: pm.role,
        addedById: secLeadId,
      },
    });

    await prisma.resourceAcl.upsert({
      where: {
        resourceType_resourceId_userId: {
          resourceType: 'PROJECT',
          resourceId: vulnProject.id,
          userId: pm.userId,
        },
      },
      update: { accessLevel: pm.acl, deletedAt: null },
      create: {
        resourceType: 'PROJECT',
        resourceId: vulnProject.id,
        userId: pm.userId,
        accessLevel: pm.acl,
        grantedById: secLeadId,
      },
    });
  }

  await prisma.vulnerability.upsert({
    where: { code: 'VULN-2026-001' },
    update: {
      repoId: paymentRepo.id,
      commitSha: paymentRepo.headSha,
      filePath: 'src/invoices/invoices.controller.ts',
      deletedAt: null,
    },
    create: {
      projectId: vulnProject.id,
      repoId: paymentRepo.id,
      commitSha: paymentRepo.headSha,
      filePath: 'src/invoices/invoices.controller.ts',
      code: 'VULN-2026-001',
      title: 'Broken Object Level Authorization (IDOR) in Invoice Endpoint',
      description:
        'Authenticated users can enumerate invoice records belonging to other tenants via GET /v1/invoices/:id without @CheckResourceAcl.',
      impact: 'Unauthorized disclosure of sensitive billing records across tenant boundaries.',
      remediation: 'Enforce @CheckResourceAcl guard ownership verification prior to returning invoice payloads.',
      affectedAsset: 'GET /v1/invoices/:id',
      cweId: 'CWE-639',
      owaspCategory: 'API1:2023 - Broken Object Level Authorization',
      cvssVector: 'CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:U/C:H/I:L/A:N',
      cvssScore: 7.1,
      severity: VulnSeverity.HIGH,
      status: VulnStatus.OPEN,
      slaDeadline: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
      reportedById: pentesterId,
      assignedToId: devId,
    },
  });

  await prisma.vulnerability.upsert({
    where: { code: 'VULN-2026-002' },
    update: {
      repoId: paymentRepo.id,
      commitSha: paymentRepo.headSha,
      deletedAt: null,
    },
    create: {
      projectId: vulnProject.id,
      repoId: paymentRepo.id,
      commitSha: paymentRepo.headSha,
      filePath: 'src/webhooks/signature.util.ts',
      code: 'VULN-2026-002',
      title: 'Missing Replay Timestamp Window on Settlement Webhook',
      description: 'Signed settlement callbacks omit timestamp freshness validation, allowing replay within key lifetime.',
      impact: 'Potential duplicate ledger credit processing under network capture conditions.',
      remediation: 'Validate X-Timestamp header within a 300-second window and cache webhook nonces in Redis.',
      affectedAsset: 'POST /v1/webhooks/settlement',
      cweId: 'CWE-294',
      owaspCategory: 'API8:2023 - Security Misconfiguration',
      cvssVector: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:L/I:H/A:N',
      cvssScore: 8.2,
      severity: VulnSeverity.HIGH,
      status: VulnStatus.IN_PROGRESS,
      slaDeadline: new Date(Date.now() - 6 * 3600_000), // Overdue SLA sample for Executive Cockpit
      reportedById: pentesterId,
      assignedToId: engLeadId,
    },
  });

  // Headcount Requisitions, ATS Job & Candidates
  const secReq = await prisma.jobRequisition.upsert({
    where: { code: 'REQ-2026-SEC-01' },
    update: { deletedAt: null },
    create: {
      code: 'REQ-2026-SEC-01',
      title: 'Q4 AppSec Headcount Expansion (CYBER-SEC)',
      departmentId: deptByCode.get('CYBER-SEC')!.id,
      targetRoleId: roleMap.get('PENTESTER')!,
      requestedById: secLeadId,
      headcount: 2,
      employmentType: EmploymentType.FULL_TIME,
      budgetMin: 145000,
      budgetMax: 185000,
      currency: 'USD',
      justification: 'Scale internal DevSecOps SAST rule authoring and continuous pentesting.',
      status: RequisitionStatus.APPROVED,
    },
  });

  await prisma.jobRequisition.upsert({
    where: { code: 'REQ-2026-ENG-02' },
    update: { deletedAt: null },
    create: {
      code: 'REQ-2026-ENG-02',
      title: 'Senior Distributed Systems Engineer (ENG-PROD)',
      departmentId: deptByCode.get('ENG-PROD')!.id,
      targetRoleId: roleMap.get('DEVELOPER')!,
      requestedById: engLeadId,
      headcount: 1,
      employmentType: EmploymentType.FULL_TIME,
      budgetMin: 155000,
      budgetMax: 195000,
      currency: 'USD',
      justification: 'Expand payment settlement throughput and multi-region failover.',
      status: RequisitionStatus.OPEN,
    },
  });

  const job = await prisma.atsJob.upsert({
    where: { code: 'JOB-2026-APPSEC-01' },
    update: {
      requisitionId: secReq.id,
      departmentId: deptByCode.get('CYBER-SEC')!.id,
      deletedAt: null,
    },
    create: {
      code: 'JOB-2026-APPSEC-01',
      requisitionId: secReq.id,
      departmentId: deptByCode.get('CYBER-SEC')!.id,
      title: 'Senior Application Security Engineer',
      department: 'Application Security',
      location: 'Hybrid / Remote',
      employmentType: EmploymentType.FULL_TIME,
      status: JobStatus.OPEN,
      description: 'Lead threat modeling, secure code reviews, and internal offensive security engagements.',
      requirements: '5+ years in AppSec/Pentesting, TypeScript/Go, Cloud Security, OWASP ASVS.',
      salaryMin: 145000,
      salaryMax: 185000,
      currency: 'USD',
      headcount: 2,
      hiringManagerId: secLeadId,
      createdById: hrId,
      publishedAt: new Date(),
    },
  });

  const existingJordan = await prisma.atsCandidate.findFirst({
    where: { email: 'jordan.taylor@example.com', jobId: job.id },
  });
  if (!existingJordan) {
    await prisma.atsCandidate.create({
      data: {
        jobId: job.id,
        targetDepartmentId: deptByCode.get('CYBER-SEC')!.id,
        firstName: 'Jordan',
        lastName: 'Taylor',
        fullName: 'Jordan Taylor',
        email: 'jordan.taylor@example.com',
        phone: '+1-555-0194',
        stage: CandidateStage.INTERVIEW,
        stageOrder: 1,
        source: 'LinkedIn',
        assignedRecruiterId: hrId,
        notes: 'Strong background in cloud security, Semgrep SAST, and red-team automation.',
      },
    });
  }

  const existingElena = await prisma.atsCandidate.findFirst({
    where: { email: 'elena.rostova@example.com', jobId: job.id },
  });
  if (!existingElena) {
    await prisma.atsCandidate.create({
      data: {
        jobId: job.id,
        targetDepartmentId: deptByCode.get('CYBER-SEC')!.id,
        firstName: 'Elena',
        lastName: 'Rostova',
        fullName: 'Elena Rostova',
        email: 'elena.rostova@example.com',
        phone: '+1-555-0248',
        stage: CandidateStage.SCREENING,
        stageOrder: 2,
        source: 'Referral',
        assignedRecruiterId: hrId,
        notes: 'Former fintech security engineer; strong Kubernetes & OAuth2 threat modeling.',
      },
    });
  }

  // Baseline Folder ACLs
  for (const folder of [secFolder, hrFolder, policyFolder]) {
    await prisma.resourceAcl.upsert({
      where: {
        resourceType_resourceId_userId: {
          resourceType: 'FOLDER',
          resourceId: folder.id,
          userId: adminId,
        },
      },
      update: { accessLevel: AccessLevel.ADMIN, deletedAt: null },
      create: {
        resourceType: 'FOLDER',
        resourceId: folder.id,
        userId: adminId,
        accessLevel: AccessLevel.ADMIN,
        grantedById: adminId,
      },
    });
  }

  // Seed Notifications for Executive/Infra/Sec Leads
  const notifCount = await prisma.notification.count();
  if (notifCount === 0) {
    await prisma.notification.createMany({
      data: [
        {
          userId: secLeadId,
          type: NotificationType.SLA_BREACH,
          title: 'SLA Breach Alert: VULN-2026-002 (6h overdue)',
          message: 'Missing Replay Timestamp Window on Settlement Webhook has exceeded its remediation SLA.',
          linkUrl: '/vulns',
        },
        {
          userId: infraLeadId,
          type: NotificationType.APPROVAL_PENDING,
          title: 'Pending DEPLOYMENT Approval: SYS-PAY-PROD v2.4.1',
          message: 'Release Train REL-2026.12 has QA Sign-off and awaits multi-step deployment approval.',
          linkUrl: '/approvals',
        },
      ],
    });
  }

  console.log('✅ Seeded CI/CD, Security Gates, Managed Systems, QA Release Train, Vulns, ATS & DMS!');
  console.log('🎉 Enterprise 6-Department + Live Gitea Seed Completed 100%!');
}

main()
  .catch((err) => {
    console.error('❌ Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
