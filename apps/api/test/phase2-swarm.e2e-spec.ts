import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import {
  ApprovalEntityType,
  ApprovalStatus,
  CandidateStage,
  DocumentStatus,
  OfferStatus,
  VulnStatus,
} from '@prisma/client';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/core/database/prisma.service';
import { setupOpenApi } from '../src/openapi';

jest.setTimeout(60000);

interface PersonaSession {
  userId: string;
  email: string;
  token: string;
  roles: string[];
}

function unwrapEntity<T = any>(body: any, key?: string): T {
  if (!body || typeof body !== 'object') return body as T;
  if (key && body[key] && typeof body[key] === 'object') {
    return body[key] as T;
  }
  return body as T;
}

function unwrapId(body: any, ...nestedKeys: string[]): string {
  if (!body || typeof body !== 'object') return '';
  if (typeof body.id === 'string') return body.id;
  for (const k of nestedKeys) {
    if (body[k] && typeof body[k].id === 'string') {
      return body[k].id;
    }
  }
  return '';
}

async function pollUntil<T>(
  fetcher: () => Promise<T>,
  predicate: (val: T) => boolean,
  timeoutMs = 3000,
  intervalMs = 50,
): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  let lastVal = await fetcher();
  while (!predicate(lastVal) && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
    lastVal = await fetcher();
  }
  return lastVal;
}

describe('Phase 2 Swarm E2E: IDOR Isolation, Dynamic RBAC, Cross-Module Triggers & Executive Telemetry', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  let admin: PersonaSession;
  let hr: PersonaSession;
  let secLead: PersonaSession;
  let pentester: PersonaSession;
  let developer: PersonaSession;

  let isolatedProjectId: string;
  let isolatedVulnId: string;

  async function loginPersona(email: string, password = 'Password123!'): Promise<PersonaSession> {
    const res = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email, password })
      .expect(200);

    expect(res.body.accessToken).toBeDefined();
    return {
      userId: res.body.user.id,
      email: res.body.user.email,
      token: res.body.accessToken,
      roles: res.body.user.roles,
    };
  }

  beforeAll(async () => {
    process.env.EXPORT_OPENAPI_ON_BOOT = 'false';

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.use(cookieParser());
    app.setGlobalPrefix('api');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        transform: true,
        transformOptions: { enableImplicitConversion: true },
      }),
    );
    setupOpenApi(app);

    await app.init();
    prisma = app.get(PrismaService);

    [admin, hr, secLead, pentester, developer] = await Promise.all([
      loginPersona('admin@secops.local'),
      loginPersona('hr@secops.local'),
      loginPersona('seclead@secops.local'),
      loginPersona('pentester@secops.local'),
      loginPersona('developer@secops.local'),
    ]);
  });

  afterAll(async () => {
    if (app) {
      await app.close();
    }
  });

  it('a) Project & Vulnerability IDOR Protection (@CheckResourceAcl) & Member ACL Granting', async () => {
    // 1. Security Lead creates a confidential Pentest Project (grants PROJECT ADMIN ACL to lead)
    const createProjRes = await request(app.getHttpServer())
      .post('/api/vulns/projects')
      .set('Authorization', `Bearer ${secLead.token}`)
      .send({
        name: `Confidential Zero-Trust Vault Pentest ${Date.now()}`,
        clientName: 'VaultCorp Internal',
        description: 'Strict ACL-isolated red team assessment',
        leadId: secLead.userId,
      });

    expect([200, 201]).toContain(createProjRes.status);
    isolatedProjectId = unwrapId(createProjRes.body, 'project', 'data');
    expect(isolatedProjectId).toBeTruthy();

    // 2. Security Lead logs a Critical vulnerability inside the confidential project
    const createVulnRes = await request(app.getHttpServer())
      .post(`/api/vulns/projects/${isolatedProjectId}/vulnerabilities`)
      .set('Authorization', `Bearer ${secLead.token}`)
      .send({
        title: 'Pre-Auth Remote Code Execution in Token Broker',
        description: 'Unsafe deserialization allows arbitrary command execution.',
        cvssVector: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H',
        severity: 'CRITICAL',
      });

    expect([200, 201]).toContain(createVulnRes.status);
    isolatedVulnId = unwrapId(createVulnRes.body, 'vulnerability', 'vuln', 'data');
    expect(isolatedVulnId).toBeTruthy();

    // 3. IDOR Check 1: HR lacks vuln permissions / project ACL -> 403 Forbidden
    await request(app.getHttpServer())
      .get(`/api/vulns/projects/${isolatedProjectId}`)
      .set('Authorization', `Bearer ${hr.token}`)
      .expect(403);

    // 4. IDOR Check 2: Unassigned Pentester HAS 'vuln:read' permission, but NO ResourceAcl on isolatedProjectId -> 403 Forbidden!
    await request(app.getHttpServer())
      .get(`/api/vulns/projects/${isolatedProjectId}`)
      .set('Authorization', `Bearer ${pentester.token}`)
      .expect(403);

    // 5. IDOR Check 3: Unassigned Developer HAS 'vuln:read', but NO ResourceAcl on isolatedProjectId -> 403 on direct vuln lookup!
    await request(app.getHttpServer())
      .get(`/api/vulns/${isolatedVulnId}`)
      .set('Authorization', `Bearer ${developer.token}`)
      .expect(403);

    // 6. Project list isolation: unassigned Pentester must NOT see isolatedProjectId in GET /api/vulns/projects
    const listBeforeGrant = await request(app.getHttpServer())
      .get('/api/vulns/projects')
      .set('Authorization', `Bearer ${pentester.token}`)
      .expect(200);

    const listedProjectsBefore = Array.isArray(listBeforeGrant.body)
      ? listBeforeGrant.body
      : (listBeforeGrant.body.items ?? listBeforeGrant.body.projects ?? []);
    expect(listedProjectsBefore.some((p: any) => p.id === isolatedProjectId)).toBe(false);

    // 7. Security Lead adds Pentester as a project member -> grants WRITE ResourceAcl on PROJECT
    const addMemberRes = await request(app.getHttpServer())
      .post(`/api/vulns/projects/${isolatedProjectId}/members`)
      .set('Authorization', `Bearer ${secLead.token}`)
      .send({
        userId: pentester.userId,
        projectRole: 'PENTESTER',
      });
    expect([200, 201]).toContain(addMemberRes.status);

    // 8. Granted Pentester now succeeds on both Project and Vulnerability endpoints
    await request(app.getHttpServer())
      .get(`/api/vulns/projects/${isolatedProjectId}`)
      .set('Authorization', `Bearer ${pentester.token}`)
      .expect(200);

    const getVulnAfterGrant = await request(app.getHttpServer())
      .get(`/api/vulns/${isolatedVulnId}`)
      .set('Authorization', `Bearer ${pentester.token}`)
      .expect(200);

    const fetchedVuln = unwrapEntity(getVulnAfterGrant.body, 'vulnerability');
    expect(fetchedVuln.id).toBe(isolatedVulnId);
  });

  it('b) DMS Document IDOR Protection, Per-File ACL Sharing (READ vs WRITE), Multi-Version & Publish Approval', async () => {
    // 1. Security Lead creates a controlled folder and v1.0 document
    const folderRes = await request(app.getHttpServer())
      .post('/api/dms/folders')
      .set('Authorization', `Bearer ${secLead.token}`)
      .send({
        name: `Incident Playbooks ${Date.now()}`,
        department: 'Application Security',
      });
    expect([200, 201]).toContain(folderRes.status);
    const folderId = unwrapId(folderRes.body, 'folder', 'data');
    expect(folderId).toBeTruthy();

    await request(app.getHttpServer())
      .get('/api/dms/folders')
      .set('Authorization', `Bearer ${secLead.token}`)
      .expect(200);

    const createDocRes = await request(app.getHttpServer())
      .post('/api/dms/documents')
      .set('Authorization', `Bearer ${secLead.token}`)
      .send({
        title: 'Zero-Day Containment SOP',
        folderId,
        category: 'SOP',
        fileName: 'zero-day-sop-v1.md',
        mimeType: 'text/markdown',
        contentMarkdown: '# Zero-Day SOP v1.0\nInitial restricted response procedures.',
      });
    expect([200, 201]).toContain(createDocRes.status);
    const docId = unwrapId(createDocRes.body, 'document', 'data');
    expect(docId).toBeTruthy();

    // 2. IDOR Check: HR and Developer (both have 'dms:read', HR also has 'dms:write') have NO DOCUMENT ACL -> 403 Forbidden!
    await request(app.getHttpServer())
      .get(`/api/dms/documents/${docId}`)
      .set('Authorization', `Bearer ${hr.token}`)
      .expect(403);

    await request(app.getHttpServer())
      .get(`/api/dms/documents/${docId}`)
      .set('Authorization', `Bearer ${developer.token}`)
      .expect(403);

    // 3. Owner grants READ-only ACL on DOCUMENT to HR
    const grantReadRes = await request(app.getHttpServer())
      .post(`/api/dms/documents/${docId}/acls`)
      .set('Authorization', `Bearer ${secLead.token}`)
      .send({
        userId: hr.userId,
        accessLevel: 'READ',
      });
    expect([200, 201]).toContain(grantReadRes.status);

    // 4. HR now gets 200 OK on GET /api/dms/documents/:id
    await request(app.getHttpServer())
      .get(`/api/dms/documents/${docId}`)
      .set('Authorization', `Bearer ${hr.token}`)
      .expect(200);

    // 5. Least-Privilege ACL Check: HR (with READ ACL, even though HR has 'dms:write' role permission) MUST still get 403 on POST /versions (requires WRITE ACL)!
    await request(app.getHttpServer())
      .post(`/api/dms/documents/${docId}/versions`)
      .set('Authorization', `Bearer ${hr.token}`)
      .send({
        fileName: 'zero-day-sop-v2-unauthorized.md',
        mimeType: 'text/markdown',
        contentMarkdown: '# Unauthorized modification',
        versionLabel: 'v2.0',
        changeNote: 'Attempted write with READ-only ACL',
      })
      .expect(403);

    // 6. Owner (ADMIN ACL) uploads v2.0 and submits Official Publish workflow
    const v2Res = await request(app.getHttpServer())
      .post(`/api/dms/documents/${docId}/versions`)
      .set('Authorization', `Bearer ${secLead.token}`)
      .send({
        fileName: 'zero-day-sop-v2.md',
        mimeType: 'text/markdown',
        contentMarkdown: '# Zero-Day SOP v2.0\nAdded CISO & Legal notification SLAs.',
        versionLabel: 'v2.0',
        changeNote: 'Added executive notification SLA table',
      });
    expect([200, 201]).toContain(v2Res.status);

    const publishRes = await request(app.getHttpServer())
      .post(`/api/dms/documents/${docId}/publish`)
      .set('Authorization', `Bearer ${secLead.token}`)
      .send({});
    expect([200, 201]).toContain(publishRes.status);

    // Locate the DOCUMENT approval request and approve it (DEFAULT_DOCUMENT_WORKFLOW requires SECURITY_LEAD)
    const docApproval =
      publishRes.body?.approvalRequest ??
      (await prisma.approvalRequest.findFirstOrThrow({
        where: {
          entityType: ApprovalEntityType.DOCUMENT,
          status: ApprovalStatus.PENDING,
          deletedAt: null,
        },
        orderBy: { createdAt: 'desc' },
      }));

    const approveDocRes = await request(app.getHttpServer())
      .post(`/api/approvals/requests/${docApproval.id}/approve`)
      .set('Authorization', `Bearer ${secLead.token}`)
      .send({ comment: 'Official v2.0 SOP verified for publication' })
      .expect(200);

    if (approveDocRes.body.status === ApprovalStatus.PENDING) {
      await request(app.getHttpServer())
        .post(`/api/approvals/requests/${docApproval.id}/approve`)
        .set('Authorization', `Bearer ${admin.token}`)
        .send({ comment: 'Final admin sign-off' })
        .expect(200);
    }

    const publishedDocRecord = await pollUntil(
      () => prisma.dmsDocument.findUniqueOrThrow({ where: { id: docId } }),
      (doc) => doc.status === DocumentStatus.PUBLISHED,
    );
    expect(publishedDocRecord.status).toBe(DocumentStatus.PUBLISHED);
  });

  it('c) Dynamic RBAC Enforcement (@RequirePermissions) & Role-Aware Dashboard Summary Redaction', async () => {
    // Developer lacks 'ats:onboard' -> 403 Forbidden
    await request(app.getHttpServer())
      .post('/api/ats/candidates/00000000-0000-4000-8000-000000000001/onboard')
      .set('Authorization', `Bearer ${developer.token}`)
      .send({ roleName: 'DEVELOPER' })
      .expect(403);

    // Developer lacks 'vuln:manage' -> 403 Forbidden
    await request(app.getHttpServer())
      .post('/api/vulns/projects')
      .set('Authorization', `Bearer ${developer.token}`)
      .send({
        name: 'Unauthorized Developer Project',
        leadId: developer.userId,
      })
      .expect(403);

    // Developer lacks 'audit:read' -> 403 Forbidden on /api/audit-logs
    await request(app.getHttpServer())
      .get('/api/audit-logs')
      .set('Authorization', `Bearer ${developer.token}`)
      .expect(403);

    // Developer CAN load /api/dashboard/summary cleanly, with recentAuditLogs redacted to []
    const devDashboard = await request(app.getHttpServer())
      .get('/api/dashboard/summary')
      .set('Authorization', `Bearer ${developer.token}`)
      .expect(200);

    expect(devDashboard.body.slaSummary).toBeDefined();
    expect(devDashboard.body.approvalsSummary).toBeDefined();
    expect(devDashboard.body.hiringFunnel).toBeDefined();
    expect(devDashboard.body.recentAuditLogs).toEqual([]);

    // Admin loads /api/dashboard/summary and receives populated recentAuditLogs
    const adminDashboard = await request(app.getHttpServer())
      .get('/api/dashboard/summary')
      .set('Authorization', `Bearer ${admin.token}`)
      .expect(200);

    expect(Array.isArray(adminDashboard.body.recentAuditLogs)).toBe(true);
    expect(adminDashboard.body.recentAuditLogs.length).toBeGreaterThan(0);
  });

  it('d) Cross-Module Trigger: Vuln Risk Acceptance (VULN_EXCEPTION) & Vuln -> DMS Executive Report Export', async () => {
    // 1. Direct transition to RISK_ACCEPTED without an APPROVED VULN_EXCEPTION must fail (400 or 403)
    const prematureAccept = await request(app.getHttpServer())
      .patch(`/api/vulns/${isolatedVulnId}`)
      .set('Authorization', `Bearer ${pentester.token}`)
      .send({ status: 'RISK_ACCEPTED' });
    expect([400, 403]).toContain(prematureAccept.status);

    // 2. Submit formal Risk Acceptance Exception request -> triggers VULN_EXCEPTION workflow (SECURITY_LEAD -> ADMIN)
    const reqExceptionRes = await request(app.getHttpServer())
      .post(`/api/vulns/${isolatedVulnId}/request-exception`)
      .set('Authorization', `Bearer ${pentester.token}`)
      .send({
        justification:
          'WAF mTLS isolation blocks external exploitation; legacy broker scheduled for decommission next sprint.',
      });
    expect([200, 201]).toContain(reqExceptionRes.status);

    const vulnApproval = await prisma.approvalRequest.findFirstOrThrow({
      where: {
        entityType: ApprovalEntityType.VULN_EXCEPTION,
        entityId: isolatedVulnId,
        status: ApprovalStatus.PENDING,
        deletedAt: null,
      },
      orderBy: { createdAt: 'desc' },
    });

    // Step 1: Security Lead approves
    const step1 = await request(app.getHttpServer())
      .post(`/api/approvals/requests/${vulnApproval.id}/approve`)
      .set('Authorization', `Bearer ${secLead.token}`)
      .send({ comment: 'Compensating mTLS controls verified by AppSec' })
      .expect(200);
    expect(step1.body.status).toBe(ApprovalStatus.PENDING);
    expect(step1.body.currentStep).toBe(2);

    // Step 2: Admin / CISO approves -> emits approval.vuln_exception.approved
    const step2 = await request(app.getHttpServer())
      .post(`/api/approvals/requests/${vulnApproval.id}/approve`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ comment: 'Executive risk acceptance granted for 30 days' })
      .expect(200);
    expect(step2.body.status).toBe(ApprovalStatus.APPROVED);

    // Verify Vulnerability status transitioned to RISK_ACCEPTED (async @OnEvent handler)
    const updatedVuln = await pollUntil(
      () => prisma.vulnerability.findUniqueOrThrow({ where: { id: isolatedVulnId } }),
      (vuln) => vuln.status === VulnStatus.RISK_ACCEPTED,
    );
    expect(updatedVuln.status).toBe(VulnStatus.RISK_ACCEPTED);

    // 3. Export Executive Report from Vuln Project directly into DMS
    const exportRes = await request(app.getHttpServer())
      .post(`/api/vulns/projects/${isolatedProjectId}/export-report`)
      .set('Authorization', `Bearer ${pentester.token}`)
      .send({});
    expect([200, 201]).toContain(exportRes.status);

    const exportedDocId = unwrapId(exportRes.body, 'document', 'dmsDocument', 'data');
    expect(exportedDocId).toBeTruthy();

    // Verify exported DmsDocument is PUBLISHED v1.0 REPORT and accessible in DMS to project members, but 403 to non-members
    const dmsReportRes = await request(app.getHttpServer())
      .get(`/api/dms/documents/${exportedDocId}`)
      .set('Authorization', `Bearer ${pentester.token}`)
      .expect(200);

    const dmsReportDoc = unwrapEntity(dmsReportRes.body, 'document');
    expect(dmsReportDoc.category).toBe('REPORT');
    expect(dmsReportDoc.status).toBe('PUBLISHED');
    expect(dmsReportDoc.currentVersionLabel).toBe('v1.0');

    await request(app.getHttpServer())
      .get(`/api/dms/documents/${exportedDocId}`)
      .set('Authorization', `Bearer ${hr.token}`)
      .expect(403);
  });

  it('e) Cross-Module Trigger: ATS Job -> Candidate -> Mock Calendar Interview -> Scorecard -> Offer Approval -> Onboarding -> IAM Login & DMS Archive', async () => {
    // 1. HR creates an Open Job Requisition
    const jobRes = await request(app.getHttpServer())
      .post('/api/ats/jobs')
      .set('Authorization', `Bearer ${hr.token}`)
      .send({
        title: 'Principal Cloud Security Engineer',
        department: 'Cloud Security',
        description: 'Architect zero-trust Kubernetes & AWS security controls.',
        status: 'OPEN',
      });
    expect([200, 201]).toContain(jobRes.status);
    const jobId = unwrapId(jobRes.body, 'job', 'data');
    expect(jobId).toBeTruthy();

    // 2. HR adds a Candidate to the pipeline
    const uniqueSuffix = Date.now();
    const candidateEmail = `elena.rostova.${uniqueSuffix}@secops.local`;
    const candRes = await request(app.getHttpServer())
      .post('/api/ats/candidates')
      .set('Authorization', `Bearer ${hr.token}`)
      .send({
        jobId,
        firstName: 'Elena',
        lastName: 'Rostova',
        email: candidateEmail,
      });
    expect([200, 201]).toContain(candRes.status);
    const candidateId = unwrapId(candRes.body, 'candidate', 'data');
    expect(candidateId).toBeTruthy();

    // 3. HR schedules an Interview -> verifies Google Calendar clean mock sync (MOCK_SYNCED)
    const start = new Date(Date.now() + 2 * 3600 * 1000).toISOString();
    const end = new Date(Date.now() + 3 * 3600 * 1000).toISOString();
    const interviewRes = await request(app.getHttpServer())
      .post(`/api/ats/candidates/${candidateId}/interviews`)
      .set('Authorization', `Bearer ${hr.token}`)
      .send({
        interviewerId: hr.userId,
        title: 'Architecture & Threat Modeling Panel',
        scheduledStart: start,
        scheduledEnd: end,
      });
    expect([200, 201]).toContain(interviewRes.status);
    const interviewObj = unwrapEntity(interviewRes.body, 'interview');
    const interviewId = interviewObj.id;
    expect(interviewId).toBeTruthy();
    expect(['MOCK_SYNCED', 'SYNCED']).toContain(interviewObj.calendarSyncStatus);

    // 4. Submit structured Interview Scorecard
    const scorecardRes = await request(app.getHttpServer())
      .post(`/api/ats/interviews/${interviewId}/scorecards`)
      .set('Authorization', `Bearer ${hr.token}`)
      .send({
        technicalScore: 5,
        communicationScore: 5,
        problemSolvingScore: 4,
        cultureFitScore: 5,
        recommendation: 'STRONG_HIRE',
        strengths: 'Exceptional distributed systems threat modeling',
      });
    expect([200, 201]).toContain(scorecardRes.status);

    // 5. HR creates Offer -> triggers OFFER approval workflow (Step 1: HR -> Step 2: ADMIN)
    const offerRes = await request(app.getHttpServer())
      .post(`/api/ats/candidates/${candidateId}/offers`)
      .set('Authorization', `Bearer ${hr.token}`)
      .send({
        title: 'Principal Cloud Security Engineer',
        baseSalary: 175000,
        startDate: new Date(Date.now() + 14 * 86400 * 1000).toISOString(),
      });
    expect([200, 201]).toContain(offerRes.status);
    const offerId = unwrapId(offerRes.body, 'offer', 'data');
    expect(offerId).toBeTruthy();

    // Premature onboarding before OFFER approval must be blocked (400 or 403)
    const prematureOnboard = await request(app.getHttpServer())
      .post(`/api/ats/candidates/${candidateId}/onboard`)
      .set('Authorization', `Bearer ${hr.token}`)
      .send({ roleName: 'DEVELOPER' });
    expect([400, 403]).toContain(prematureOnboard.status);

    const offerApproval = await prisma.approvalRequest.findFirstOrThrow({
      where: {
        entityType: ApprovalEntityType.OFFER,
        entityId: offerId,
        status: ApprovalStatus.PENDING,
        deletedAt: null,
      },
      orderBy: { createdAt: 'desc' },
    });

    // Step 1: HR approves compensation band
    await request(app.getHttpServer())
      .post(`/api/approvals/requests/${offerApproval.id}/approve`)
      .set('Authorization', `Bearer ${hr.token}`)
      .send({ comment: 'Compensation verified against Principal band' })
      .expect(200);

    // Step 2: Admin approves final offer -> AtsOffer becomes APPROVED (async @OnEvent handler)
    const finalOfferApproval = await request(app.getHttpServer())
      .post(`/api/approvals/requests/${offerApproval.id}/approve`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ comment: 'Executive hiring sign-off granted' })
      .expect(200);
    expect(finalOfferApproval.body.status).toBe(ApprovalStatus.APPROVED);

    const approvedOffer = await pollUntil(
      () => prisma.atsOffer.findUniqueOrThrow({ where: { id: offerId } }),
      (offer) => offer.status === OfferStatus.APPROVED,
    );
    expect(approvedOffer.status).toBe(OfferStatus.APPROVED);

    // 6. Onboard Hired Candidate -> provisions IAM User + Role + archives CV & Offer/NDA into DMS
    const onboardRes = await request(app.getHttpServer())
      .post(`/api/ats/candidates/${candidateId}/onboard`)
      .set('Authorization', `Bearer ${hr.token}`)
      .send({
        roleName: 'DEVELOPER',
        temporaryPassword: 'WelcomeSecOps123!',
      });
    expect([200, 201]).toContain(onboardRes.status);

    const candidateAfter = await prisma.atsCandidate.findUniqueOrThrow({
      where: { id: candidateId },
    });
    expect(candidateAfter.stage).toBe(CandidateStage.HIRED);
    expect(candidateAfter.onboardedUserId).toBeTruthy();

    // 7. Verify newly onboarded employee can actually log in via POST /api/auth/login and holds DEVELOPER role
    const issuedPassword = onboardRes.body?.temporaryPassword || 'WelcomeSecOps123!';
    const newEmployeeLogin = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({
        email: candidateEmail,
        password: issuedPassword,
      })
      .expect(200);

    expect(newEmployeeLogin.body.accessToken).toBeDefined();
    expect(newEmployeeLogin.body.user.id).toBe(candidateAfter.onboardedUserId);
    expect(newEmployeeLogin.body.user.roles).toContain('DEVELOPER');

    // 8. Verify CV & Offer/NDA documents were archived into DMS for this candidate and readable by the new employee
    const archivedDocs = await prisma.dmsDocument.findMany({
      where: {
        candidateId,
        deletedAt: null,
      },
    });
    expect(archivedDocs.length).toBeGreaterThanOrEqual(2);
    const categories = archivedDocs.map((d) => d.category);
    expect(categories).toContain('CV');
    expect(categories.some((c) => c === 'NDA' || c === 'CONTRACT')).toBe(true);

    // Newly onboarded employee can read their archived onboarding document via granted DMS ACL
    await request(app.getHttpServer())
      .get(`/api/dms/documents/${archivedDocs[0].id}`)
      .set('Authorization', `Bearer ${newEmployeeLogin.body.accessToken}`)
      .expect(200);
  });
});
