import { ForbiddenException } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { ApprovalEntityType, ApprovalStatus } from '@prisma/client';
import { ApprovalEvents } from './approval.events';
import { ApprovalEngineService } from './approval.service';

describe('ApprovalEngineService (Multi-Step Workflow & Domain Event Emission)', () => {
  let service: ApprovalEngineService;
  let eventEmitter: EventEmitter2;

  const workflows = new Map<string, any>();
  const requests = new Map<string, any>();
  const logs: any[] = [];

  const mockPrisma = {
    approvalWorkflow: {
      findFirst: jest.fn(async ({ where }) => {
        for (const wf of workflows.values()) {
          if (where.code && wf.code === where.code) return wf;
          if (where.entityType && wf.entityType === where.entityType) return wf;
        }
        return null;
      }),
    },
    approvalRequest: {
      create: jest.fn(async ({ data }) => {
        const id = `req-${requests.size + 1}`;
        const wf = workflows.get(data.workflowId);
        if (data.logs?.create) {
          logs.push({ id: `log-${logs.length + 1}`, requestId: id, ...data.logs.create });
        }
        const record = {
          id,
          workflowId: data.workflowId,
          entityType: data.entityType,
          entityId: data.entityId,
          title: data.title,
          summary: data.summary,
          currentStep: data.currentStep,
          totalSteps: data.totalSteps,
          status: data.status,
          requesterId: data.requesterId,
          context: data.context,
          decidedAt: null,
          deletedAt: null,
          workflow: wf,
          requester: { id: data.requesterId, email: 'hr@secops.local', fullName: 'HR' },
          logs: logs.filter((l) => l.requestId === id),
        };
        requests.set(id, record);
        return record;
      }),
      findFirst: jest.fn(async ({ where }) => {
        if (where.id) {
          return requests.get(where.id) ?? null;
        }
        for (const r of requests.values()) {
          if (
            r.entityType === where.entityType &&
            r.entityId === where.entityId &&
            r.status === where.status
          ) {
            return r;
          }
        }
        return null;
      }),
      update: jest.fn(async ({ where, data }) => {
        const existing = requests.get(where.id);
        if (data.logs?.create) {
          logs.push({
            id: `log-${logs.length + 1}`,
            requestId: existing.id,
            ...data.logs.create,
          });
        }
        const updated = {
          ...existing,
          currentStep: data.currentStep ?? existing.currentStep,
          status: data.status ?? existing.status,
          decidedAt: data.decidedAt ?? existing.decidedAt,
          logs: logs.filter((l) => l.requestId === existing.id),
        };
        requests.set(where.id, updated);
        return updated;
      }),
    },
  };

  beforeEach(() => {
    workflows.clear();
    requests.clear();
    logs.length = 0;

    workflows.set('wf-vuln', {
      id: 'wf-vuln',
      code: 'DEFAULT_VULN_EXCEPTION_WORKFLOW',
      name: 'Vuln Exception Workflow',
      entityType: ApprovalEntityType.VULN_EXCEPTION,
      isActive: true,
      steps: [
        { step: 1, name: 'Security Lead Review', requiredRole: 'SECURITY_LEAD' },
        { step: 2, name: 'Admin Final Sign-Off', requiredRole: 'ADMIN' },
      ],
    });

    eventEmitter = new EventEmitter2({ wildcard: true, delimiter: '.' });
    service = new ApprovalEngineService(mockPrisma as any, eventEmitter);
  });

  it('advances steps, enforces step roles, and emits final approval events', async () => {
    const emittedEvents: Array<{ name: string; payload: any }> = [];
    eventEmitter.onAny((event, value) => {
      emittedEvents.push({ name: String(event), payload: value });
    });

    const created = await service.createRequest(
      {
        entityType: ApprovalEntityType.VULN_EXCEPTION,
        entityId: 'vuln-99',
        title: 'Accept legacy cipher risk on internal host',
      },
      'u-pentester',
    );

    expect(created.status).toBe(ApprovalStatus.PENDING);
    expect(created.currentStep).toBe(1);
    expect(created.totalSteps).toBe(2);

    // Developer cannot approve step 1 (requires SECURITY_LEAD)
    await expect(
      service.approveStep(created.id, {
        id: 'u-dev',
        email: 'dev@secops.local',
        fullName: 'Dev',
        roles: ['DEVELOPER'],
        permissions: ['approvals:decide'],
        totpEnabled: false,
        isPrivileged: false,
      }),
    ).rejects.toThrow(ForbiddenException);

    // Security Lead approves step 1 -> advances to step 2, still PENDING
    const afterStep1 = await service.approveStep(
      created.id,
      {
        id: 'u-seclead',
        email: 'seclead@secops.local',
        fullName: 'SecLead',
        roles: ['SECURITY_LEAD'],
        permissions: ['approvals:decide'],
        totpEnabled: true,
        isPrivileged: true,
      },
      'Compensating network segmentation verified',
    );

    expect(afterStep1.status).toBe(ApprovalStatus.PENDING);
    expect(afterStep1.currentStep).toBe(2);
    expect(emittedEvents.some((e) => e.name === ApprovalEvents.STEP_APPROVED)).toBe(true);
    expect(emittedEvents.some((e) => e.name === ApprovalEvents.REQUEST_APPROVED)).toBe(false);

    // Admin approves final step 2 -> status becomes APPROVED and emits final events!
    const afterStep2 = await service.approveStep(
      created.id,
      {
        id: 'u-admin',
        email: 'admin@secops.local',
        fullName: 'Admin',
        roles: ['ADMIN'],
        permissions: ['approvals:decide'],
        totpEnabled: true,
        isPrivileged: true,
      },
      'Final risk acceptance granted',
    );

    expect(afterStep2.status).toBe(ApprovalStatus.APPROVED);
    expect(afterStep2.decidedAt).not.toBeNull();
    expect(emittedEvents.some((e) => e.name === ApprovalEvents.REQUEST_APPROVED)).toBe(true);
    expect(emittedEvents.some((e) => e.name === ApprovalEvents.VULN_EXCEPTION_APPROVED)).toBe(
      true,
    );
    await expect(
      service.isEntityApproved(ApprovalEntityType.VULN_EXCEPTION, 'vuln-99'),
    ).resolves.toBe(true);
  });

  it('transitions to REJECTED and emits rejection events on step rejection', async () => {
    const rejectedSpy = jest.fn();
    eventEmitter.on(ApprovalEvents.VULN_EXCEPTION_REJECTED, rejectedSpy);

    const req = await service.createRequest(
      {
        entityType: ApprovalEntityType.VULN_EXCEPTION,
        entityId: 'vuln-100',
      },
      'u-dev',
    );

    const rejected = await service.rejectStep(
      req.id,
      {
        id: 'u-seclead',
        email: 'seclead@secops.local',
        fullName: 'SecLead',
        roles: ['SECURITY_LEAD'],
        permissions: ['approvals:decide'],
        totpEnabled: false,
        isPrivileged: true,
      },
      'Critical external exposure must be patched immediately',
    );

    expect(rejected.status).toBe(ApprovalStatus.REJECTED);
    expect(rejectedSpy).toHaveBeenCalledTimes(1);
  });
});
