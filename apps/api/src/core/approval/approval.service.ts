import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import {
  ApprovalAction,
  ApprovalEntityType,
  ApprovalStatus,
} from '@prisma/client';
import { AuthenticatedUser } from '../common/types/authenticated-user.interface';
import { PrismaService } from '../database/prisma.service';
import {
  ApprovalDecisionEventPayload,
  ApprovalEvents,
} from './approval.events';
import {
  CreateApprovalRequestDto,
  UpsertApprovalWorkflowDto,
  WorkflowStepItemDto,
} from './dto/approval.dto';

@Injectable()
export class ApprovalEngineService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  private parseSteps(rawSteps: unknown): WorkflowStepItemDto[] {
    if (!Array.isArray(rawSteps) || rawSteps.length === 0) {
      return [{ step: 1, name: 'Default Approval', requiredRole: 'ADMIN' }];
    }
    return [...(rawSteps as WorkflowStepItemDto[])].sort((a, b) => a.step - b.step);
  }

  async createRequest(dto: CreateApprovalRequestDto, requesterId: string) {
    const workflow = dto.workflowCode
      ? await this.prisma.approvalWorkflow.findFirst({
          where: { code: dto.workflowCode, isActive: true, deletedAt: null },
        })
      : await this.prisma.approvalWorkflow.findFirst({
          where: {
            entityType: dto.entityType,
            isActive: true,
            deletedAt: null,
          },
          orderBy: { createdAt: 'asc' },
        });

    if (!workflow) {
      throw new NotFoundException(
        `No active approval workflow configured for entityType=${dto.entityType}`,
      );
    }

    const steps = this.parseSteps(workflow.steps);
    const totalSteps = steps.length;

    const request = await this.prisma.approvalRequest.create({
      data: {
        workflowId: workflow.id,
        entityType: dto.entityType,
        entityId: dto.entityId,
        title: dto.title ?? `${dto.entityType} Approval Request`,
        summary: dto.summary ?? null,
        currentStep: 1,
        totalSteps,
        status: ApprovalStatus.PENDING,
        requesterId,
        context: dto.context ?? {},
        logs: {
          create: {
            step: 1,
            actorId: requesterId,
            action: ApprovalAction.SUBMIT,
            comment: dto.summary ?? 'Submitted for approval',
          },
        },
      },
      include: {
        workflow: true,
        requester: { select: { id: true, email: true, fullName: true } },
        logs: {
          orderBy: { createdAt: 'asc' },
          include: { actor: { select: { id: true, email: true, fullName: true } } },
        },
      },
    });

    const payload: ApprovalDecisionEventPayload = {
      requestId: request.id,
      workflowId: request.workflowId,
      entityType: request.entityType,
      entityId: request.entityId,
      status: request.status,
      currentStep: request.currentStep,
      totalSteps: request.totalSteps,
      requesterId: request.requesterId,
      actorId: requesterId,
      comment: dto.summary ?? null,
      context: (request.context as Record<string, any>) ?? null,
    };

    await this.eventEmitter.emitAsync(ApprovalEvents.REQUEST_CREATED, payload);
    return request;
  }

  private assertActorAuthorizedForStep(
    stepConfig: WorkflowStepItemDto | undefined,
    actor: AuthenticatedUser,
  ): void {
    if (actor.roles.includes('ADMIN')) {
      return;
    }

    if (stepConfig?.approverUserId && stepConfig.approverUserId !== actor.id) {
      throw new ForbiddenException(
        `Step ${stepConfig.step} (${stepConfig.name}) can only be decided by user ${stepConfig.approverUserId}`,
      );
    }

    if (stepConfig?.requiredRole && !actor.roles.includes(stepConfig.requiredRole)) {
      throw new ForbiddenException(
        `Step ${stepConfig.step} (${stepConfig.name}) requires role ${stepConfig.requiredRole}`,
      );
    }
  }

  async approveStep(requestId: string, actor: AuthenticatedUser, comment?: string) {
    const request = await this.prisma.approvalRequest.findFirst({
      where: { id: requestId, deletedAt: null },
      include: { workflow: true },
    });

    if (!request) {
      throw new NotFoundException(`Approval request ${requestId} not found`);
    }

    if (request.status !== ApprovalStatus.PENDING) {
      throw new BadRequestException(
        `Approval request is already in terminal status ${request.status}`,
      );
    }

    const steps = this.parseSteps(request.workflow.steps);
    const activeStepDef =
      steps.find((s) => s.step === request.currentStep) ?? steps[request.currentStep - 1];

    this.assertActorAuthorizedForStep(activeStepDef, actor);

    const isFinalStep = request.currentStep >= request.totalSteps;
    const decidedAt = isFinalStep ? new Date() : null;
    const nextStatus = isFinalStep ? ApprovalStatus.APPROVED : ApprovalStatus.PENDING;
    const nextStep = isFinalStep ? request.currentStep : request.currentStep + 1;

    const updated = await this.prisma.approvalRequest.update({
      where: { id: request.id },
      data: {
        currentStep: nextStep,
        status: nextStatus,
        decidedAt,
        logs: {
          create: {
            step: request.currentStep,
            actorId: actor.id,
            action: ApprovalAction.APPROVE,
            comment: comment ?? `Approved step ${request.currentStep}`,
          },
        },
      },
      include: {
        workflow: true,
        requester: { select: { id: true, email: true, fullName: true } },
        logs: {
          orderBy: { createdAt: 'asc' },
          include: { actor: { select: { id: true, email: true, fullName: true } } },
        },
      },
    });

    const eventPayload: ApprovalDecisionEventPayload = {
      requestId: updated.id,
      workflowId: updated.workflowId,
      entityType: updated.entityType,
      entityId: updated.entityId,
      status: updated.status,
      currentStep: updated.currentStep,
      totalSteps: updated.totalSteps,
      requesterId: updated.requesterId,
      actorId: actor.id,
      comment: comment ?? null,
      context: (updated.context as Record<string, any>) ?? null,
      decidedAt: updated.decidedAt,
    };

    if (isFinalStep) {
      await this.eventEmitter.emitAsync(ApprovalEvents.REQUEST_APPROVED, eventPayload);
      await this.eventEmitter.emitAsync(
        `approval.${updated.entityType.toLowerCase()}.approved`,
        eventPayload,
      );
    } else {
      await this.eventEmitter.emitAsync(ApprovalEvents.STEP_APPROVED, eventPayload);
    }

    return updated;
  }

  async rejectStep(requestId: string, actor: AuthenticatedUser, comment: string) {
    const request = await this.prisma.approvalRequest.findFirst({
      where: { id: requestId, deletedAt: null },
      include: { workflow: true },
    });

    if (!request) {
      throw new NotFoundException(`Approval request ${requestId} not found`);
    }

    if (request.status !== ApprovalStatus.PENDING) {
      throw new BadRequestException(
        `Approval request is already in terminal status ${request.status}`,
      );
    }

    const steps = this.parseSteps(request.workflow.steps);
    const activeStepDef =
      steps.find((s) => s.step === request.currentStep) ?? steps[request.currentStep - 1];

    this.assertActorAuthorizedForStep(activeStepDef, actor);

    const decidedAt = new Date();
    const updated = await this.prisma.approvalRequest.update({
      where: { id: request.id },
      data: {
        status: ApprovalStatus.REJECTED,
        decidedAt,
        logs: {
          create: {
            step: request.currentStep,
            actorId: actor.id,
            action: ApprovalAction.REJECT,
            comment,
          },
        },
      },
      include: {
        workflow: true,
        requester: { select: { id: true, email: true, fullName: true } },
        logs: {
          orderBy: { createdAt: 'asc' },
          include: { actor: { select: { id: true, email: true, fullName: true } } },
        },
      },
    });

    const eventPayload: ApprovalDecisionEventPayload = {
      requestId: updated.id,
      workflowId: updated.workflowId,
      entityType: updated.entityType,
      entityId: updated.entityId,
      status: updated.status,
      currentStep: updated.currentStep,
      totalSteps: updated.totalSteps,
      requesterId: updated.requesterId,
      actorId: actor.id,
      comment,
      context: (updated.context as Record<string, any>) ?? null,
      decidedAt: updated.decidedAt,
    };

    await this.eventEmitter.emitAsync(ApprovalEvents.REQUEST_REJECTED, eventPayload);
    await this.eventEmitter.emitAsync(
      `approval.${updated.entityType.toLowerCase()}.rejected`,
      eventPayload,
    );

    return updated;
  }

  async isEntityApproved(entityType: ApprovalEntityType, entityId: string): Promise<boolean> {
    const approved = await this.prisma.approvalRequest.findFirst({
      where: {
        entityType,
        entityId,
        status: ApprovalStatus.APPROVED,
        deletedAt: null,
      },
      orderBy: { decidedAt: 'desc' },
    });
    return Boolean(approved);
  }

  async getRequestById(requestId: string) {
    const request = await this.prisma.approvalRequest.findFirst({
      where: { id: requestId, deletedAt: null },
      include: {
        workflow: true,
        requester: { select: { id: true, email: true, fullName: true } },
        logs: {
          where: { deletedAt: null },
          orderBy: { createdAt: 'asc' },
          include: { actor: { select: { id: true, email: true, fullName: true } } },
        },
      },
    });

    if (!request) {
      throw new NotFoundException(`Approval request ${requestId} not found`);
    }

    return request;
  }

  async listRequests(filters?: {
    status?: ApprovalStatus;
    entityType?: ApprovalEntityType;
    entityId?: string;
    requesterId?: string;
  }) {
    return this.prisma.approvalRequest.findMany({
      where: {
        deletedAt: null,
        ...(filters?.status ? { status: filters.status } : {}),
        ...(filters?.entityType ? { entityType: filters.entityType } : {}),
        ...(filters?.entityId ? { entityId: filters.entityId } : {}),
        ...(filters?.requesterId ? { requesterId: filters.requesterId } : {}),
      },
      include: {
        workflow: true,
        requester: { select: { id: true, email: true, fullName: true } },
        logs: {
          where: { deletedAt: null },
          orderBy: { createdAt: 'asc' },
          include: { actor: { select: { id: true, email: true, fullName: true } } },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async listWorkflows() {
    return this.prisma.approvalWorkflow.findMany({
      where: { deletedAt: null },
      orderBy: { entityType: 'asc' },
    });
  }

  async upsertWorkflow(dto: UpsertApprovalWorkflowDto) {
    return this.prisma.approvalWorkflow.upsert({
      where: { code: dto.code },
      update: {
        name: dto.name,
        entityType: dto.entityType,
        description: dto.description ?? null,
        steps: dto.steps as any,
        isActive: true,
        deletedAt: null,
      },
      create: {
        code: dto.code,
        name: dto.name,
        entityType: dto.entityType,
        description: dto.description ?? null,
        steps: dto.steps as any,
        isActive: true,
      },
    });
  }
}
