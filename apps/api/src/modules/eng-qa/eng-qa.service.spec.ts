import { BadRequestException } from '@nestjs/common';
import {
  GateStatus,
  PullRequestStatus,
  QaSignOffStatus,
  ReleaseTrainStatus,
  VulnSeverity,
} from '@prisma/client';
import { REQUIRE_DEPARTMENTS_KEY } from '../../core/common/decorators/require-department.decorator';
import { EngController } from './eng.controller';
import { EngQaService } from './eng-qa.service';
import { QaController } from './qa.controller';

describe('EngQaService', () => {
  const mockPrisma = {
    gitRepository: {
      findMany: jest.fn(),
      update: jest.fn(),
    },
    gitPullRequest: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    securityGatePolicy: {
      findMany: jest.fn(),
    },
    vulnerability: {
      findMany: jest.fn(),
    },
    qaSignOff: {
      findFirst: jest.fn(),
      update: jest.fn(),
    },
    qaDefect: {
      count: jest.fn(),
    },
    releaseTrain: {
      update: jest.fn(),
    },
    $transaction: jest.fn(),
  };

  const mockGiteaBridge = {
    getBaseUrl: jest.fn().mockReturnValue('http://localhost:3002'),
    ensureAdminToken: jest.fn().mockResolvedValue('test-token'),
    getRepoCommits: jest.fn().mockResolvedValue([]),
  };

  let service: EngQaService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new EngQaService(mockPrisma as any, mockGiteaBridge as any);
  });

  it('parses unified git diff into both unified lines and side-by-side split rows', () => {
    const sampleDiff = [
      'diff --git a/src/invoices/invoices.controller.ts b/src/invoices/invoices.controller.ts',
      'index 1111111..2222222 100644',
      '--- a/src/invoices/invoices.controller.ts',
      '+++ b/src/invoices/invoices.controller.ts',
      '@@ -10,4 +10,5 @@ export class InvoicesController {',
      '   @Get(":id")',
      '-  getInvoice(@Param("id") id: string) {',
      '+  @CheckResourceAcl({ resourceType: "INVOICE", param: "id" })',
      '+  getInvoice(@Param("id") id: string) {',
      '     return this.service.findOne(id);',
    ].join('\n');

    const parsed = service.parseUnifiedDiff(sampleDiff);
    expect(parsed).toHaveLength(1);
    expect(parsed[0]?.filePath).toBe('src/invoices/invoices.controller.ts');
    expect(parsed[0]?.additions).toBe(2);
    expect(parsed[0]?.deletions).toBe(1);
    expect(parsed[0]?.splitRows.length).toBeGreaterThanOrEqual(4);
  });

  it('blocks PR merge when active SecurityGatePolicy detects open CRITICAL vulnerabilities', async () => {
    mockPrisma.gitRepository.findMany.mockResolvedValue([
      {
        id: 'repo-1',
        orgName: 'eng-prod',
        name: 'core-payment-gateway',
        fullName: 'eng-prod/core-payment-gateway',
        departmentId: 'dept-eng',
      },
    ]);
    mockPrisma.gitPullRequest.findUnique.mockResolvedValue({
      id: 'pr-1',
      repoId: 'repo-1',
      giteaPrNumber: 1,
      status: PullRequestStatus.OPEN,
      securityGateStatus: GateStatus.PASSED,
      reviews: [],
    });
    mockPrisma.securityGatePolicy.findMany.mockResolvedValue([
      {
        id: 'pol-1',
        code: 'GATE-SEC-CRIT-01',
        name: 'Zero-Critical PR & CD Security Gate',
        maxCriticalVulns: 0,
        maxHighVulns: 2,
        blockPrMerge: true,
        isActive: true,
      },
    ]);
    mockPrisma.vulnerability.findMany.mockResolvedValue([
      {
        id: 'vuln-crit-1',
        code: 'VULN-CRIT-999',
        title: 'Remote Code Execution',
        severity: VulnSeverity.CRITICAL,
        status: 'OPEN',
      },
    ]);

    await expect(
      service.mergePullRequest('core-payment-gateway', 1, {}, {
        id: 'user-1',
        email: 'englead@secops.local',
        fullName: 'Victor Tran',
        roles: ['ENG_LEAD'],
        permissions: ['git:write'],
        totpEnabled: false,
        isPrivileged: false,
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects QA Sign-Off approval when checklist items are unchecked and approves when all checked', async () => {
    mockPrisma.qaSignOff.findFirst.mockResolvedValue({
      id: 'qaso-1',
      releaseTrainId: 'rel-1',
      releaseTrain: { id: 'rel-1', code: 'REL-2026.12' },
      checklistItems: [
        { key: 'e2e_green', label: 'E2E passing', checked: true },
        { key: 'zero_crit', label: 'Zero Critical vulns', checked: false },
      ],
    });

    const qaUser = {
      id: 'qa-1',
      email: 'qa@secops.local',
      fullName: 'Minh Nguyen',
      roles: ['QA_LEAD'],
      permissions: ['qa:signoff'],
      totpEnabled: false,
      isPrivileged: false,
    };

    await expect(service.approveSignOff('qaso-1', {}, qaUser)).rejects.toThrow(
      BadRequestException,
    );

    mockPrisma.qaDefect.count.mockResolvedValue(0);
    mockPrisma.$transaction.mockResolvedValue([
      {
        id: 'qaso-1',
        code: 'QASO-2026-001',
        status: QaSignOffStatus.APPROVED,
        allChecksPassed: true,
        releaseTrain: {
          id: 'rel-1',
          code: 'REL-2026.12',
          name: 'Dec Release',
          versionTag: 'v2.4.1',
          status: ReleaseTrainStatus.READY_FOR_DEPLOY,
        },
      },
      {},
    ]);

    const approved = await service.approveSignOff(
      'qaso-1',
      {
        checklistItems: [
          { key: 'e2e_green', label: 'E2E passing', checked: true },
          { key: 'zero_crit', label: 'Zero Critical vulns', checked: true },
        ],
        decisionNotes: 'Verified for production rollout',
      },
      qaUser,
    );

    expect(approved.status).toBe(QaSignOffStatus.APPROVED);
    expect(approved.releaseTrain.status).toBe(ReleaseTrainStatus.READY_FOR_DEPLOY);
  });

  it('enforces strict @RequireDepartment metadata on EngController (ENG-PROD) and QaController (QA-REL)', () => {
    const engDepts = Reflect.getMetadata(REQUIRE_DEPARTMENTS_KEY, EngController);
    const qaDepts = Reflect.getMetadata(REQUIRE_DEPARTMENTS_KEY, QaController);
    expect(engDepts).toEqual(['ENG-PROD']);
    expect(qaDepts).toEqual(['QA-REL']);
  });
});
