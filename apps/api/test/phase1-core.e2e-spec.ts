import { INestApplication, ValidationPipe } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Test, TestingModule } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { ApprovalEvents } from '../src/core/approval/approval.events';
import { TotpService } from '../src/core/auth/totp.service';
import { PrismaService } from '../src/core/database/prisma.service';
import { setupOpenApi } from '../src/openapi';

function extractCookieValue(setCookieHeader: string[] | string | undefined, name: string): string | null {
  if (!setCookieHeader) return null;
  const cookies = Array.isArray(setCookieHeader) ? setCookieHeader : [setCookieHeader];
  for (const raw of cookies) {
    const [pair] = raw.split(';');
    const eqIdx = pair.indexOf('=');
    if (eqIdx === -1) continue;
    const k = pair.slice(0, eqIdx).trim();
    const v = pair.slice(eqIdx + 1).trim();
    if (k === name) return decodeURIComponent(v);
  }
  return null;
}

describe('Phase 1 Shared Core End-to-End Verification (PostgreSQL + Redis + MinIO)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let totpService: TotpService;
  let eventEmitter: EventEmitter2;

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
    totpService = app.get(TotpService);
    eventEmitter = app.get(EventEmitter2);
  });

  afterAll(async () => {
    await app.close();
  });

  it('1. Healthcheck & OpenAPI/Swagger JSON contract at /api/docs', async () => {
    const healthRes = await request(app.getHttpServer()).get('/api/health').expect(200);
    expect(healthRes.body.status).toBe('ok');
    expect(healthRes.body.dependencies.database).toBe('up');
    expect(healthRes.body.dependencies.redis).toBe('up');

    const openApiRes = await request(app.getHttpServer())
      .get('/api/docs')
      .set('Accept', 'application/json')
      .expect(200);

    expect(openApiRes.body.openapi).toMatch(/^3\.0/);
    expect(openApiRes.body.paths['/api/auth/login']).toBeDefined();
    expect(openApiRes.body.paths['/api/approvals/requests']).toBeDefined();
    expect(openApiRes.body.paths['/api/storage/presigned-upload']).toBeDefined();
    expect(openApiRes.body.paths['/api/rbac/roles']).toBeDefined();
    expect(openApiRes.body.paths['/api/audit-logs']).toBeDefined();

    const docsJsonRes = await request(app.getHttpServer()).get('/api/docs-json').expect(200);
    expect(docsJsonRes.body.info.title).toBe('SEC-OPS & Compliance Portal API');
  });

  it('2. Auth Login, Refresh Token Rotation, Reuse Detection, and Session Revocation', async () => {
    const loginRes = await request(app.getHttpServer())
      .post('/api/auth/login')
      .set('User-Agent', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0')
      .send({
        email: 'pentester@secops.local',
        password: 'Password123!',
      })
      .expect(200);

    expect(loginRes.body.requiresTwoFactor).toBe(false);
    expect(loginRes.body.accessToken).toBeDefined();
    expect(loginRes.body.user.roles).toContain('PENTESTER');

    const setCookie1 = loginRes.headers['set-cookie'];
    expect(JSON.stringify(setCookie1)).toContain('HttpOnly');
    const refresh1 = extractCookieValue(setCookie1, 'secops_refresh_token');
    expect(refresh1).toBeTruthy();

    // Rotate refresh token
    const refreshRes = await request(app.getHttpServer())
      .post('/api/auth/refresh')
      .set('Cookie', [`secops_refresh_token=${encodeURIComponent(refresh1!)}`])
      .expect(200);

    expect(refreshRes.body.accessToken).toBeDefined();
    const refresh2 = extractCookieValue(refreshRes.headers['set-cookie'], 'secops_refresh_token');
    expect(refresh2).toBeTruthy();
    expect(refresh2).not.toBe(refresh1);

    // Replaying refresh1 must trigger reuse detection (401) and revoke session family!
    await request(app.getHttpServer())
      .post('/api/auth/refresh')
      .set('Cookie', [`secops_refresh_token=${encodeURIComponent(refresh1!)}`])
      .expect(401);

    // Now even refresh2 is rejected because the session family was revoked
    await request(app.getHttpServer())
      .post('/api/auth/refresh')
      .set('Cookie', [`secops_refresh_token=${encodeURIComponent(refresh2!)}`])
      .expect(401);

    // Create a fresh session and test active session listing + manual revocation
    const freshLogin = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: 'pentester@secops.local', password: 'Password123!', deviceName: 'Kali Workstation' })
      .expect(200);

    const token = freshLogin.body.accessToken;
    const sessionId = freshLogin.body.sessionId;

    const sessionsRes = await request(app.getHttpServer())
      .get('/api/auth/sessions')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    expect(sessionsRes.body.some((s: any) => s.id === sessionId && s.isCurrent === true)).toBe(true);

    // Revoke current session
    await request(app.getHttpServer())
      .delete(`/api/auth/sessions/${sessionId}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    // Subsequent API call with that revoked session's JWT must be rejected immediately
    await request(app.getHttpServer())
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${token}`)
      .expect(401);
  });

  it('3. TOTP 2FA Setup, Enable, Challenge Login, Verify, and Disable', async () => {
    const loginInitial = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: 'developer@secops.local', password: 'Password123!' })
      .expect(200);

    const devToken = loginInitial.body.accessToken;

    const setupRes = await request(app.getHttpServer())
      .post('/api/auth/2fa/setup')
      .set('Authorization', `Bearer ${devToken}`)
      .expect(200);

    expect(setupRes.body.secret).toBeDefined();
    expect(setupRes.body.qrCodeDataUrl).toContain('data:image/png;base64,');

    const code1 = totpService.generateCurrentToken(setupRes.body.secret);
    const enableRes = await request(app.getHttpServer())
      .post('/api/auth/2fa/enable')
      .set('Authorization', `Bearer ${devToken}`)
      .send({ code: code1 })
      .expect(200);

    expect(enableRes.body.enabled).toBe(true);
    expect(enableRes.body.backupCodes).toHaveLength(8);

    // Next login must require 2FA
    const challengeRes = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: 'developer@secops.local', password: 'Password123!' })
      .expect(200);

    expect(challengeRes.body.requiresTwoFactor).toBe(true);
    expect(challengeRes.body.tempToken).toBeDefined();
    expect(challengeRes.body.accessToken).toBeUndefined();

    // Complete 2FA challenge
    const code2 = totpService.generateCurrentToken(setupRes.body.secret);
    const verifyRes = await request(app.getHttpServer())
      .post('/api/auth/2fa/verify')
      .send({ tempToken: challengeRes.body.tempToken, code: code2 })
      .expect(200);

    expect(verifyRes.body.accessToken).toBeDefined();

    // Disable 2FA using one of the backup codes to restore clean seeded state
    await request(app.getHttpServer())
      .post('/api/auth/2fa/disable')
      .set('Authorization', `Bearer ${verifyRes.body.accessToken}`)
      .send({ code: enableRes.body.backupCodes[0] })
      .expect(200);
  });

  it('4. Dynamic RBAC (@RequirePermissions) and Resource ACL (@CheckResourceAcl) IDOR Prevention', async () => {
    const [hrLogin, secLeadLogin, devLogin] = await Promise.all([
      request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ email: 'hr@secops.local', password: 'Password123!' }),
      request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ email: 'seclead@secops.local', password: 'Password123!' }),
      request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ email: 'developer@secops.local', password: 'Password123!' }),
    ]);

    const hrToken = hrLogin.body.accessToken;
    const secLeadToken = secLeadLogin.body.accessToken;
    const devToken = devLogin.body.accessToken;

    // HR lacks 'audit:read' -> 403 Forbidden
    await request(app.getHttpServer())
      .get('/api/audit-logs')
      .set('Authorization', `Bearer ${hrToken}`)
      .expect(403);

    // Security Lead has 'audit:read' -> 200 OK
    await request(app.getHttpServer())
      .get('/api/audit-logs')
      .set('Authorization', `Bearer ${secLeadToken}`)
      .expect(200);

    // Check Resource ACL on seeded VulnProject (PRJ-2026-CORE)
    const seededProject = await prisma.vulnProject.findUniqueOrThrow({
      where: { code: 'PRJ-2026-CORE' },
    });

    // HR is NOT in resource_acls for PRJ-2026-CORE -> IDOR blocked with 403!
    await request(app.getHttpServer())
      .get(`/api/rbac/acls/PROJECT/${seededProject.id}/verify`)
      .set('Authorization', `Bearer ${hrToken}`)
      .expect(403);

    // Developer has READ ACL -> allowed, write=false
    const devAclVerify = await request(app.getHttpServer())
      .get(`/api/rbac/acls/PROJECT/${seededProject.id}/verify`)
      .set('Authorization', `Bearer ${devToken}`)
      .expect(200);

    expect(devAclVerify.body.effectiveCapabilities).toEqual({
      read: true,
      write: false,
      admin: false,
    });

    // Security Lead has ADMIN ACL -> allowed, write=true, admin=true
    const secLeadAclVerify = await request(app.getHttpServer())
      .get(`/api/rbac/acls/PROJECT/${seededProject.id}/verify`)
      .set('Authorization', `Bearer ${secLeadToken}`)
      .expect(200);

    expect(secLeadAclVerify.body.effectiveCapabilities).toEqual({
      read: true,
      write: true,
      admin: true,
    });

    // Dynamic IAM Matrix: toggle HR's 'audit:read' permission live and verify immediate enforcement + audit diff
    const adminLogin = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: 'admin@secops.local', password: 'Password123!' })
      .expect(200);
    const adminToken = adminLogin.body.accessToken;

    const rolesRes = await request(app.getHttpServer())
      .get('/api/rbac/roles')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const hrRole = rolesRes.body.find((r: any) => r.name === 'HR');
    expect(hrRole).toBeDefined();
    const originalHrPerms: string[] = hrRole.rolePermissions.map((rp: any) => rp.permission.code);

    try {
      await request(app.getHttpServer())
        .put(`/api/rbac/roles/${hrRole.id}/permissions`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ permissionCodes: [...originalHrPerms, 'audit:read'] })
        .expect(200);

      // HR can now immediately access /api/audit-logs without re-login or server restart
      await request(app.getHttpServer())
        .get('/api/audit-logs')
        .set('Authorization', `Bearer ${hrToken}`)
        .expect(200);
    } finally {
      await request(app.getHttpServer())
        .put(`/api/rbac/roles/${hrRole.id}/permissions`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ permissionCodes: originalHrPerms })
        .expect(200);
    }
  });

  it('5. Polymorphic Approval Engine Multi-Step Progression & Final Event Emission', async () => {
    const [hrLogin, adminLogin] = await Promise.all([
      request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ email: 'hr@secops.local', password: 'Password123!' }),
      request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ email: 'admin@secops.local', password: 'Password123!' }),
    ]);

    const hrToken = hrLogin.body.accessToken;
    const adminToken = adminLogin.body.accessToken;

    const capturedEvents: string[] = [];
    const listener = (event: string | string[]) => {
      capturedEvents.push(Array.isArray(event) ? event.join('.') : event);
    };
    eventEmitter.onAny(listener);

    try {
      // Submit OFFER approval request (DEFAULT_OFFER_WORKFLOW has 2 steps: HR -> ADMIN)
      const createRes = await request(app.getHttpServer())
        .post('/api/approvals/requests')
        .set('Authorization', `Bearer ${hrToken}`)
        .send({
          entityType: 'OFFER',
          entityId: 'offer-e2e-001',
          title: 'Principal Security Architect Offer',
          summary: '$185,000 base + equity',
        })
        .expect(201);

      const reqId = createRes.body.id;
      expect(createRes.body.status).toBe('PENDING');
      expect(createRes.body.currentStep).toBe(1);
      expect(createRes.body.totalSteps).toBe(2);

      // Step 1 approved by HR
      const step1Res = await request(app.getHttpServer())
        .post(`/api/approvals/requests/${reqId}/approve`)
        .set('Authorization', `Bearer ${hrToken}`)
        .send({ comment: 'HR compensation band approved' })
        .expect(200);

      expect(step1Res.body.status).toBe('PENDING');
      expect(step1Res.body.currentStep).toBe(2);

      // Step 2 (Final) approved by ADMIN
      const step2Res = await request(app.getHttpServer())
        .post(`/api/approvals/requests/${reqId}/approve`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ comment: 'Executive approval granted' })
        .expect(200);

      expect(step2Res.body.status).toBe('APPROVED');
      expect(step2Res.body.logs).toHaveLength(3); // SUBMIT + APPROVE (step 1) + APPROVE (step 2)
      expect(capturedEvents).toContain(ApprovalEvents.REQUEST_APPROVED);
      expect(capturedEvents).toContain(ApprovalEvents.OFFER_APPROVED);
    } finally {
      eventEmitter.offAny(listener);
    }
  });

  it('6. Unified Storage Service (Live MinIO Presigned Upload, Multi-Version v1.0/v2.0, Presigned Download) & Audit Trail', async () => {
    const adminLogin = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: 'admin@secops.local', password: 'Password123!' })
      .expect(200);

    const adminToken = adminLogin.body.accessToken;

    // Initialize v1.0 upload
    const v1Content = Buffer.from('# Security Policy v1.0\nInitial baseline policy.\n', 'utf8');
    const presignV1 = await request(app.getHttpServer())
      .post('/api/storage/presigned-upload')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        fileName: 'security-policy.md',
        mimeType: 'text/markdown',
        sizeBytes: v1Content.length,
        module: 'DMS',
      })
      .expect(201);

    const fileId = presignV1.body.file.id;
    expect(presignV1.body.version.versionLabel).toBe('v1.0');

    // Actually PUT bytes to MinIO via presigned URL
    const putV1Res = await fetch(presignV1.body.uploadUrl, {
      method: 'PUT',
      headers: { 'Content-Type': 'text/markdown' },
      body: v1Content,
    });
    expect(putV1Res.ok).toBe(true);

    await request(app.getHttpServer())
      .post(`/api/storage/files/${fileId}/versions/1/confirm`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(201);

    // Upload v2.0
    const v2Content = Buffer.from(
      '# Security Policy v2.0\nUpdated zero-trust MFA requirements.\n',
      'utf8',
    );
    const presignV2 = await request(app.getHttpServer())
      .post(`/api/storage/files/${fileId}/versions/presigned-upload`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        fileName: 'security-policy-v2.md',
        mimeType: 'text/markdown',
        sizeBytes: v2Content.length,
        versionLabel: 'v2.0',
        changeNote: 'Enforced hardware/TOTP MFA for privileged roles',
      })
      .expect(201);

    expect(presignV2.body.version.versionNumber).toBe(2);
    expect(presignV2.body.version.versionLabel).toBe('v2.0');

    const putV2Res = await fetch(presignV2.body.uploadUrl, {
      method: 'PUT',
      headers: { 'Content-Type': 'text/markdown' },
      body: v2Content,
    });
    expect(putV2Res.ok).toBe(true);

    await request(app.getHttpServer())
      .post(`/api/storage/files/${fileId}/versions/2/confirm`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(201);

    // Download latest (v2.0) and historical (v1.0) from MinIO via presigned GET URLs
    const dlLatest = await request(app.getHttpServer())
      .get(`/api/storage/files/${fileId}/presigned-download`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(dlLatest.body.versionNumber).toBe(2);
    const downloadedV2Text = await (await fetch(dlLatest.body.downloadUrl)).text();
    expect(downloadedV2Text).toBe(v2Content.toString('utf8'));

    const dlV1 = await request(app.getHttpServer())
      .get(`/api/storage/files/${fileId}/presigned-download?version=1`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(dlV1.body.versionNumber).toBe(1);
    const downloadedV1Text = await (await fetch(dlV1.body.downloadUrl)).text();
    expect(downloadedV1Text).toBe(v1Content.toString('utf8'));

    // Verify Global Audit Log Interceptor recorded mutations and redacted sensitive tokens
    const auditRes = await request(app.getHttpServer())
      .get('/api/audit-logs?limit=25')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(auditRes.body.total).toBeGreaterThanOrEqual(5);
    const loginAudit = auditRes.body.items.find((i: any) => i.action === 'AUTH_LOGIN');
    expect(loginAudit).toBeDefined();
    expect(loginAudit.newValue.accessToken).toBe('[REDACTED]');
  });

  it('7. Live 6-Department Gitea Bridge (Orgs, Repo Tree/Blob/PR Diff, DEPLOYMENT Workflow & Webhook CI/CD)', async () => {
    const adminLogin = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: 'admin@secops.local', password: 'Password123!' })
      .expect(200);
    const adminToken = adminLogin.body.accessToken;

    // 1. Verify all 6 Corporate Departments are seeded and mapped to 6 Gitea Orgs
    const deptsRes = await request(app.getHttpServer())
      .get('/api/rbac/departments')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    const deptCodes = deptsRes.body.map((d: any) => d.code).sort();
    expect(deptCodes).toEqual([
      'CYBER-SEC',
      'ENG-PROD',
      'EXEC-GRC',
      'INFRA-SRE',
      'PEOPLE-OPS',
      'QA-REL',
    ]);
    for (const dept of deptsRes.body) {
      expect(dept.giteaOrgId).toBeGreaterThan(0);
    }

    // 2. Verify live Gitea engine health & seeded repositories
    const statusRes = await request(app.getHttpServer())
      .get('/api/gitea/status')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(statusRes.body.status).toBe('up');

    const reposRes = await request(app.getHttpServer())
      .get('/api/gitea/repos')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(reposRes.body.length).toBeGreaterThanOrEqual(6);

    // 3. Fetch live Git file tree, blob source code, commits, and PR diff from Gitea
    const treeRes = await request(app.getHttpServer())
      .get('/api/gitea/repos/eng-prod/core-payment-gateway/tree?ref=main')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(
      treeRes.body.entries.some((e: any) => e.path === 'src/invoices/invoices.controller.ts'),
    ).toBe(true);

    const blobRes = await request(app.getHttpServer())
      .get(
        '/api/gitea/repos/eng-prod/core-payment-gateway/blob?path=src/invoices/invoices.controller.ts&ref=main',
      )
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(blobRes.body.content).toContain('InvoicesController');

    const prDiffRes = await request(app.getHttpServer())
      .get('/api/gitea/repos/eng-prod/core-payment-gateway/pulls/1/diff')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(prDiffRes.body.diff).toContain('CheckResourceAcl');

    // 4. Verify Gitea push webhook creates a live CiCdPipeline record
    const pushRes = await request(app.getHttpServer())
      .post('/api/gitea/webhooks')
      .set('x-gitea-event', 'push')
      .send({
        ref: 'refs/heads/main',
        after: treeRes.body.commitSha || 'abcdef1234567890abcdef1234567890abcdef12',
        repository: { full_name: 'eng-prod/core-payment-gateway' },
        head_commit: { message: 'ci(e2e): verify live gitea push webhook handler' },
      })
      .expect(200);

    expect(pushRes.body.received).toBe(true);
    expect(pushRes.body.pipelineCode).toMatch(/^PIPE-/);
  });
});
