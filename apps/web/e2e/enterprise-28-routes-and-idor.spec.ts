import { APIRequestContext, expect, Page, test } from '@playwright/test';

const WEB_BASE = process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:3000';
const API_BASE = process.env.API_BASE_URL || 'http://localhost:4000/api';
const GITEA_BASE = process.env.GITEA_URL || 'http://localhost:3002';

const ALL_AUTHENTICATED_SCREENS: Array<{
  screenNumber: number;
  dept: string;
  path: string;
  label: string;
}> = [
  // Global Shared Shell (Screens 2..4; Screen 1 is /auth/login + /auth/2fa tested pre-auth)
  { screenNumber: 2, dept: 'GLOBAL', path: '/settings/security', label: 'Sessions, 2FA & Git PATs' },
  { screenNumber: 3, dept: 'GLOBAL', path: '/notifications', label: 'Real-Time Notifications' },
  { screenNumber: 4, dept: 'GLOBAL', path: '/directory', label: 'Corporate 6-Dept Directory' },

  // Dept 1: EXEC-GRC (Screens 5..8)
  { screenNumber: 5, dept: 'EXEC-GRC', path: '/ws/exec/cockpit', label: 'Executive Cockpit KPIs' },
  { screenNumber: 6, dept: 'EXEC-GRC', path: '/ws/exec/approvals', label: 'Polymorphic Approval Inbox' },
  { screenNumber: 7, dept: 'EXEC-GRC', path: '/ws/exec/iam-matrix', label: 'Dynamic IAM & ACL Matrix' },
  { screenNumber: 8, dept: 'EXEC-GRC', path: '/ws/exec/audit-logs', label: 'Immutable Audit Trail' },

  // Dept 2: ENG-PROD (Screens 9..12)
  { screenNumber: 9, dept: 'ENG-PROD', path: '/ws/eng/repos', label: 'Git Repository Catalog' },
  {
    screenNumber: 10,
    dept: 'ENG-PROD',
    path: '/ws/eng/repos/core-payment-gateway/code',
    label: 'Repository Code & Commit Browser',
  },
  {
    screenNumber: 11,
    dept: 'ENG-PROD',
    path: '/ws/eng/repos/core-payment-gateway/pulls',
    label: 'Pull Requests & Unified/Split Diff',
  },
  { screenNumber: 12, dept: 'ENG-PROD', path: '/ws/eng/pipelines', label: 'CI/CD Pipeline Stages' },

  // Dept 3: CYBER-SEC (Screens 13..16)
  { screenNumber: 13, dept: 'CYBER-SEC', path: '/ws/sec/overview', label: 'CVSS Risk & SLA Telemetry' },
  { screenNumber: 14, dept: 'CYBER-SEC', path: '/ws/sec/vulnerabilities', label: 'Vulnerability Lifecycle' },
  { screenNumber: 15, dept: 'CYBER-SEC', path: '/ws/sec/security-gates', label: 'CI/CD Security Gates' },
  { screenNumber: 16, dept: 'CYBER-SEC', path: '/ws/sec/reports', label: 'Security Report -> DMS' },

  // Dept 4: INFRA-SRE (Screens 17..20)
  { screenNumber: 17, dept: 'INFRA-SRE', path: '/ws/infra/systems', label: 'Managed Systems Catalog' },
  { screenNumber: 18, dept: 'INFRA-SRE', path: '/ws/infra/gitops-repos', label: 'GitOps Manifest Explorer' },
  { screenNumber: 19, dept: 'INFRA-SRE', path: '/ws/infra/deployments', label: 'Gated Production CD & Rollback' },
  { screenNumber: 20, dept: 'INFRA-SRE', path: '/ws/infra/resources', label: 'MinIO / Redis / Runner Health' },

  // Dept 5: QA-REL (Screens 21..24)
  { screenNumber: 21, dept: 'QA-REL', path: '/ws/qa/releases', label: 'Release Train Calendar' },
  { screenNumber: 22, dept: 'QA-REL', path: '/ws/qa/test-runs', label: 'E2E Test Suite Runs' },
  { screenNumber: 23, dept: 'QA-REL', path: '/ws/qa/defects', label: 'Regression Defect Triage' },
  { screenNumber: 24, dept: 'QA-REL', path: '/ws/qa/sign-off', label: 'Mandatory QA Release Sign-Off' },

  // Dept 6: PEOPLE-OPS (Screens 25..28)
  { screenNumber: 25, dept: 'PEOPLE-OPS', path: '/ws/people/requisitions', label: 'Headcount Requisitions' },
  { screenNumber: 26, dept: 'PEOPLE-OPS', path: '/ws/people/ats', label: '7-Stage Candidate Kanban' },
  { screenNumber: 27, dept: 'PEOPLE-OPS', path: '/ws/people/onboarding', label: 'Atomic Employee Onboarding' },
  { screenNumber: 28, dept: 'PEOPLE-OPS', path: '/ws/people/dms', label: 'Corporate DMS & Handbook Sync' },
];

async function apiLogin(
  request: APIRequestContext,
  email: string,
  password = 'Password123!',
): Promise<{ accessToken: string; user: any }> {
  const res = await request.post(`${API_BASE}/auth/login`, {
    data: { email, password },
  });
  expect(res.status(), `Login failed for ${email}`).toBeLessThan(300);
  const body = await res.json();
  expect(body.accessToken).toBeTruthy();
  return body;
}

function attachPageHealthMonitor(page: Page) {
  const pageErrors: string[] = [];
  const server5xx: string[] = [];

  page.on('pageerror', (err) => {
    pageErrors.push(err.message);
  });

  page.on('response', (res) => {
    if (res.status() >= 500) {
      server5xx.push(`${res.status()} ${res.request().method()} ${res.url()}`);
    }
  });

  return {
    assertHealthy(contextLabel: string) {
      expect(
        pageErrors,
        `Uncaught pageerror on ${contextLabel}: ${pageErrors.join(' | ')}`,
      ).toEqual([]);
      expect(
        server5xx,
        `HTTP 5xx error on ${contextLabel}: ${server5xx.join(' | ')}`,
      ).toEqual([]);
    },
  };
}

test.describe.serial(
  'Enterprise 6-Department Portal — Full 28-Route Live Audit, Cross-Dept 403 IDOR Matrix & E2E Workflows',
  () => {
    test('1. Visits ALL 28 UI Screens (+ /auth/2fa) and operates 6-Department Workspace Switcher with zero 5xx or page errors', async ({
      page,
    }) => {
      const monitor = attachPageHealthMonitor(page);

      // Screen 1a: /auth/login
      const loginResp = await page.goto(`${WEB_BASE}/auth/login`, {
        waitUntil: 'domcontentloaded',
      });
      expect(loginResp?.status()).toBe(200);
      await expect(page.locator('#email')).toBeVisible();
      await expect(page.locator('#password')).toBeVisible();

      // Screen 1b: /auth/2fa
      const twoFaResp = await page.goto(`${WEB_BASE}/auth/2fa`, {
        waitUntil: 'domcontentloaded',
      });
      expect(twoFaResp?.status()).toBe(200);
      await expect(page.locator('body')).toContainText(/2FA|Two-Factor|Verification|Authenticator/i);

      // Authenticate via live UI on /auth/login as Enterprise Super Admin
      await page.goto(`${WEB_BASE}/auth/login`);
      await page.locator('#email').fill('admin@secops.local');
      await page.locator('#password').fill('Password123!');
      await page.locator('form button[type="submit"]').click();
      await expect(page).toHaveURL(/\/(ws\/|dashboard)/, { timeout: 20_000 });

      // Operate Top-Left 6-Department Workspace Switcher across departments
      const switcherTrigger = page.getByTestId('workspace-switcher-trigger');
      await expect(switcherTrigger).toBeVisible({ timeout: 15_000 });
      await switcherTrigger.click();

      const switcherMenu = page.getByTestId('workspace-switcher-menu');
      await expect(switcherMenu).toBeVisible();
      for (const deptCode of [
        'EXEC-GRC',
        'ENG-PROD',
        'CYBER-SEC',
        'INFRA-SRE',
        'QA-REL',
        'PEOPLE-OPS',
      ]) {
        await expect(page.getByTestId(`workspace-option-${deptCode}`)).toBeVisible();
      }
      await page.getByTestId('workspace-option-PEOPLE-OPS').click();
      await expect(page).toHaveURL(/\/ws\/people/, { timeout: 15_000 });

      // Visit every single remaining screen (Screens 2..28) and verify HTTP 200 + visible heading/content
      for (const screen of ALL_AUTHENTICATED_SCREENS) {
        const resp = await page.goto(`${WEB_BASE}${screen.path}`, {
          waitUntil: 'domcontentloaded',
        });
        expect(
          resp?.status(),
          `Expected HTTP 200 for Screen #${screen.screenNumber} (${screen.path})`,
        ).toBe(200);

        const heading = page.locator('main h1, main h2, h1').first();
        await expect(
          heading,
          `Missing visible heading on Screen #${screen.screenNumber} (${screen.path})`,
        ).toBeVisible({ timeout: 20_000 });

        const mainText = (await page.locator('main, body').first().innerText()).trim();
        expect(
          mainText.length,
          `Empty content on Screen #${screen.screenNumber} (${screen.path})`,
        ).toBeGreaterThan(20);

        monitor.assertHealthy(`Screen #${screen.screenNumber} (${screen.path})`);
      }
    });

    test('2. Enforces strict Cross-Department 403 Forbidden & Resource-ACL Anti-IDOR Isolation Matrix', async ({
      request,
    }) => {
      const [hrAuth, devAuth, pentestAuth, secLeadAuth] = await Promise.all([
        apiLogin(request, 'hr@secops.local'),
        apiLogin(request, 'developer@secops.local'),
        apiLogin(request, 'pentester@secops.local'),
        apiLogin(request, 'seclead@secops.local'),
      ]);

      // Create an unassigned Pentest Project as Security Lead (developer@secops.local is NOT added as a member)
      const createProjRes = await request.post(`${API_BASE}/vulns/projects`, {
        headers: { Authorization: `Bearer ${secLeadAuth.accessToken}` },
        data: {
          name: `Red-Team Isolated Project ${Date.now()}`,
          clientName: 'Executive Board Confidential',
          description: 'Strictly isolated project to verify anti-IDOR 403 enforcement.',
        },
      });
      expect(createProjRes.status()).toBe(201);
      const isolatedProject = await createProjRes.json();

      // A. hr@secops.local (PEOPLE-OPS): allowed on PEOPLE-OPS, 403 on SEC / INFRA / QA / EXEC / ENG
      const hrAllowed = await request.get(`${API_BASE}/people/requisitions`, {
        headers: { Authorization: `Bearer ${hrAuth.accessToken}` },
      });
      expect(hrAllowed.status()).toBe(200);

      for (const forbiddenEndpoint of [
        '/sec/overview',
        '/infra/systems',
        '/qa/releases',
        '/exec/cockpit',
        '/eng/repos',
      ]) {
        const res = await request.get(`${API_BASE}${forbiddenEndpoint}`, {
          headers: { Authorization: `Bearer ${hrAuth.accessToken}` },
        });
        expect(
          res.status(),
          `Expected 403 for hr@secops.local on ${forbiddenEndpoint}`,
        ).toBe(403);
      }

      // B. developer@secops.local (ENG-PROD): allowed on ENG-PROD, 403 on PEOPLE / INFRA / QA / SEC & unassigned VulnProject
      const devAllowed = await request.get(`${API_BASE}/eng/repos`, {
        headers: { Authorization: `Bearer ${devAuth.accessToken}` },
      });
      expect(devAllowed.status()).toBe(200);

      for (const forbiddenEndpoint of [
        '/people/requisitions',
        '/infra/systems',
        '/qa/releases',
        '/sec/overview',
        `/vulns/projects/${isolatedProject.id}`,
      ]) {
        const res = await request.get(`${API_BASE}${forbiddenEndpoint}`, {
          headers: { Authorization: `Bearer ${devAuth.accessToken}` },
        });
        expect(
          res.status(),
          `Expected 403 for developer@secops.local on ${forbiddenEndpoint}`,
        ).toBe(403);
      }

      // C. pentester@secops.local (CYBER-SEC): allowed on CYBER-SEC, 403 on PEOPLE & INFRA
      const pentestAllowed = await request.get(`${API_BASE}/sec/overview`, {
        headers: { Authorization: `Bearer ${pentestAuth.accessToken}` },
      });
      expect(pentestAllowed.status()).toBe(200);

      for (const forbiddenEndpoint of [
        '/people/requisitions',
        '/infra/deployments',
        '/qa/releases',
        '/exec/cockpit',
      ]) {
        const res = await request.get(`${API_BASE}${forbiddenEndpoint}`, {
          headers: { Authorization: `Bearer ${pentestAuth.accessToken}` },
        });
        expect(
          res.status(),
          `Expected 403 for pentester@secops.local on ${forbiddenEndpoint}`,
        ).toBe(403);
      }
    });

    test('3. End-to-End Cross-Department Workflows: Live Gitea Code/PR Diff, Gated Production CD Sync + Rollback, Security Report -> DMS, Handbook Sync, and ATS Offer Approval -> Atomic Onboarding', async ({
      page,
      request,
    }) => {
      const monitor = attachPageHealthMonitor(page);
      const [adminAuth, devAuth, qaAuth, infraAuth, secLeadAuth, hrAuth] = await Promise.all([
        apiLogin(request, 'admin@secops.local'),
        apiLogin(request, 'developer@secops.local'),
        apiLogin(request, 'qa@secops.local'),
        apiLogin(request, 'infra@secops.local'),
        apiLogin(request, 'seclead@secops.local'),
        apiLogin(request, 'hr@secops.local'),
      ]);

      // ----------------------------------------------------------------------
      // WORKFLOW 1: Live Gitea Repository File Tree, Code Blob & PR #1 Diff
      // ----------------------------------------------------------------------
      const repoOverviewRes = await request.get(
        `${API_BASE}/eng/repos/core-payment-gateway/overview`,
        { headers: { Authorization: `Bearer ${devAuth.accessToken}` } },
      );
      expect(repoOverviewRes.status()).toBe(200);
      const repoOverview = await repoOverviewRes.json();
      expect(JSON.stringify(repoOverview)).toContain('invoices.controller.ts');

      const prListRes = await request.get(
        `${API_BASE}/eng/repos/core-payment-gateway/pulls`,
        { headers: { Authorization: `Bearer ${devAuth.accessToken}` } },
      );
      expect(prListRes.status()).toBe(200);
      const prs = await prListRes.json();
      const prItems = Array.isArray(prs) ? prs : prs.items ?? prs.pullRequests ?? [];
      expect(prItems.length).toBeGreaterThan(0);
      const targetPrNum = prItems[0].giteaPrNumber ?? prItems[0].number ?? 1;

      const prDiffRes = await request.get(
        `${API_BASE}/eng/repos/core-payment-gateway/pulls/${targetPrNum}/diff`,
        { headers: { Authorization: `Bearer ${devAuth.accessToken}` } },
      );
      expect(prDiffRes.status()).toBe(200);
      const prDiffBody = await prDiffRes.json();
      expect(JSON.stringify(prDiffBody)).toContain('CheckResourceAcl');

      // ----------------------------------------------------------------------
      // WORKFLOW 2: Gated Production CD Sync (QA Sign-off + DEPLOYMENT Approval) & 1-Click Rollback
      // ----------------------------------------------------------------------
      const deploymentsRes = await request.get(`${API_BASE}/infra/deployments`, {
        headers: { Authorization: `Bearer ${infraAuth.accessToken}` },
      });
      expect(deploymentsRes.status()).toBe(200);
      const deploymentsRaw = await deploymentsRes.json();
      const deploymentsList = Array.isArray(deploymentsRaw)
        ? deploymentsRaw
        : deploymentsRaw.items ?? deploymentsRaw.deployments ?? [];

      let targetDeploy = deploymentsList.find(
        (d: any) => d.status === 'PENDING_APPROVAL' || d.status === 'READY_TO_SYNC',
      );

      if (!targetDeploy) {
        const systemsRes = await request.get(`${API_BASE}/infra/systems`, {
          headers: { Authorization: `Bearer ${infraAuth.accessToken}` },
        });
        const systemsRaw = await systemsRes.json();
        const systemsList = Array.isArray(systemsRaw) ? systemsRaw : systemsRaw.items ?? [];
        const paySys = systemsList.find((s: any) => s.code === 'SYS-PAY-PROD') ?? systemsList[0];

        const createDepRes = await request.post(`${API_BASE}/infra/deployments/request`, {
          headers: { Authorization: `Bearer ${infraAuth.accessToken}` },
          data: {
            systemId: paySys.id,
            commitSha: paySys.desiredCommitSha || paySys.liveCommitSha,
            versionTag: 'v2.4.2-e2e',
            notes: 'Automated Playwright E2E Production CD Verification',
          },
        });
        expect(createDepRes.status()).toBeLessThan(300);
        const createdDep = await createDepRes.json();
        targetDeploy = createdDep.deployment ?? createdDep;
      }

      const approvalReqId =
        targetDeploy.approvalRequestId ?? targetDeploy.approvalRequest?.id;

      // Verify Sync is BLOCKED prior to full DEPLOYMENT approval if still PENDING
      const reqCheckRes = await request.get(
        `${API_BASE}/approvals/requests/${approvalReqId}`,
        { headers: { Authorization: `Bearer ${adminAuth.accessToken}` } },
      );
      const reqDetail = await reqCheckRes.json();

      if (reqDetail.status === 'PENDING') {
        const prematureSync = await request.post(
          `${API_BASE}/infra/deployments/${targetDeploy.id}/sync`,
          { headers: { Authorization: `Bearer ${infraAuth.accessToken}` } },
        );
        expect([400, 403]).toContain(prematureSync.status());

        // Step 1 Approval (QA_LEAD) + Step 2 Approval (INFRA_LEAD)
        if (reqDetail.currentStep === 1) {
          const step1 = await request.post(
            `${API_BASE}/approvals/requests/${approvalReqId}/approve`,
            {
              headers: { Authorization: `Bearer ${qaAuth.accessToken}` },
              data: { comment: 'QA Sign-off QASO-2026-001 verified green.' },
            },
          );
          expect(step1.status()).toBe(200);
        }
        const step2 = await request.post(
          `${API_BASE}/approvals/requests/${approvalReqId}/approve`,
          {
            headers: { Authorization: `Bearer ${infraAuth.accessToken}` },
            data: { comment: 'SRE Production CD unlock approved.' },
          },
        );
        expect(step2.status()).toBe(200);
      }

      // Execute Gated Production CD Sync
      const syncRes = await request.post(
        `${API_BASE}/infra/deployments/${targetDeploy.id}/sync`,
        { headers: { Authorization: `Bearer ${infraAuth.accessToken}` } },
      );
      expect(syncRes.status()).toBeLessThan(300);
      const syncedPayload = await syncRes.json();
      expect(JSON.stringify(syncedPayload)).toContain('SYNCED');

      // Verify 1-Click Rollback restores previousCommitSha cleanly
      const rollbackRes = await request.post(
        `${API_BASE}/infra/deployments/${targetDeploy.id}/rollback`,
        {
          headers: { Authorization: `Bearer ${infraAuth.accessToken}` },
          data: { reason: 'E2E 1-Click Rollback drill verification' },
        },
      );
      expect(rollbackRes.status()).toBeLessThan(300);

      // ----------------------------------------------------------------------
      // WORKFLOW 3: Security Assessment Report Export to DMS + Gitea Handbook Sync
      // ----------------------------------------------------------------------
      const secReportRes = await request.post(`${API_BASE}/sec/reports/generate`, {
        headers: { Authorization: `Bearer ${secLeadAuth.accessToken}` },
        data: {
          title: `Q4 Payment Gateway Security Assessment (${Date.now()})`,
        },
      });
      expect(secReportRes.status()).toBeLessThan(300);
      const secReportBody = await secReportRes.json();
      const exportedDoc = secReportBody.document ?? secReportBody;
      expect(exportedDoc.code).toBeTruthy();

      const handbookSyncRes = await request.post(`${API_BASE}/people/dms/sync-handbook`, {
        headers: { Authorization: `Bearer ${hrAuth.accessToken}` },
        data: {
          branch: 'main',
          filePath: 'chapters/01-security-and-acceptable-use.md',
        },
      });
      expect(handbookSyncRes.status()).toBeLessThan(300);
      const handbookBody = await handbookSyncRes.json();
      expect(handbookBody.document.code).toBe('DOC-POL-2026-001');
      expect(handbookBody.syncedFrom.commitSha).toBeTruthy();

      // ----------------------------------------------------------------------
      // WORKFLOW 4: Requisition -> Publish Job -> ATS Offer Approval -> Atomic Onboarding (User + Gitea Org + DMS)
      // ----------------------------------------------------------------------
      const reqListRes = await request.get(`${API_BASE}/people/requisitions`, {
        headers: { Authorization: `Bearer ${hrAuth.accessToken}` },
      });
      expect(reqListRes.status()).toBe(200);
      const reqListBody = await reqListRes.json();
      const secReq = reqListBody.items.find((r: any) => r.code === 'REQ-2026-SEC-01');
      expect(secReq).toBeTruthy();

      const pubJobRes = await request.post(
        `${API_BASE}/people/requisitions/${secReq.id}/publish-job`,
        {
          headers: { Authorization: `Bearer ${hrAuth.accessToken}` },
          data: { location: 'Hybrid — Ho Chi Minh City' },
        },
      );
      expect(pubJobRes.status()).toBeLessThan(300);
      const publishedJob = (await pubJobRes.json()).job;

      const uniqueTs = Date.now();
      const candEmail = `minh.tran.${uniqueTs}@secops.local`;
      const giteaHandle = `minh-tran-${uniqueTs}`;
      const tempPassword = 'WelcomeSecOps123!';

      const createCandRes = await request.post(`${API_BASE}/people/ats/candidates`, {
        headers: { Authorization: `Bearer ${hrAuth.accessToken}` },
        data: {
          jobId: publishedJob.id,
          firstName: 'Minh',
          lastName: `Tran${uniqueTs}`,
          email: candEmail,
          source: 'Referral',
          resumeMarkdown: `# Minh Tran — AppSec Engineer CV\n\n5+ years Kubernetes & Semgrep SAST.`,
        },
      });
      expect(createCandRes.status()).toBeLessThan(300);
      const candidate = await createCandRes.json();

      // Schedule Google Calendar synced interview & submit scorecard
      const interviewRes = await request.post(
        `${API_BASE}/people/ats/candidates/${candidate.id}/interviews`,
        {
          headers: { Authorization: `Bearer ${hrAuth.accessToken}` },
          data: {
            title: 'AppSec Threat Modeling Panel',
            scheduledStart: '2026-12-20T09:00:00.000Z',
            scheduledEnd: '2026-12-20T10:00:00.000Z',
          },
        },
      );
      expect(interviewRes.status()).toBeLessThan(300);
      const interview = await interviewRes.json();

      const scorecardRes = await request.post(
        `${API_BASE}/people/ats/interviews/${interview.id}/scorecards`,
        {
          headers: { Authorization: `Bearer ${hrAuth.accessToken}` },
          data: {
            technicalScore: 5,
            communicationScore: 5,
            problemSolvingScore: 5,
            cultureFitScore: 4,
            recommendation: 'STRONG_HIRE',
            feedback: 'Exceptional AppSec & DevSecOps candidate.',
          },
        },
      );
      expect(scorecardRes.status()).toBeLessThan(300);

      // Trigger polymorphic OFFER approval request
      const createOfferRes = await request.post(
        `${API_BASE}/people/ats/candidates/${candidate.id}/offers`,
        {
          headers: { Authorization: `Bearer ${hrAuth.accessToken}` },
          data: {
            title: 'Senior Application Security Engineer',
            baseSalary: 172000,
            signingBonus: 12000,
            currency: 'USD',
            startDate: '2027-01-15T00:00:00.000Z',
            offeredRoleName: 'PENTESTER',
          },
        },
      );
      expect(createOfferRes.status()).toBeLessThan(300);
      const createdOffer = await createOfferRes.json();
      const offerApprovalId = createdOffer.approvalRequestId ?? createdOffer.approvalRequest?.id;
      expect(offerApprovalId).toBeTruthy();

      // Approve Step 1 (HR) & Step 2 (ADMIN)
      const offerStep1 = await request.post(
        `${API_BASE}/approvals/requests/${offerApprovalId}/approve`,
        {
          headers: { Authorization: `Bearer ${hrAuth.accessToken}` },
          data: { comment: 'HR compensation band verified.' },
        },
      );
      expect(offerStep1.status()).toBe(200);

      const offerStep2 = await request.post(
        `${API_BASE}/approvals/requests/${offerApprovalId}/approve`,
        {
          headers: { Authorization: `Bearer ${adminAuth.accessToken}` },
          data: { comment: 'Executive sign-off granted for AppSec hire.' },
        },
      );
      expect(offerStep2.status()).toBe(200);

      // Execute Atomic Onboarding via UI on /ws/people/onboarding as HR!
      await page.context().clearCookies();
      await page.goto(`${WEB_BASE}/auth/login`);
      await page.evaluate(() => window.sessionStorage.clear());
      await page.locator('#email').fill('hr@secops.local');
      await page.locator('#password').fill('Password123!');
      await page.locator('form button[type="submit"]').click();
      await expect(page).toHaveURL(/\/ws\/people/, { timeout: 20_000 });

      await page.goto(`${WEB_BASE}/ws/people/onboarding`);
      const candCard = page.getByTestId(`ready-onboarding-card-${candEmail}`);
      await expect(candCard).toBeVisible({ timeout: 15_000 });

      await page.getByTestId(`execute-onboarding-btn-${candEmail}`).click();

      const receiptEl = page.getByTestId('onboarding-receipt');
      await expect(receiptEl).toBeVisible({ timeout: 20_000 });
      await expect(receiptEl).toContainText(candEmail);
      await expect(receiptEl).toContainText('CYBER-SEC');
      await expect(receiptEl).toContainText('cyber-sec');
      await expect(receiptEl).toContainText('DOC-CV-');
      await expect(receiptEl).toContainText('DOC-NDA-');

      // Verify newly onboarded user can immediately authenticate to Portal API AND exists in live Gitea!
      const newHireAuth = await apiLogin(request, candEmail, tempPassword);
      expect(newHireAuth.user.email).toBe(candEmail);

      const meRes = await request.get(`${API_BASE}/auth/me`, {
        headers: { Authorization: `Bearer ${newHireAuth.accessToken}` },
      });
      expect(meRes.status()).toBe(200);
      const meProfile = await meRes.json();
      expect(meProfile.roles).toContain('PENTESTER');

      const giteaLookupHandle = candEmail.split('@')[0].replace(/[^a-z0-9._-]/gi, '-');
      const giteaUserProbe = await request.get(
        `${GITEA_BASE}/api/v1/users/${encodeURIComponent(giteaLookupHandle)}`,
      );
      expect(giteaUserProbe.status()).toBe(200);
      void giteaHandle;

      monitor.assertHealthy('Workflow 4 Atomic Onboarding');
    });
  },
);
