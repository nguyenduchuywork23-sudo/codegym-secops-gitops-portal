import { BadRequestException } from '@nestjs/common';
import {
  ApprovalEntityType,
  ApprovalStatus,
  DeploymentStatus,
  QaSignOffStatus,
  SystemSyncStatus,
  VulnSeverity,
  VulnStatus,
} from '@prisma/client';
import { calculateCvss31 } from './cvss.helper';
import { SecInfraService } from './sec-infra.service';

describe('SecInfraService', () => {
  const mockActor = {
    id: 'user-sre-1',
    email: 'infra@secops.local',
    fullName: 'Sanjay Patel',
    roles: ['INFRA_LEAD'],
    permissions: ['infra:read', 'infra:deploy', 'infra:manage', 'vuln:write'],
    totpEnabled: true,
    isPrivileged: true,
  };

  function buildService(overrides?: {
    prisma?: Record<string, any>;
    approvalService?: Record<string, any>;
  }) {
    const prisma: any = {
      vulnerability: {
        findFirst: jest.fn(),
        update: jest.fn(),
        count: jest.fn().mockResolvedValue(0),
      },
      systemDeployment: {
        findFirst: jest.fn(),
        update: jest.fn(),
        create: jest.fn(),
        findMany: jest.fn().mockResolvedValue([]),
      },
      managedSystem: {
        update: jest.fn(),
      },
      qaSignOff: {
        findFirst: jest.fn(),
      },
      securityGatePolicy: {
        findMany: jest.fn().mockResolvedValue([]),
      },
      releaseTrain: {
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      $transaction: jest.fn((ops: Promise<any>[]) => Promise.all(ops)),
      ...(overrides?.prisma ?? {}),
    };

    const rbacService: any = { grantResourceAcl: jest.fn() };
    const storageService: any = {
      getClient: jest.fn(),
      getBucketName: jest.fn().mockReturnValue('secops-files'),
      uploadBuffer: jest.fn(),
      getPresignedDownloadUrl: jest.fn(),
    };
    const approvalService: any = {
      isEntityApproved: jest.fn().mockResolvedValue(false),
      createRequest: jest.fn(),
      ...(overrides?.approvalService ?? {}),
    };
    const giteaBridge: any = {
      checkHealth: jest.fn().mockResolvedValue({ status: 'up', url: 'http://localhost:3002' }),
    };
    const redisService: any = {
      getClient: jest.fn().mockReturnValue(null),
      ping: jest.fn().mockResolvedValue('PONG'),
    };

    return {
      service: new SecInfraService(
        prisma,
        rbacService,
        storageService,
        approvalService,
        giteaBridge,
        redisService,
      ),
      prisma,
      approvalService,
    };
  }

  it('computes accurate FIRST.org CVSS v3.1 vector score and severity', () => {
    const res = calculateCvss31('CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H');
    expect(res.score).toBe(9.8);
    expect(res.severity).toBe(VulnSeverity.CRITICAL);
  });

  it('blocks direct RISK_ACCEPTED transition without APPROVED VULN_EXCEPTION', async () => {
    const { service, prisma, approvalService } = buildService();
    prisma.vulnerability.findFirst.mockResolvedValue({
      id: 'vuln-1',
      status: VulnStatus.OPEN,
      cvssVector: null,
      cvssScore: 7.5,
      severity: VulnSeverity.HIGH,
      resolvedAt: null,
      verifiedById: null,
    });
    approvalService.isEntityApproved.mockResolvedValue(false);

    await expect(
      service.updateSecVulnerability(
        'vuln-1',
        { status: VulnStatus.RISK_ACCEPTED },
        mockActor,
      ),
    ).rejects.toThrow(BadRequestException);
    expect(approvalService.isEntityApproved).toHaveBeenCalledWith(
      ApprovalEntityType.VULN_EXCEPTION,
      'vuln-1',
    );
  });

  it('blocks Production CD Sync when DEPLOYMENT approval or QA Sign-off or Security Gate fails', async () => {
    const { service, prisma, approvalService } = buildService();
    prisma.systemDeployment.findFirst.mockResolvedValue({
      id: 'dep-1',
      code: 'DEPLOY-2026-001',
      systemId: 'sys-1',
      releaseTrainId: 'rel-1',
      qaSignOffId: 'qaso-1',
      approvalRequestId: 'apr-1',
      commitSha: 'newsha123456',
      previousCommitSha: 'oldsha123456',
      status: DeploymentStatus.PENDING_APPROVAL,
      system: {
        id: 'sys-1',
        code: 'SYS-PAY-PROD',
        governingRepoId: 'repo-pay',
        liveCommitSha: 'oldsha123456',
      },
      approvalRequest: {
        id: 'apr-1',
        status: ApprovalStatus.PENDING,
        currentStep: 1,
        totalSteps: 2,
      },
      qaSignOff: {
        id: 'qaso-1',
        code: 'QASO-2026-001',
        status: QaSignOffStatus.APPROVED,
        allChecksPassed: true,
      },
    });
    approvalService.isEntityApproved.mockResolvedValue(false);

    await expect(service.syncDeployment('dep-1', mockActor)).rejects.toThrow(
      /DEPLOYMENT_APPROVAL Gate/,
    );
  });

  it('executes Production CD Sync when all 3 gates pass and updates ManagedSystem to SYNCED', async () => {
    const { service, prisma, approvalService } = buildService();
    prisma.systemDeployment.findFirst.mockResolvedValue({
      id: 'dep-1',
      code: 'DEPLOY-2026-001',
      systemId: 'sys-1',
      releaseTrainId: 'rel-1',
      qaSignOffId: 'qaso-1',
      approvalRequestId: 'apr-1',
      commitSha: 'newsha123456',
      previousCommitSha: 'oldsha123456',
      status: DeploymentStatus.READY,
      system: {
        id: 'sys-1',
        code: 'SYS-PAY-PROD',
        governingRepoId: 'repo-pay',
        liveCommitSha: 'oldsha123456',
      },
      approvalRequest: {
        id: 'apr-1',
        status: ApprovalStatus.APPROVED,
        currentStep: 2,
        totalSteps: 2,
      },
      qaSignOff: {
        id: 'qaso-1',
        code: 'QASO-2026-001',
        status: QaSignOffStatus.APPROVED,
        allChecksPassed: true,
      },
    });
    approvalService.isEntityApproved.mockResolvedValue(true);
    prisma.securityGatePolicy.findMany.mockResolvedValue([
      {
        id: 'pol-1',
        code: 'GATE-SEC-CRIT-01',
        maxCriticalVulns: 0,
        blockProdDeploy: true,
        isActive: true,
      },
    ]);
    prisma.vulnerability.count.mockResolvedValue(0);
    prisma.systemDeployment.update.mockResolvedValue({
      id: 'dep-1',
      status: DeploymentStatus.SUCCEEDED,
      commitSha: 'newsha123456',
    });
    prisma.managedSystem.update.mockResolvedValue({
      id: 'sys-1',
      liveCommitSha: 'newsha123456',
      syncStatus: SystemSyncStatus.SYNCED,
    });

    const result = await service.syncDeployment('dep-1', mockActor);
    expect(result.deployment.status).toBe(DeploymentStatus.SUCCEEDED);
    expect(result.system.syncStatus).toBe(SystemSyncStatus.SYNCED);
    expect(result.system.liveCommitSha).toBe('newsha123456');
  });

  it('executes 1-Click Rollback reverting ManagedSystem.liveCommitSha to previousCommitSha', async () => {
    const { service, prisma } = buildService();
    prisma.systemDeployment.findFirst.mockResolvedValue({
      id: 'dep-1',
      code: 'DEPLOY-2026-001',
      systemId: 'sys-1',
      releaseTrainId: 'rel-1',
      qaSignOffId: 'qaso-1',
      approvalRequestId: 'apr-1',
      environment: 'PRODUCTION',
      versionTag: 'v2.4.1',
      commitSha: 'newsha123456',
      previousCommitSha: 'prevsha999999',
      status: DeploymentStatus.SUCCEEDED,
      system: {
        id: 'sys-1',
        code: 'SYS-PAY-PROD',
        liveCommitSha: 'newsha123456',
        governingRepo: { latestCommitSha: 'prevsha999999' },
      },
    });
    prisma.systemDeployment.findUnique = jest.fn().mockResolvedValue(null);
    prisma.systemDeployment.create.mockResolvedValue({
      id: 'dep-rb-1',
      isRollback: true,
      rollbackOfId: 'dep-1',
      commitSha: 'prevsha999999',
      status: DeploymentStatus.SUCCEEDED,
    });
    prisma.managedSystem.update.mockResolvedValue({
      id: 'sys-1',
      liveCommitSha: 'prevsha999999',
      syncStatus: SystemSyncStatus.SYNCED,
    });
    prisma.systemDeployment.update.mockResolvedValue({});

    const res = await service.rollbackDeployment(
      'dep-1',
      { reason: 'Latency spike' },
      mockActor,
    );
    expect(res.rollbackDeployment.isRollback).toBe(true);
    expect(res.system.liveCommitSha).toBe('prevsha999999');
    expect(res.system.syncStatus).toBe(SystemSyncStatus.SYNCED);
  });
});
