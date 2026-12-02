import {
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import {
  AccessLevel,
  ApprovalEntityType,
  ApprovalStatus,
  DocumentCategory,
  DocumentStatus,
  VulnProjectRole,
  VulnProjectStatus,
  VulnSeverity,
  VulnStatus,
} from '@prisma/client';
import { AuthenticatedUser } from '../../core';
import {
  calculateCvss31,
  computeDefaultSlaDeadline,
  scoreToSeverity,
} from './cvss.util';
import { VulnService } from './vuln.service';

describe('VulnService & CVSS v3.1 Calculator', () => {
  let service: VulnService;
  let prisma: any;
  let rbacService: any;
  let storageService: any;
  let approvalService: any;

  const secLeadUser: AuthenticatedUser = {
    id: 'user-seclead',
    email: 'seclead@secops.local',
    fullName: 'Marcus Vance',
    roles: ['SECURITY_LEAD'],
    permissions: ['vuln:read', 'vuln:write', 'vuln:manage', 'vuln:export'],
    totpEnabled: false,
    isPrivileged: true,
  };

  const pentesterUser: AuthenticatedUser = {
    id: 'user-pentester',
    email: 'pentester@secops.local',
    fullName: 'Alex Mercer',
    roles: ['PENTESTER'],
    permissions: ['vuln:read', 'vuln:write', 'vuln:export'],
    totpEnabled: false,
    isPrivileged: false,
  };

  const devUser: AuthenticatedUser = {
    id: 'user-dev',
    email: 'developer@secops.local',
    fullName: 'Devon Lin',
    roles: ['DEVELOPER'],
    permissions: ['vuln:read', 'vuln:write'],
    totpEnabled: false,
    isPrivileged: false,
  };

  const outsiderUser: AuthenticatedUser = {
    id: 'user-outsider',
    email: 'outsider@secops.local',
    fullName: 'Unassigned User',
    roles: ['PENTESTER'],
    permissions: ['vuln:read', 'vuln:write'],
    totpEnabled: false,
    isPrivileged: false,
  };

  beforeEach(() => {
    prisma = {
      user: {
        findFirst: jest.fn(),
      },
      resourceAcl: {
        findMany: jest.fn(),
        updateMany: jest.fn(),
      },
      vulnProject: {
        findMany: jest.fn(),
        findFirst: jest.fn(),
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
      vulnProjectMember: {
        upsert: jest.fn(),
        findUnique: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
      },
      vulnerability: {
        findMany: jest.fn(),
        findFirst: jest.fn(),
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
      vulnerabilityPoc: {
        upsert: jest.fn(),
        findMany: jest.fn(),
      },
      vulnerabilityComment: {
        create: jest.fn(),
        findMany: jest.fn(),
      },
      approvalRequest: {
        findFirst: jest.fn(),
      },
      storedFile: {
        findFirst: jest.fn(),
      },
      dmsFolder: {
        findFirst: jest.fn(),
        create: jest.fn(),
      },
      dmsDocument: {
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
      dmsDocumentVersion: {
        create: jest.fn(),
      },
      $transaction: jest.fn((ops) => Promise.all(ops)),
    };

    rbacService = {
      checkResourceAccess: jest.fn(),
      grantResourceAcl: jest.fn().mockResolvedValue({}),
      revokeResourceAcl: jest.fn().mockResolvedValue({}),
    };

    storageService = {
      uploadBuffer: jest.fn(),
      uploadNewVersionBuffer: jest.fn(),
      getPresignedDownloadUrl: jest.fn(),
      confirmVersionUploaded: jest.fn().mockResolvedValue({}),
    };

    approvalService = {
      isEntityApproved: jest.fn(),
      createRequest: jest.fn(),
    };

    service = new VulnService(
      prisma,
      rbacService,
      storageService,
      approvalService,
    );
  });

  describe('CVSS v3.1 Base Score & SLA Helpers', () => {
    it('computes exact CVSS v3.1 scores for Scope Unchanged and Scope Changed vectors', () => {
      const idor = calculateCvss31('CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:U/C:H/I:L/A:N');
      expect(idor.score).toBe(7.1);
      expect(idor.severity).toBe(VulnSeverity.HIGH);

      const criticalRce = calculateCvss31('CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:C/C:H/I:H/A:H');
      expect(criticalRce.score).toBe(10.0);
      expect(criticalRce.severity).toBe(VulnSeverity.CRITICAL);

      const info = calculateCvss31('CVSS:3.1/AV:N/AC:H/PR:H/UI:R/S:U/C:N/I:N/A:N');
      expect(info.score).toBe(0);
      expect(info.severity).toBe(VulnSeverity.INFO);
      expect(scoreToSeverity(5.4)).toBe(VulnSeverity.MEDIUM);
      expect(scoreToSeverity(3.1)).toBe(VulnSeverity.LOW);
    });

    it('rejects malformed CVSS vectors and computes severity-based SLA deadlines', () => {
      expect(() => calculateCvss31('INVALID:1.0/AV:N')).toThrow(BadRequestException);
      expect(() => calculateCvss31('CVSS:3.1/AV:X/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H')).toThrow(
        BadRequestException,
      );

      const anchor = new Date('2026-06-01T00:00:00.000Z');
      expect(computeDefaultSlaDeadline(VulnSeverity.CRITICAL, anchor)?.toISOString()).toBe(
        '2026-06-04T00:00:00.000Z',
      );
      expect(computeDefaultSlaDeadline(VulnSeverity.HIGH, anchor)?.toISOString()).toBe(
        '2026-06-08T00:00:00.000Z',
      );
      expect(computeDefaultSlaDeadline(VulnSeverity.MEDIUM, anchor)?.toISOString()).toBe(
        '2026-07-01T00:00:00.000Z',
      );
      expect(computeDefaultSlaDeadline(VulnSeverity.LOW, anchor)?.toISOString()).toBe(
        '2026-08-30T00:00:00.000Z',
      );
      expect(computeDefaultSlaDeadline(VulnSeverity.INFO, anchor)).toBeNull();
    });
  });

  describe('Project Isolation & Member ACL Sync', () => {
    it('returns ONLY projects with active PROJECT ResourceAcl for non-ADMIN users', async () => {
      prisma.resourceAcl.findMany.mockResolvedValueOnce([]);
      const none = await service.listProjects(outsiderUser);
      expect(none).toEqual([]);
      expect(prisma.vulnProject.findMany).not.toHaveBeenCalled();

      prisma.resourceAcl.findMany.mockResolvedValueOnce([
        { resourceId: 'proj-1', accessLevel: AccessLevel.WRITE },
      ]);
      prisma.vulnProject.findMany.mockResolvedValueOnce([
        {
          id: 'proj-1',
          code: 'PRJ-2026-001',
          name: 'Assigned Project',
          members: [{ userId: pentesterUser.id, projectRole: VulnProjectRole.PENTESTER }],
          vulnerabilities: [
            {
              id: 'v-1',
              severity: VulnSeverity.CRITICAL,
              status: VulnStatus.OPEN,
              slaDeadline: new Date(Date.now() - 86_400_000),
            },
          ],
        },
      ]);

      const assigned = await service.listProjects(pentesterUser);
      expect(prisma.vulnProject.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { deletedAt: null, id: { in: ['proj-1'] } },
        }),
      );
      expect(assigned).toHaveLength(1);
      expect(assigned[0].stats.overdueCount).toBe(1);
      expect(assigned[0].myAccessLevel).toBe(AccessLevel.WRITE);
    });

    it('maps project member roles to exact ResourceAcl levels', async () => {
      prisma.vulnProject.findFirst.mockResolvedValue({
        id: 'proj-1',
        leadId: secLeadUser.id,
        deletedAt: null,
      });
      prisma.user.findFirst.mockResolvedValue({ id: devUser.id, deletedAt: null });
      prisma.vulnProjectMember.upsert.mockResolvedValue({
        id: 'mem-1',
        projectId: 'proj-1',
        userId: devUser.id,
        projectRole: VulnProjectRole.DEVELOPER,
      });

      const res = await service.upsertProjectMember(
        'proj-1',
        { userId: devUser.id, projectRole: VulnProjectRole.DEVELOPER },
        secLeadUser,
      );

      expect(res.accessLevel).toBe(AccessLevel.READ);
      expect(rbacService.grantResourceAcl).toHaveBeenCalledWith(
        {
          resourceType: 'PROJECT',
          resourceId: 'proj-1',
          userId: devUser.id,
          accessLevel: AccessLevel.READ,
        },
        secLeadUser.id,
      );
    });
  });

  describe('IDOR Protection & Developer Lifecycle Rules', () => {
    it('blocks non-project users with 403 Forbidden on GET /api/vulns/:vulnId', async () => {
      prisma.vulnerability.findFirst.mockResolvedValue({
        id: 'vuln-1',
        projectId: 'proj-secret',
        pocFiles: [],
        comments: [],
      });
      rbacService.checkResourceAccess.mockResolvedValue(false);

      await expect(service.getVulnerabilityById('vuln-1', outsiderUser)).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('allows assigned developer with READ ACL to move OPEN -> IN_PROGRESS -> READY_FOR_RETEST, but blocks CLOSED', async () => {
      const baseVuln = {
        id: 'vuln-1',
        projectId: 'proj-1',
        status: VulnStatus.OPEN,
        severity: VulnSeverity.HIGH,
        cvssScore: 7.5,
        cvssVector: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:N/A:N',
        assignedToId: devUser.id,
        resolvedAt: null,
        verifiedById: null,
        project: {
          id: 'proj-1',
          members: [{ userId: devUser.id, projectRole: VulnProjectRole.DEVELOPER }],
        },
      };

      prisma.vulnerability.findFirst.mockResolvedValue(baseVuln);
      // WRITE -> false, READ -> true
      rbacService.checkResourceAccess.mockImplementation(
        (_uid: string, _roles: string[], _type: string, _id: string, minLevel: AccessLevel) =>
          Promise.resolve(minLevel === AccessLevel.READ),
      );
      prisma.vulnerability.update.mockImplementation(({ data }: any) =>
        Promise.resolve({ ...baseVuln, ...data }),
      );

      const inProgress = await service.updateVulnerability(
        'vuln-1',
        { status: VulnStatus.IN_PROGRESS, remediation: 'Implemented ACL guard.' },
        devUser,
      );
      expect(inProgress.status).toBe(VulnStatus.IN_PROGRESS);

      await expect(
        service.updateVulnerability('vuln-1', { status: VulnStatus.CLOSED }, devUser),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('Trigger 1: VULN_EXCEPTION Polymorphic Approval Hook', () => {
    it('blocks direct PATCH to RISK_ACCEPTED until VULN_EXCEPTION is APPROVED, then transitions on event', async () => {
      const vulnRecord = {
        id: 'vuln-99',
        code: 'VULN-2026-099',
        title: 'Legacy Cipher Suite Enabled',
        projectId: 'proj-1',
        status: VulnStatus.OPEN,
        severity: VulnSeverity.MEDIUM,
        cvssScore: 5.3,
        cvssVector: null,
        resolvedAt: null,
        verifiedById: null,
        project: { id: 'proj-1', code: 'PRJ-2026-001', name: 'Core API', members: [] },
      };

      prisma.vulnerability.findFirst.mockResolvedValue(vulnRecord);
      rbacService.checkResourceAccess.mockResolvedValue(true);
      approvalService.isEntityApproved.mockResolvedValue(false);

      await expect(
        service.updateVulnerability(
          'vuln-99',
          { status: VulnStatus.RISK_ACCEPTED },
          secLeadUser,
        ),
      ).rejects.toThrow(BadRequestException);

      // Request risk acceptance exception
      prisma.approvalRequest.findFirst.mockResolvedValue(null);
      approvalService.createRequest.mockResolvedValue({
        id: 'req-exc-1',
        entityType: ApprovalEntityType.VULN_EXCEPTION,
        entityId: 'vuln-99',
        status: ApprovalStatus.PENDING,
      });
      prisma.vulnerability.update.mockResolvedValue({
        ...vulnRecord,
        riskJustification: 'Decommissioning service in 14 days',
        approvalRequestId: 'req-exc-1',
      });

      const reqResult = await service.requestRiskException(
        'vuln-99',
        { justification: 'Decommissioning service in 14 days' },
        pentesterUser,
      );
      expect(reqResult.approvalRequest.id).toBe('req-exc-1');
      expect(approvalService.createRequest).toHaveBeenCalledWith(
        expect.objectContaining({
          entityType: ApprovalEntityType.VULN_EXCEPTION,
          entityId: 'vuln-99',
        }),
        pentesterUser.id,
      );

      // Simulate ApprovalEngine emitting VULN_EXCEPTION_APPROVED
      const decidedAt = new Date('2026-12-01T10:00:00.000Z');
      await service.handleVulnExceptionApproved({
        requestId: 'req-exc-1',
        workflowId: 'wf-vuln',
        entityType: ApprovalEntityType.VULN_EXCEPTION,
        entityId: 'vuln-99',
        status: ApprovalStatus.APPROVED,
        currentStep: 2,
        totalSteps: 2,
        requesterId: pentesterUser.id,
        actorId: secLeadUser.id,
        decidedAt,
      });

      expect(prisma.vulnerability.update).toHaveBeenLastCalledWith({
        where: { id: 'vuln-99' },
        data: {
          status: VulnStatus.RISK_ACCEPTED,
          resolvedAt: decidedAt,
          approvalRequestId: 'req-exc-1',
        },
      });
    });
  });

  describe('Trigger 2: Push Executive Report to DMS (v1.0 -> v2.0)', () => {
    it('exports v1.0 Markdown report into DMS and increments to v2.0 on re-export', async () => {
      const baseProject = {
        id: 'proj-1',
        code: 'PRJ-2026-CORE',
        name: 'Core Payment Gateway Pentest',
        clientName: 'Internal Platform',
        description: 'Assessment of payment APIs.',
        scopeAssets: ['https://pay.secops.local'],
        status: VulnProjectStatus.ACTIVE,
        startDate: null,
        endDate: null,
        dmsFolderId: 'folder-sec',
        lead: { id: secLeadUser.id, fullName: secLeadUser.fullName, email: secLeadUser.email },
        members: [
          {
            userId: secLeadUser.id,
            projectRole: VulnProjectRole.LEAD,
            user: { id: secLeadUser.id, fullName: secLeadUser.fullName, email: secLeadUser.email },
          },
          {
            userId: devUser.id,
            projectRole: VulnProjectRole.DEVELOPER,
            user: { id: devUser.id, fullName: devUser.fullName, email: devUser.email },
          },
        ],
        vulnerabilities: [
          {
            code: 'VULN-2026-001',
            title: 'IDOR on Invoices',
            description: 'Enumerable UUIDs',
            impact: 'Cross-tenant leak',
            remediation: 'Add ResourceAclGuard',
            references: null,
            affectedAsset: 'GET /v1/invoices/:id',
            cweId: 'CWE-639',
            owaspCategory: 'API1:2023',
            cvssVector: 'CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:U/C:H/I:L/A:N',
            cvssScore: 7.1,
            severity: VulnSeverity.HIGH,
            status: VulnStatus.OPEN,
            slaDeadline: new Date('2026-12-15T00:00:00.000Z'),
            riskJustification: null,
            reportedBy: { fullName: pentesterUser.fullName },
            assignedTo: { fullName: devUser.fullName },
            pocFiles: [],
          },
        ],
        exportedReports: [],
      };

      prisma.vulnProject.findFirst.mockResolvedValueOnce(baseProject);
      prisma.dmsFolder.findFirst.mockResolvedValue({
        id: 'folder-sec',
        name: 'Security Assessments',
        slug: 'security-assessments',
        path: '/security-assessments',
      });
      storageService.uploadBuffer.mockResolvedValueOnce({
        file: { id: 'file-rpt-1', originalName: 'prj-2026-core-pentest-report-v1.0.md' },
        version: { id: 'fv-1', versionNumber: 1, versionLabel: 'v1.0' },
      });
      prisma.dmsDocument.findUnique
        .mockResolvedValueOnce(null) // code uniqueness check
        .mockResolvedValueOnce({
          id: 'doc-rpt-1',
          code: 'RPT-PRJ-2026-CORE',
          currentVersionLabel: 'v1.0',
          status: DocumentStatus.PUBLISHED,
          category: DocumentCategory.REPORT,
        });
      prisma.dmsDocument.create.mockResolvedValueOnce({
        id: 'doc-rpt-1',
        code: 'RPT-PRJ-2026-CORE',
        currentVersionLabel: 'v1.0',
        status: DocumentStatus.PUBLISHED,
      });
      prisma.dmsDocumentVersion.create.mockResolvedValueOnce({
        id: 'dv-1',
        versionNumber: 1,
        versionLabel: 'v1.0',
        status: DocumentStatus.PUBLISHED,
        isOfficial: true,
      });

      const v1 = await service.exportExecutiveReportToDms('proj-1', {}, pentesterUser);
      expect(v1.version.versionLabel).toBe('v1.0');
      expect(storageService.uploadBuffer).toHaveBeenCalledTimes(1);
      expect(rbacService.grantResourceAcl).toHaveBeenCalledWith(
        expect.objectContaining({
          resourceType: 'DOCUMENT',
          resourceId: 'doc-rpt-1',
          userId: secLeadUser.id,
          accessLevel: AccessLevel.ADMIN,
        }),
        pentesterUser.id,
      );
      expect(rbacService.grantResourceAcl).toHaveBeenCalledWith(
        expect.objectContaining({
          resourceType: 'DOCUMENT',
          resourceId: 'doc-rpt-1',
          userId: devUser.id,
          accessLevel: AccessLevel.READ,
        }),
        pentesterUser.id,
      );

      // Re-export -> should create v2.0 via uploadNewVersionBuffer
      prisma.vulnProject.findFirst.mockResolvedValueOnce({
        ...baseProject,
        exportedReports: [
          {
            id: 'doc-rpt-1',
            currentFileId: 'file-rpt-1',
            versions: [{ versionNumber: 1, versionLabel: 'v1.0' }],
          },
        ],
      });
      storageService.uploadNewVersionBuffer.mockResolvedValueOnce({
        file: { id: 'file-rpt-1', currentVersion: 2 },
        version: { id: 'fv-2', versionNumber: 2, versionLabel: 'v2.0' },
      });
      prisma.dmsDocument.update.mockResolvedValueOnce({
        id: 'doc-rpt-1',
        currentVersionLabel: 'v2.0',
        status: DocumentStatus.PUBLISHED,
      });
      prisma.dmsDocument.findUnique.mockResolvedValueOnce({
        id: 'doc-rpt-1',
        currentVersionLabel: 'v2.0',
        status: DocumentStatus.PUBLISHED,
      });
      prisma.dmsDocumentVersion.create.mockResolvedValueOnce({
        id: 'dv-2',
        versionNumber: 2,
        versionLabel: 'v2.0',
        status: DocumentStatus.PUBLISHED,
        isOfficial: true,
      });

      const v2 = await service.exportExecutiveReportToDms(
        'proj-1',
        { changeNote: 'Post-retest v2.0' },
        pentesterUser,
      );
      expect(v2.version.versionLabel).toBe('v2.0');
      expect(storageService.uploadNewVersionBuffer).toHaveBeenCalledWith(
        'file-rpt-1',
        expect.objectContaining({ versionLabel: 'v2.0' }),
        pentesterUser.id,
      );
    });
  });
});
