import { ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { DepartmentGuard, REQUIRE_DEPARTMENTS_KEY } from '../../core';
import { ExecController } from './exec.controller';
import { ExecService } from './exec.service';

describe('ExecService & ExecController Governance Guards', () => {
  const createMockPrisma = () => ({
    department: {
      findMany: jest.fn().mockResolvedValue([
        {
          id: 'dept-people',
          code: 'PEOPLE-OPS',
          name: 'People Ops',
          slug: 'people',
          workspacePath: '/ws/people',
          giteaOrgName: 'people-ops',
          headUser: null,
          members: [],
          gitRepositories: [],
          managedSystems: [],
          _count: {
            members: 1,
            gitRepositories: 1,
            cicdPipelines: 0,
            managedSystems: 0,
            jobRequisitions: 1,
            approvalRequests: 0,
          },
        },
        {
          id: 'dept-exec',
          code: 'EXEC-GRC',
          name: 'Executive GRC',
          slug: 'exec',
          workspacePath: '/ws/exec',
          giteaOrgName: 'exec-grc',
          headUser: { id: 'u1', email: 'admin@secops.local', fullName: 'Ada Lovelace' },
          members: [],
          gitRepositories: [],
          managedSystems: [],
          _count: {
            members: 2,
            gitRepositories: 0,
            cicdPipelines: 0,
            managedSystems: 0,
            jobRequisitions: 0,
            approvalRequests: 1,
          },
        },
      ]),
    },
    user: {
      findMany: jest.fn().mockResolvedValue([]),
    },
    notification: {
      findMany: jest.fn().mockResolvedValue([
        {
          id: 'notif-1',
          userId: 'u1',
          type: 'SLA_BREACH',
          severity: 'HIGH',
          title: 'SLA Breach',
          message: 'Overdue vuln',
          isRead: false,
          createdAt: new Date(),
        },
      ]),
      count: jest.fn().mockResolvedValue(1),
      groupBy: jest.fn().mockResolvedValue([{ type: 'SLA_BREACH', _count: { _all: 1 } }]),
      findFirst: jest.fn().mockResolvedValue({
        id: 'notif-1',
        userId: 'u-other',
        departmentId: null,
        readAt: null,
      }),
      update: jest.fn().mockResolvedValue({ id: 'notif-1', isRead: true }),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    vulnerability: {
      findMany: jest.fn().mockResolvedValue([
        {
          id: 'v1',
          code: 'VULN-1',
          title: 'IDOR',
          severity: 'HIGH',
          cvssScore: 8.1,
          status: 'OPEN',
          slaDeadline: new Date(Date.now() - 3600_000),
          project: { id: 'p1', code: 'PRJ-1', name: 'Pentest', departmentId: 'dept-exec' },
          repo: { id: 'r1', name: 'pay', fullName: 'eng-prod/pay' },
        },
      ]),
    },
    ciCdPipeline: { findMany: jest.fn().mockResolvedValue([]) },
    systemDeployment: { findMany: jest.fn().mockResolvedValue([]) },
    jobRequisition: { findMany: jest.fn().mockResolvedValue([]) },
    atsCandidate: { findMany: jest.fn().mockResolvedValue([]) },
    atsJob: { count: jest.fn().mockResolvedValue(1) },
    managedSystem: { findMany: jest.fn().mockResolvedValue([]) },
    approvalRequest: { findMany: jest.fn().mockResolvedValue([]) },
    dmsDocument: { groupBy: jest.fn().mockResolvedValue([]) },
    auditLog: {
      findMany: jest.fn().mockResolvedValue([]),
      count: jest.fn().mockResolvedValue(0),
    },
  });

  it('orders Corporate Directory departments in canonical EXEC-GRC..PEOPLE-OPS order', async () => {
    const prisma = createMockPrisma();
    const service = new ExecService(prisma as any);

    const dir = await service.getCorporateDirectory();
    expect(dir.departments.map((d) => d.code)).toEqual(['EXEC-GRC', 'PEOPLE-OPS']);
    expect(dir.totals.departmentsCount).toBe(2);
  });

  it('enforces notification ownership when non-admin attempts to mark another user notification read', async () => {
    const prisma = createMockPrisma();
    const service = new ExecService(prisma as any);

    await expect(
      service.markNotificationRead(
        {
          id: 'u-hr',
          email: 'hr@secops.local',
          fullName: 'HR User',
          roles: ['HR'],
          permissions: ['ats:read'],
          departmentCodes: ['PEOPLE-OPS'],
          totpEnabled: false,
          isPrivileged: false,
        },
        'notif-1',
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('computes Executive Cockpit SLA compliance and overdue counts accurately', async () => {
    const prisma = createMockPrisma();
    const service = new ExecService(prisma as any);

    const cockpit = await service.getExecutiveCockpit();
    expect(cockpit.kpis.openVulnsCount).toBe(1);
    expect(cockpit.kpis.overdueVulnsCount).toBe(1);
    expect(cockpit.kpis.slaCompliancePercent).toBe(0);
    expect(cockpit.departmentMatrix[0].code).toBe('EXEC-GRC');
  });

  it('protects /api/exec/cockpit with @RequireDepartment("EXEC-GRC") while keeping /api/exec/directory global', () => {
    const reflector = new Reflector();
    const cockpitDepts = reflector.get<string[]>(
      REQUIRE_DEPARTMENTS_KEY,
      ExecController.prototype.getExecutiveCockpit,
    );
    const directoryDepts = reflector.get<string[]>(
      REQUIRE_DEPARTMENTS_KEY,
      ExecController.prototype.getCorporateDirectory,
    );
    const notifDepts = reflector.get<string[]>(
      REQUIRE_DEPARTMENTS_KEY,
      ExecController.prototype.listNotifications,
    );

    expect(cockpitDepts).toEqual(['EXEC-GRC']);
    expect(directoryDepts).toBeUndefined();
    expect(notifDepts).toBeUndefined();

    const guard = new DepartmentGuard(reflector);
    const mockCtx = (user: any) =>
      ({
        getHandler: () => ExecController.prototype.getExecutiveCockpit,
        getClass: () => ExecController,
        switchToHttp: () => ({ getRequest: () => ({ user }) }),
      }) as any;

    // HR user from PEOPLE-OPS is blocked with 403 Forbidden
    expect(() =>
      guard.canActivate(
        mockCtx({
          id: 'u-hr',
          roles: ['HR'],
          departmentCodes: ['PEOPLE-OPS'],
          primaryDepartmentCode: 'PEOPLE-OPS',
        }),
      ),
    ).toThrow(ForbiddenException);

    // ADMIN and EXEC_AUDITOR pass cleanly
    expect(
      guard.canActivate(
        mockCtx({
          id: 'u-admin',
          roles: ['ADMIN'],
          departmentCodes: ['EXEC-GRC'],
        }),
      ),
    ).toBe(true);
  });
});
