export interface CorporateDepartmentSeedDef {
  code: 'EXEC-GRC' | 'ENG-PROD' | 'CYBER-SEC' | 'INFRA-SRE' | 'QA-REL' | 'PEOPLE-OPS';
  name: string;
  slug: 'exec' | 'eng' | 'sec' | 'infra' | 'qa' | 'people';
  workspacePath: string;
  giteaOrgName: string;
  description: string;
}

export const CORPORATE_DEPARTMENTS: readonly CorporateDepartmentSeedDef[] = [
  {
    code: 'EXEC-GRC',
    name: 'Executive, Governance, Risk & Compliance',
    slug: 'exec',
    workspacePath: '/ws/exec',
    giteaOrgName: 'exec-grc',
    description:
      'Enterprise executive command center, polymorphic compliance approvals, dynamic IAM/ACL governance, and immutable audit trails.',
  },
  {
    code: 'ENG-PROD',
    name: 'Product & Platform Engineering',
    slug: 'eng',
    workspacePath: '/ws/eng',
    giteaOrgName: 'eng-prod',
    description:
      'Core product source repositories, code reviews, pull requests, and automated multi-stage CI build/test pipelines.',
  },
  {
    code: 'CYBER-SEC',
    name: 'Cybersecurity & Application Security',
    slug: 'sec',
    workspacePath: '/ws/sec',
    giteaOrgName: 'cyber-sec',
    description:
      'Offensive security assessments, CVSS v3.1 vulnerability lifecycle & SLA tracking, SAST/DAST gate rules, and executive security reports.',
  },
  {
    code: 'INFRA-SRE',
    name: 'Infrastructure, Cloud & GitOps SRE',
    slug: 'infra',
    workspacePath: '/ws/infra',
    giteaOrgName: 'infra-sre',
    description:
      'Managed production systems, declarative GitOps infrastructure manifests, gated CD sync/rollback, and storage/queue telemetry.',
  },
  {
    code: 'QA-REL',
    name: 'Quality Assurance & Release Management',
    slug: 'qa',
    workspacePath: '/ws/qa',
    giteaOrgName: 'qa-rel',
    description:
      'Release train calendars, automated E2E Playwright/API test runs, regression defect triage, and mandatory QA production sign-offs.',
  },
  {
    code: 'PEOPLE-OPS',
    name: 'People Operations, Talent & Corporate DMS',
    slug: 'people',
    workspacePath: '/ws/people',
    giteaOrgName: 'people-ops',
    description:
      'Department headcount requisitions, candidate Kanban pipeline, atomic employee onboarding, and controlled corporate document management.',
  },
] as const;

export const GiteaEvents = {
  WEBHOOK_PUSH: 'gitea.webhook.push',
  WEBHOOK_PULL_REQUEST: 'gitea.webhook.pull_request',
  ORGS_SYNCED: 'gitea.orgs.synced',
  REPO_SYNCED: 'gitea.repo.synced',
} as const;
