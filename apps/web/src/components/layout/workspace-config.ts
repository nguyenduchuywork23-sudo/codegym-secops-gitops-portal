import {
  Activity,
  Bell,
  Boxes,
  Bug,
  Building2,
  CheckCircle2,
  CheckSquare,
  ClipboardCheck,
  Code2,
  Cpu,
  FileCheck2,
  FileSpreadsheet,
  FolderGit2,
  FolderTree,
  Gauge,
  GitBranch,
  GitPullRequest,
  KeyRound,
  PlayCircle,
  Rocket,
  ScrollText,
  Server,
  Shield,
  ShieldAlert,
  ShieldCheck,
  UserPlus,
  Users,
  Workflow,
  type LucideIcon,
} from 'lucide-react';
import { UserProfile } from '@/lib/api-client';

export type CorporateDepartmentCode =
  | 'EXEC-GRC'
  | 'ENG-PROD'
  | 'CYBER-SEC'
  | 'INFRA-SRE'
  | 'QA-REL'
  | 'PEOPLE-OPS';

export type ExtendedUserProfile = UserProfile & {
  departmentCodes?: string[];
  primaryDepartmentCode?: string | null;
  giteaUsername?: string | null;
};

export interface WorkspaceScreenItem {
  title: string;
  href: string;
  icon: LucideIcon;
  matchMode?: 'exact' | 'prefix' | 'eng-code' | 'eng-pulls';
}

export interface CorporateWorkspaceDefinition {
  code: CorporateDepartmentCode;
  slug: 'exec' | 'eng' | 'sec' | 'infra' | 'qa' | 'people';
  shortName: string;
  name: string;
  giteaOrg: string;
  defaultHref: string;
  accentBg: string;
  accentText: string;
  icon: LucideIcon;
  screens: WorkspaceScreenItem[];
}

export const CORPORATE_WORKSPACES: CorporateWorkspaceDefinition[] = [
  {
    code: 'EXEC-GRC',
    slug: 'exec',
    shortName: 'Executive & GRC',
    name: 'Executive & Governance / Compliance',
    giteaOrg: 'exec-grc',
    defaultHref: '/ws/exec/cockpit',
    accentBg: 'bg-blue-600',
    accentText: 'text-blue-400',
    icon: Gauge,
    screens: [
      { title: 'Executive Cockpit', href: '/ws/exec/cockpit', icon: Gauge },
      { title: 'Polymorphic Approvals', href: '/ws/exec/approvals', icon: CheckSquare },
      { title: 'IAM & ACL Matrix', href: '/ws/exec/iam-matrix', icon: Shield },
      { title: 'Immutable Audit Logs', href: '/ws/exec/audit-logs', icon: ScrollText },
    ],
  },
  {
    code: 'ENG-PROD',
    slug: 'eng',
    shortName: 'Product Engineering',
    name: 'Product Engineering & CI',
    giteaOrg: 'eng-prod',
    defaultHref: '/ws/eng/repos',
    accentBg: 'bg-indigo-600',
    accentText: 'text-indigo-400',
    icon: Code2,
    screens: [
      { title: 'Git Repositories', href: '/ws/eng/repos', icon: FolderGit2, matchMode: 'exact' },
      {
        title: 'Source Code Browser',
        href: '/ws/eng/repos/core-payment-gateway/code',
        icon: Code2,
        matchMode: 'eng-code',
      },
      {
        title: 'Pull Requests',
        href: '/ws/eng/repos/core-payment-gateway/pulls',
        icon: GitPullRequest,
        matchMode: 'eng-pulls',
      },
      { title: 'CI/CD Pipelines', href: '/ws/eng/pipelines', icon: Workflow },
    ],
  },
  {
    code: 'CYBER-SEC',
    slug: 'sec',
    shortName: 'Cybersecurity & AppSec',
    name: 'Cybersecurity & AppSec',
    giteaOrg: 'cyber-sec',
    defaultHref: '/ws/sec/overview',
    accentBg: 'bg-rose-600',
    accentText: 'text-rose-400',
    icon: ShieldAlert,
    screens: [
      { title: 'Risk & SLA Overview', href: '/ws/sec/overview', icon: Activity },
      { title: 'Vulnerabilities', href: '/ws/sec/vulnerabilities', icon: ShieldAlert },
      { title: 'CI Security Gates', href: '/ws/sec/security-gates', icon: ShieldCheck },
      { title: 'Assessment Reports', href: '/ws/sec/reports', icon: FileSpreadsheet },
    ],
  },
  {
    code: 'INFRA-SRE',
    slug: 'infra',
    shortName: 'Infra, Cloud & GitOps',
    name: 'Infrastructure, Cloud & GitOps',
    giteaOrg: 'infra-sre',
    defaultHref: '/ws/infra/systems',
    accentBg: 'bg-emerald-600',
    accentText: 'text-emerald-400',
    icon: Server,
    screens: [
      { title: 'Managed Systems', href: '/ws/infra/systems', icon: Server },
      { title: 'GitOps Repositories', href: '/ws/infra/gitops-repos', icon: GitBranch },
      { title: 'CD Deployments', href: '/ws/infra/deployments', icon: Rocket },
      { title: 'Infra & Quota Monitor', href: '/ws/infra/resources', icon: Cpu },
    ],
  },
  {
    code: 'QA-REL',
    slug: 'qa',
    shortName: 'QA & Release Train',
    name: 'Quality Assurance & Release Mgmt',
    giteaOrg: 'qa-rel',
    defaultHref: '/ws/qa/releases',
    accentBg: 'bg-amber-600',
    accentText: 'text-amber-400',
    icon: ClipboardCheck,
    screens: [
      { title: 'Release Trains', href: '/ws/qa/releases', icon: Boxes },
      { title: 'E2E Test Runs', href: '/ws/qa/test-runs', icon: PlayCircle },
      { title: 'Regression Defects', href: '/ws/qa/defects', icon: Bug },
      { title: 'QA Release Sign-Off', href: '/ws/qa/sign-off', icon: CheckCircle2 },
    ],
  },
  {
    code: 'PEOPLE-OPS',
    slug: 'people',
    shortName: 'People Ops & DMS',
    name: 'People Ops, Talent & Corporate DMS',
    giteaOrg: 'people-ops',
    defaultHref: '/ws/people/requisitions',
    accentBg: 'bg-purple-600',
    accentText: 'text-purple-400',
    icon: Users,
    screens: [
      { title: 'Headcount Requisitions', href: '/ws/people/requisitions', icon: FileCheck2 },
      { title: 'Candidate ATS Kanban', href: '/ws/people/ats', icon: Users },
      { title: 'Atomic Onboarding', href: '/ws/people/onboarding', icon: UserPlus },
      { title: 'Corporate DMS', href: '/ws/people/dms', icon: FolderTree },
    ],
  },
];

export const GLOBAL_SHARED_NAV: Array<{
  title: string;
  href: string;
  icon: LucideIcon;
}> = [
  { title: 'Corporate Directory', href: '/directory', icon: Building2 },
  { title: 'Alerts & Notifications', href: '/notifications', icon: Bell },
  { title: 'Security, 2FA & PATs', href: '/settings/security', icon: KeyRound },
];

export function isEnterpriseRoute(pathname: string | null): boolean {
  if (!pathname) return false;
  return (
    pathname.startsWith('/ws/') ||
    pathname === '/directory' ||
    pathname.startsWith('/directory/') ||
    pathname === '/notifications' ||
    pathname.startsWith('/notifications/') ||
    pathname === '/settings/security' ||
    pathname.startsWith('/settings/security/') ||
    pathname.startsWith('/auth/')
  );
}

export function inferUserDepartmentCodes(user: ExtendedUserProfile | null): Set<string> {
  const set = new Set<string>();
  if (!user) return set;

  for (const code of user.departmentCodes ?? []) {
    set.add(code.toUpperCase());
  }
  if (user.primaryDepartmentCode) {
    set.add(user.primaryDepartmentCode.toUpperCase());
  }

  // Deterministic role fallback when departmentCodes is empty
  const roles = new Set((user.roles ?? []).map((r) => r.toUpperCase()));
  if (roles.has('EXEC_AUDITOR')) set.add('EXEC-GRC');
  if (roles.has('ENG_LEAD') || roles.has('DEVELOPER')) set.add('ENG-PROD');
  if (roles.has('SECURITY_LEAD') || roles.has('PENTESTER')) set.add('CYBER-SEC');
  if (roles.has('INFRA_LEAD')) set.add('INFRA-SRE');
  if (roles.has('QA_LEAD')) set.add('QA-REL');
  if (roles.has('HR')) set.add('PEOPLE-OPS');

  return set;
}

export function getUserWorkspaceAccess(
  user: ExtendedUserProfile | null,
  deptCode: CorporateDepartmentCode,
): {
  allowed: boolean;
  badgeLabel: 'Admin' | 'Auditor' | 'Member' | 'Restricted';
} {
  if (!user) {
    return { allowed: false, badgeLabel: 'Restricted' };
  }
  const roles = new Set((user.roles ?? []).map((r) => r.toUpperCase()));
  if (roles.has('ADMIN') || roles.has('SUPER_ADMIN')) {
    return { allowed: true, badgeLabel: 'Admin' };
  }
  if (roles.has('EXEC_AUDITOR')) {
    return { allowed: true, badgeLabel: 'Auditor' };
  }
  const memberCodes = inferUserDepartmentCodes(user);
  if (memberCodes.has(deptCode)) {
    return { allowed: true, badgeLabel: 'Member' };
  }
  return { allowed: false, badgeLabel: 'Restricted' };
}

export function resolveDefaultWorkspace(
  user: ExtendedUserProfile | null,
): CorporateWorkspaceDefinition {
  if (!user) return CORPORATE_WORKSPACES[0];
  const roles = new Set((user.roles ?? []).map((r) => r.toUpperCase()));
  if (roles.has('ADMIN') || roles.has('SUPER_ADMIN') || roles.has('EXEC_AUDITOR')) {
    return CORPORATE_WORKSPACES[0];
  }
  if (user.primaryDepartmentCode) {
    const match = CORPORATE_WORKSPACES.find(
      (w) => w.code === user.primaryDepartmentCode?.toUpperCase(),
    );
    if (match) return match;
  }
  const inferred = inferUserDepartmentCodes(user);
  for (const ws of CORPORATE_WORKSPACES) {
    if (inferred.has(ws.code)) return ws;
  }
  return CORPORATE_WORKSPACES[0];
}

export function resolveActiveWorkspace(
  pathname: string | null,
  user: ExtendedUserProfile | null,
): CorporateWorkspaceDefinition {
  if (pathname?.startsWith('/ws/')) {
    const seg = pathname.split('/')[2];
    const match = CORPORATE_WORKSPACES.find((w) => w.slug === seg);
    if (match) return match;
  }
  return resolveDefaultWorkspace(user);
}

export function isWorkspaceScreenActive(
  pathname: string | null,
  item: WorkspaceScreenItem,
): boolean {
  if (!pathname) return false;
  if (item.matchMode === 'exact') {
    return pathname === item.href;
  }
  if (item.matchMode === 'eng-code') {
    return /^\/ws\/eng\/repos\/[^/]+\/code(\/|$)/.test(pathname);
  }
  if (item.matchMode === 'eng-pulls') {
    return /^\/ws\/eng\/repos\/[^/]+\/pulls(\/|$)/.test(pathname);
  }
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}
