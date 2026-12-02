import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import {
  AccessLevel,
  ApprovalEntityType,
  ApprovalStatus,
  CandidateStage,
  DepartmentMemberRole,
  DocumentCategory,
  DocumentStatus,
  EmploymentType,
  JobStatus,
  NotificationType,
  OfferStatus,
  Prisma,
  RequisitionStatus,
} from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { randomUUID } from 'crypto';
import {
  ApprovalDecisionEventPayload,
  ApprovalEngineService,
  ApprovalEvents,
  AuthenticatedUser,
  GiteaBridgeService,
  PrismaService,
  RbacService,
  StorageService,
} from '../../core';
import { AtsService } from '../ats/ats.service';
import { DmsService } from '../dms/dms.service';
import {
  CreateRequisitionDto,
  ListPeopleOffersQueryDto,
  ListRequisitionsQueryDto,
  PeopleCreateCandidateDto,
  PeopleCreateDmsDocDto,
  PeopleCreateDmsFolderDto,
  PeopleCreateJobDto,
  PeopleCreateOfferDto,
  PeopleGrantDmsAclDto,
  PeopleListCandidatesQueryDto,
  PeopleListDmsDocsQueryDto,
  PeopleOnboardCandidateDto,
  PeoplePublishDmsDocDto,
  PeopleScheduleInterviewDto,
  PeopleSubmitScorecardDto,
  PeopleUpdateStageDto,
  PeopleUploadDmsVersionDto,
  PublishRequisitionJobDto,
  SyncHandbookDto,
  UpdateRequisitionDto,
} from './dto/people.dto';

const KANBAN_7_STAGES: CandidateStage[] = [
  CandidateStage.APPLIED,
  CandidateStage.SCREENING,
  CandidateStage.INTERVIEW,
  CandidateStage.OFFER_PENDING,
  CandidateStage.OFFERED,
  CandidateStage.HIRED,
  CandidateStage.REJECTED,
];

@Injectable()
export class PeopleService {
  private readonly logger = new Logger(PeopleService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storageService: StorageService,
    private readonly rbacService: RbacService,
    private readonly approvalService: ApprovalEngineService,
    private readonly giteaBridge: GiteaBridgeService,
    private readonly atsService: AtsService,
    private readonly dmsService: DmsService,
  ) {}

  // ==========================================================================
  // 0. REFERENCE DIRECTORY FOR PEOPLE-OPS UI
  // ==========================================================================

  async getReferenceData() {
    const [departments, roles, users] = await Promise.all([
      this.prisma.department.findMany({
        where: { deletedAt: null, isActive: true },
        select: {
          id: true,
          code: true,
          name: true,
          slug: true,
          workspacePath: true,
          giteaOrgName: true,
          headUserId: true,
        },
        orderBy: { code: 'asc' },
      }),
      this.prisma.role.findMany({
        where: { deletedAt: null },
        select: {
          id: true,
          name: true,
          displayName: true,
          defaultDepartmentCode: true,
          isPrivileged: true,
        },
        orderBy: { name: 'asc' },
      }),
      this.prisma.user.findMany({
        where: { deletedAt: null, isActive: true },
        select: {
          id: true,
          employeeCode: true,
          email: true,
          fullName: true,
          department: true,
          primaryDepartmentId: true,
          jobTitle: true,
          giteaUsername: true,
        },
        orderBy: { fullName: 'asc' },
      }),
    ]);

    return { departments, roles, users };
  }

  private sanitizeSlug(input: string): string {
    return (
      input
        .replace(/[^a-zA-Z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 48) || 'item'
    );
  }

  private defaultRoleNameForDepartment(deptCode: string): string {
    switch (deptCode.toUpperCase()) {
      case 'CYBER-SEC':
        return 'PENTESTER';
      case 'ENG-PROD':
        return 'DEVELOPER';
      case 'INFRA-SRE':
        return 'INFRA_LEAD';
      case 'QA-REL':
        return 'QA_LEAD';
      case 'PEOPLE-OPS':
        return 'HR';
      case 'EXEC-GRC':
        return 'EXEC_AUDITOR';
      default:
        return 'DEVELOPER';
    }
  }

  // ==========================================================================
  // 1. HEADCOUNT REQUISITIONS (/ws/people/requisitions)
  // ==========================================================================

  private async generateRequisitionCode(deptCode: string): Promise<string> {
    const year = new Date().getFullYear();
    const shortDept =
      deptCode
        .split('-')[0]
        ?.replace(/[^A-Z0-9]/gi, '')
        .toUpperCase()
        .slice(0, 4) || 'GEN';

    const count = await this.prisma.jobRequisition.count();
    for (let i = 1; i <= 20; i++) {
      const seq = String(count + i).padStart(2, '0');
      const code = `REQ-${year}-${shortDept}-${seq}`;
      const exists = await this.prisma.jobRequisition.findUnique({ where: { code } });
      if (!exists) return code;
    }
    return `REQ-${year}-${shortDept}-${randomUUID().slice(0, 4).toUpperCase()}`;
  }

  async listRequisitions(query: ListRequisitionsQueryDto = {}) {
    const where: Prisma.JobRequisitionWhereInput = {
      deletedAt: null,
      ...(query.status ? { status: query.status } : {}),
      ...(query.department
        ? {
            OR: [
              { departmentId: query.department },
              { department: { code: { equals: query.department, mode: 'insensitive' } } },
              { department: { name: { contains: query.department, mode: 'insensitive' } } },
            ],
          }
        : {}),
      ...(query.search?.trim()
        ? {
            OR: [
              { code: { contains: query.search.trim(), mode: 'insensitive' } },
              { title: { contains: query.search.trim(), mode: 'insensitive' } },
              { justification: { contains: query.search.trim(), mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const items = await this.prisma.jobRequisition.findMany({
      where,
      include: {
        department: {
          select: {
            id: true,
            code: true,
            name: true,
            giteaOrgName: true,
            workspacePath: true,
            headUserId: true,
          },
        },
        targetRole: {
          select: { id: true, name: true, displayName: true },
        },
        requestedBy: {
          select: { id: true, email: true, fullName: true, jobTitle: true },
        },
        approvedBy: {
          select: { id: true, email: true, fullName: true, jobTitle: true },
        },
        jobs: {
          where: { deletedAt: null },
          select: {
            id: true,
            code: true,
            title: true,
            status: true,
            publishedAt: true,
            _count: { select: { candidates: { where: { deletedAt: null } } } },
          },
          orderBy: { createdAt: 'desc' },
        },
        _count: {
          select: {
            jobs: { where: { deletedAt: null } },
            candidates: { where: { deletedAt: null } },
          },
        },
      },
      orderBy: [{ createdAt: 'desc' }],
    });

    const summary = {
      total: items.length,
      draft: items.filter((r) => r.status === RequisitionStatus.DRAFT).length,
      open: items.filter((r) => r.status === RequisitionStatus.OPEN).length,
      approved: items.filter((r) => r.status === RequisitionStatus.APPROVED).length,
      filled: items.filter((r) => r.status === RequisitionStatus.FILLED).length,
      totalHeadcount: items.reduce((acc, r) => acc + r.headcount, 0),
      totalFilled: items.reduce((acc, r) => acc + r.filledCount, 0),
      totalBudgetMax: items.reduce((acc, r) => acc + (r.budgetMax ?? 0) * r.headcount, 0),
    };

    return { items, summary };
  }

  async createRequisition(dto: CreateRequisitionDto, actor: AuthenticatedUser) {
    if (
      dto.budgetMin != null &&
      dto.budgetMax != null &&
      Number(dto.budgetMin) > Number(dto.budgetMax)
    ) {
      throw new BadRequestException('budgetMin cannot exceed budgetMax');
    }

    let dept = null as Awaited<ReturnType<typeof this.prisma.department.findFirst>>;
    if (dto.departmentId) {
      dept = await this.prisma.department.findFirst({
        where: { id: dto.departmentId, deletedAt: null },
      });
    } else if (dto.departmentCode) {
      dept = await this.prisma.department.findFirst({
        where: { code: dto.departmentCode.trim().toUpperCase(), deletedAt: null },
      });
    } else {
      dept = await this.prisma.department.findFirst({
        where: { code: 'ENG-PROD', deletedAt: null },
      });
    }

    if (!dept) {
      throw new NotFoundException(
        `Target department "${dto.departmentCode || dto.departmentId}" not found`,
      );
    }

    let targetRoleId: string | null = null;
    if (dto.targetRoleId) {
      const role = await this.prisma.role.findFirst({
        where: { id: dto.targetRoleId, deletedAt: null },
      });
      if (!role) throw new NotFoundException(`Target role ${dto.targetRoleId} not found`);
      targetRoleId = role.id;
    } else if (dto.targetRoleName) {
      const role = await this.prisma.role.findFirst({
        where: { name: dto.targetRoleName.trim().toUpperCase(), deletedAt: null },
      });
      if (!role) throw new NotFoundException(`Target role "${dto.targetRoleName}" not found`);
      targetRoleId = role.id;
    } else {
      const fallbackRole = await this.prisma.role.findFirst({
        where: { name: this.defaultRoleNameForDepartment(dept.code), deletedAt: null },
      });
      targetRoleId = fallbackRole?.id ?? null;
    }

    let code = dto.code?.trim().toUpperCase();
    if (code) {
      const existing = await this.prisma.jobRequisition.findUnique({ where: { code } });
      if (existing) {
        throw new ConflictException(`Requisition code "${code}" already exists`);
      }
    } else {
      code = await this.generateRequisitionCode(dept.code);
    }

    const status = dto.status ?? RequisitionStatus.OPEN;
    const created = await this.prisma.jobRequisition.create({
      data: {
        code,
        title: dto.title.trim(),
        departmentId: dept.id,
        targetRoleId,
        requestedById: actor.id,
        approvedById: status === RequisitionStatus.APPROVED ? actor.id : null,
        employmentType: dto.employmentType ?? EmploymentType.FULL_TIME,
        headcount: dto.headcount ?? 1,
        budgetMin: dto.budgetMin ?? null,
        budgetMax: dto.budgetMax ?? null,
        currency: dto.currency?.trim().toUpperCase() || 'USD',
        priority: dto.priority?.trim().toUpperCase() || 'HIGH',
        status,
        justification: dto.justification?.trim() ?? null,
        targetStartDate: dto.targetStartDate ? new Date(dto.targetStartDate) : null,
      },
      include: {
        department: {
          select: { id: true, code: true, name: true, giteaOrgName: true, workspacePath: true },
        },
        targetRole: { select: { id: true, name: true, displayName: true } },
        requestedBy: { select: { id: true, email: true, fullName: true } },
        approvedBy: { select: { id: true, email: true, fullName: true } },
        jobs: { where: { deletedAt: null } },
      },
    });

    return created;
  }

  async updateRequisition(id: string, dto: UpdateRequisitionDto, actor: AuthenticatedUser) {
    const existing = await this.prisma.jobRequisition.findFirst({
      where: { id, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException(`Requisition ${id} not found`);
    }

    const nextMin = dto.budgetMin !== undefined ? dto.budgetMin : existing.budgetMin;
    const nextMax = dto.budgetMax !== undefined ? dto.budgetMax : existing.budgetMax;
    if (nextMin != null && nextMax != null && Number(nextMin) > Number(nextMax)) {
      throw new BadRequestException('budgetMin cannot exceed budgetMax');
    }

    const stampApprovedBy =
      dto.status === RequisitionStatus.APPROVED && !existing.approvedById
        ? actor.id
        : existing.approvedById;

    return this.prisma.jobRequisition.update({
      where: { id },
      data: {
        ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
        ...(dto.departmentId !== undefined ? { departmentId: dto.departmentId } : {}),
        ...(dto.targetRoleId !== undefined ? { targetRoleId: dto.targetRoleId || null } : {}),
        ...(dto.employmentType !== undefined ? { employmentType: dto.employmentType } : {}),
        ...(dto.headcount !== undefined ? { headcount: dto.headcount } : {}),
        ...(dto.filledCount !== undefined ? { filledCount: dto.filledCount } : {}),
        ...(dto.budgetMin !== undefined ? { budgetMin: dto.budgetMin } : {}),
        ...(dto.budgetMax !== undefined ? { budgetMax: dto.budgetMax } : {}),
        ...(dto.currency !== undefined ? { currency: dto.currency.trim().toUpperCase() } : {}),
        ...(dto.priority !== undefined ? { priority: dto.priority.trim().toUpperCase() } : {}),
        ...(dto.status !== undefined ? { status: dto.status } : {}),
        ...(dto.justification !== undefined ? { justification: dto.justification } : {}),
        ...(dto.targetStartDate !== undefined
          ? { targetStartDate: dto.targetStartDate ? new Date(dto.targetStartDate) : null }
          : {}),
        approvedById: stampApprovedBy,
      },
      include: {
        department: {
          select: { id: true, code: true, name: true, giteaOrgName: true, workspacePath: true },
        },
        targetRole: { select: { id: true, name: true, displayName: true } },
        requestedBy: { select: { id: true, email: true, fullName: true } },
        approvedBy: { select: { id: true, email: true, fullName: true } },
        jobs: { where: { deletedAt: null } },
      },
    });
  }

  async approveRequisition(id: string, actor: AuthenticatedUser) {
    const existing = await this.prisma.jobRequisition.findFirst({
      where: { id, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException(`Requisition ${id} not found`);
    }

    if (existing.status === RequisitionStatus.CANCELLED) {
      throw new BadRequestException('Cannot approve a cancelled requisition');
    }

    return this.prisma.jobRequisition.update({
      where: { id },
      data: {
        status:
          existing.status === RequisitionStatus.FILLED
            ? RequisitionStatus.FILLED
            : RequisitionStatus.APPROVED,
        approvedById: actor.id,
      },
      include: {
        department: {
          select: { id: true, code: true, name: true, giteaOrgName: true, workspacePath: true },
        },
        targetRole: { select: { id: true, name: true, displayName: true } },
        requestedBy: { select: { id: true, email: true, fullName: true } },
        approvedBy: { select: { id: true, email: true, fullName: true } },
        jobs: { where: { deletedAt: null } },
      },
    });
  }

  async publishJobFromRequisition(
    id: string,
    dto: PublishRequisitionJobDto = {},
    actor: AuthenticatedUser,
  ) {
    const req = await this.prisma.jobRequisition.findFirst({
      where: { id, deletedAt: null },
      include: {
        department: true,
        targetRole: true,
        jobs: { where: { deletedAt: null } },
      },
    });
    if (!req) {
      throw new NotFoundException(`Requisition ${id} not found`);
    }

    if (
      req.status !== RequisitionStatus.APPROVED &&
      req.status !== RequisitionStatus.FILLED
    ) {
      throw new BadRequestException(
        `Requisition ${req.code} must be APPROVED before publishing an ATS Job Opening (current status: ${req.status})`,
      );
    }

    const year = new Date().getFullYear();
    const shortDept =
      req.department.code
        .split('-')[0]
        ?.replace(/[^A-Z0-9]/gi, '')
        .toUpperCase()
        .slice(0, 6) || 'CORP';
    const suffix = randomUUID().slice(0, 4).toUpperCase();
    const jobCode = `JOB-${year}-${shortDept}-${suffix}`;

    const job = await this.prisma.atsJob.create({
      data: {
        code: jobCode,
        requisitionId: req.id,
        departmentId: req.departmentId,
        title: req.title,
        department: req.department.name,
        location: dto.location?.trim() || 'Hybrid / Remote',
        employmentType: req.employmentType,
        status: JobStatus.OPEN,
        description:
          dto.description?.trim() ||
          req.justification ||
          `Open headcount role for ${req.department.name} (${req.code}).`,
        requirements:
          dto.requirements?.trim() ||
          `Target Role: ${req.targetRole?.displayName ?? 'Specialist'} in ${req.department.code}.`,
        salaryMin: req.budgetMin,
        salaryMax: req.budgetMax,
        currency: req.currency,
        headcount: req.headcount,
        hiringManagerId: req.department.headUserId ?? req.requestedById,
        createdById: actor.id,
        publishedAt: new Date(),
      },
      include: {
        departmentRef: { select: { id: true, code: true, name: true } },
        hiringManager: { select: { id: true, email: true, fullName: true } },
        requisition: { select: { id: true, code: true, title: true, status: true } },
      },
    });

    return {
      job,
      requisitionId: req.id,
      requisitionCode: req.code,
    };
  }

  // ==========================================================================
  // 2. CANDIDATE KANBAN & ATS PIPELINE (/ws/people/ats)
  // ==========================================================================

  private normalizeKanbanStage(
    stage: CandidateStage,
    latestOffer?: {
      status: OfferStatus;
      approvalRequest?: { status: ApprovalStatus } | null;
    } | null,
  ): CandidateStage {
    if (stage === CandidateStage.HIRED || stage === CandidateStage.REJECTED) {
      return stage;
    }
    const offerApproved =
      latestOffer?.status === OfferStatus.APPROVED ||
      latestOffer?.status === OfferStatus.ACCEPTED ||
      latestOffer?.status === OfferStatus.SENT ||
      latestOffer?.approvalRequest?.status === ApprovalStatus.APPROVED;

    if (
      stage === CandidateStage.OFFER ||
      stage === CandidateStage.OFFER_PENDING ||
      stage === CandidateStage.OFFERED
    ) {
      return offerApproved ? CandidateStage.OFFERED : CandidateStage.OFFER_PENDING;
    }
    return stage;
  }

  async listAtsJobs() {
    return this.prisma.atsJob.findMany({
      where: { deletedAt: null },
      include: {
        departmentRef: { select: { id: true, code: true, name: true, giteaOrgName: true } },
        requisition: { select: { id: true, code: true, title: true, status: true } },
        hiringManager: { select: { id: true, email: true, fullName: true } },
        _count: { select: { candidates: { where: { deletedAt: null } } } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createAtsJob(dto: PeopleCreateJobDto, actor: AuthenticatedUser) {
    const created = await this.atsService.createJob(
      {
        code: dto.code,
        title: dto.title,
        department: dto.department,
        location: dto.location,
        employmentType: dto.employmentType,
        status: dto.status ?? JobStatus.OPEN,
        description: dto.description,
        requirements: dto.requirements,
        salaryMin: dto.salaryMin,
        salaryMax: dto.salaryMax,
        currency: dto.currency,
        headcount: dto.headcount,
        hiringManagerId: dto.hiringManagerId,
      },
      actor,
    );

    if (dto.requisitionId || dto.departmentId) {
      await this.prisma.atsJob.update({
        where: { id: created.id },
        data: {
          ...(dto.requisitionId ? { requisitionId: dto.requisitionId } : {}),
          ...(dto.departmentId ? { departmentId: dto.departmentId } : {}),
        },
      });
    }

    return created;
  }

  async listCandidates(query: PeopleListCandidatesQueryDto = {}) {
    const where: Prisma.AtsCandidateWhereInput = {
      deletedAt: null,
      ...(query.jobId ? { jobId: query.jobId } : {}),
      ...(query.stage ? { stage: query.stage } : {}),
      ...(query.search?.trim()
        ? {
            OR: [
              { fullName: { contains: query.search.trim(), mode: 'insensitive' } },
              { email: { contains: query.search.trim(), mode: 'insensitive' } },
              { source: { contains: query.search.trim(), mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const rawCandidates = await this.prisma.atsCandidate.findMany({
      where,
      include: {
        job: {
          select: {
            id: true,
            code: true,
            title: true,
            department: true,
            departmentId: true,
            requisitionId: true,
            status: true,
            currency: true,
            salaryMin: true,
            salaryMax: true,
          },
        },
        targetDepartment: {
          select: { id: true, code: true, name: true, giteaOrgName: true },
        },
        requisition: {
          select: { id: true, code: true, title: true, status: true },
        },
        assignedRecruiter: { select: { id: true, email: true, fullName: true } },
        onboardedUser: {
          select: {
            id: true,
            employeeCode: true,
            email: true,
            fullName: true,
            giteaUsername: true,
          },
        },
        scorecards: {
          where: { deletedAt: null },
          select: { overallScore: true, recommendation: true },
        },
        offers: {
          where: { deletedAt: null },
          orderBy: { createdAt: 'desc' },
          take: 1,
          include: {
            offeredRole: { select: { id: true, name: true, displayName: true } },
            targetDepartment: { select: { id: true, code: true, name: true } },
            approvalRequest: {
              select: { id: true, status: true, currentStep: true, totalSteps: true },
            },
          },
        },
        _count: {
          select: {
            interviews: { where: { deletedAt: null } },
            scorecards: { where: { deletedAt: null } },
          },
        },
      },
      orderBy: [{ stageOrder: 'asc' }, { createdAt: 'desc' }],
    });

    const reconciled: Array<
      (typeof rawCandidates)[number] & {
        averageScore: number | null;
        latestOffer: (typeof rawCandidates)[number]['offers'][number] | null;
      }
    > = [];
    for (const c of rawCandidates) {
      const latestOffer = c.offers[0] ?? null;
      if (
        latestOffer &&
        latestOffer.status === OfferStatus.PENDING_APPROVAL &&
        latestOffer.approvalRequest?.status === ApprovalStatus.APPROVED
      ) {
        latestOffer.status = OfferStatus.APPROVED;
        await this.prisma.atsOffer.update({
          where: { id: latestOffer.id },
          data: { status: OfferStatus.APPROVED },
        });
      }

      const normalizedStage = this.normalizeKanbanStage(c.stage, latestOffer);
      if (normalizedStage !== c.stage) {
        c.stage = normalizedStage;
        await this.prisma.atsCandidate.update({
          where: { id: c.id },
          data: { stage: normalizedStage },
        });
      }

      const averageScore =
        c.scorecards.length > 0
          ? Number(
              (
                c.scorecards.reduce((sum, s) => sum + s.overallScore, 0) / c.scorecards.length
              ).toFixed(2),
            )
          : null;

      reconciled.push({
        ...c,
        stage: normalizedStage,
        averageScore,
        latestOffer,
      });
    }

    return reconciled;
  }

  async createCandidate(dto: PeopleCreateCandidateDto, actor: AuthenticatedUser) {
    const job = await this.prisma.atsJob.findFirst({
      where: { id: dto.jobId, deletedAt: null },
    });
    if (!job) {
      throw new NotFoundException(`ATS Job ${dto.jobId} not found`);
    }

    let resumeBase64 = dto.resumeBase64;
    let resumeFileName = dto.resumeFileName;
    let resumeMimeType = dto.resumeMimeType;

    if (!resumeBase64 && dto.resumeMarkdown) {
      resumeBase64 = Buffer.from(dto.resumeMarkdown, 'utf8').toString('base64');
      resumeFileName =
        resumeFileName || `${this.sanitizeSlug(`${dto.firstName}_${dto.lastName}`)}_CV.md`;
      resumeMimeType = 'text/markdown';
    }

    const created = await this.atsService.createCandidate(
      {
        jobId: dto.jobId,
        firstName: dto.firstName,
        lastName: dto.lastName,
        email: dto.email,
        phone: dto.phone,
        linkedinUrl: dto.linkedinUrl,
        portfolioUrl: dto.portfolioUrl,
        source: dto.source ?? 'Direct',
        stage: dto.stage ?? CandidateStage.APPLIED,
        notes: dto.notes,
        resumeBase64,
        resumeFileName,
        resumeMimeType,
      },
      actor,
    );

    const targetDepartmentId = dto.targetDepartmentId || job.departmentId || null;
    const requisitionId = dto.requisitionId || job.requisitionId || null;

    if (targetDepartmentId || requisitionId) {
      await this.prisma.atsCandidate.update({
        where: { id: created.id },
        data: {
          ...(targetDepartmentId ? { targetDepartmentId } : {}),
          ...(requisitionId ? { requisitionId } : {}),
        },
      });
    }

    return this.getCandidateById(created.id);
  }

  async getCandidateById(id: string) {
    const detail = await this.atsService.getCandidateById(id);
    const latestOffer = detail.offers?.[0] ?? null;
    const normalizedStage = this.normalizeKanbanStage(detail.stage, latestOffer);

    if (normalizedStage !== detail.stage) {
      await this.prisma.atsCandidate.update({
        where: { id },
        data: { stage: normalizedStage },
      });
      detail.stage = normalizedStage;
    }

    const extra = await this.prisma.atsCandidate.findUnique({
      where: { id },
      select: {
        targetDepartmentId: true,
        requisitionId: true,
        giteaAccessGranted: true,
        targetDepartment: {
          select: { id: true, code: true, name: true, giteaOrgName: true },
        },
        requisition: {
          select: { id: true, code: true, title: true, status: true },
        },
      },
    });

    return {
      ...detail,
      ...extra,
    };
  }

  async updateCandidateStage(id: string, dto: PeopleUpdateStageDto) {
    const existing = await this.prisma.atsCandidate.findFirst({
      where: { id, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException(`Candidate ${id} not found`);
    }

    const targetStage =
      dto.stage === CandidateStage.OFFER ? CandidateStage.OFFER_PENDING : dto.stage;

    if (!KANBAN_7_STAGES.includes(targetStage)) {
      throw new BadRequestException(`Invalid Kanban stage: ${dto.stage}`);
    }

    return this.atsService.updateCandidateStage(id, {
      stage: targetStage,
      stageOrder: dto.stageOrder,
      notes: dto.notes,
    });
  }

  async scheduleInterview(
    candidateId: string,
    dto: PeopleScheduleInterviewDto,
    actor: AuthenticatedUser,
  ) {
    const interview = await this.atsService.scheduleInterview(candidateId, dto, actor);
    const candidate = await this.prisma.atsCandidate.findUnique({
      where: { id: candidateId },
      select: { stage: true },
    });
    if (
      candidate &&
      (candidate.stage === CandidateStage.APPLIED || candidate.stage === CandidateStage.SCREENING)
    ) {
      await this.prisma.atsCandidate.update({
        where: { id: candidateId },
        data: { stage: CandidateStage.INTERVIEW },
      });
    }
    return interview;
  }

  async listCandidateInterviews(candidateId: string) {
    return this.atsService.listCandidateInterviews(candidateId);
  }

  async submitScorecard(
    interviewId: string,
    dto: PeopleSubmitScorecardDto,
    actor: AuthenticatedUser,
  ) {
    return this.atsService.submitScorecard(interviewId, dto, actor);
  }

  async listCandidateScorecards(candidateId: string) {
    return this.atsService.listCandidateScorecards(candidateId);
  }

  async createOffer(
    candidateId: string,
    dto: PeopleCreateOfferDto,
    actor: AuthenticatedUser,
  ) {
    const candidate = await this.prisma.atsCandidate.findFirst({
      where: { id: candidateId, deletedAt: null },
      include: { job: true },
    });
    if (!candidate) {
      throw new NotFoundException(`Candidate ${candidateId} not found`);
    }
    if (candidate.onboardedUserId) {
      throw new BadRequestException('Candidate has already been onboarded');
    }

    let offeredRoleId: string | null = null;
    if (dto.offeredRoleId) {
      const role = await this.prisma.role.findFirst({
        where: { id: dto.offeredRoleId, deletedAt: null },
      });
      if (!role) throw new NotFoundException(`Role ${dto.offeredRoleId} not found`);
      offeredRoleId = role.id;
    } else if (dto.offeredRoleName) {
      const role = await this.prisma.role.findFirst({
        where: { name: dto.offeredRoleName.trim().toUpperCase(), deletedAt: null },
      });
      if (!role) throw new NotFoundException(`Role "${dto.offeredRoleName}" not found`);
      offeredRoleId = role.id;
    }

    const targetDepartmentId =
      dto.targetDepartmentId || candidate.targetDepartmentId || candidate.job.departmentId || null;

    const startDate = new Date(dto.startDate);
    if (Number.isNaN(startDate.getTime())) {
      throw new BadRequestException('Invalid offer startDate');
    }
    const currency = dto.currency?.trim().toUpperCase() || candidate.job.currency || 'USD';

    const initialOffer = await this.prisma.atsOffer.create({
      data: {
        candidateId: candidate.id,
        jobId: candidate.jobId,
        targetDepartmentId,
        offeredRoleId,
        title: dto.title.trim(),
        baseSalary: dto.baseSalary,
        currency,
        signingBonus: dto.signingBonus ?? null,
        equity: dto.equity ?? null,
        startDate,
        expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : null,
        terms: dto.terms ?? null,
        status: OfferStatus.PENDING_APPROVAL,
        createdById: actor.id,
      },
    });

    const approvalRequest = await this.approvalService.createRequest(
      {
        entityType: ApprovalEntityType.OFFER,
        entityId: initialOffer.id,
        title: `Offer Approval: ${candidate.fullName} — ${initialOffer.title}`,
        summary: `Compensation package ${currency} ${initialOffer.baseSalary.toLocaleString()} starting ${startDate
          .toISOString()
          .slice(0, 10)} for ${candidate.fullName}`,
        context: {
          offerId: initialOffer.id,
          candidateId: candidate.id,
          candidateName: candidate.fullName,
          candidateEmail: candidate.email,
          jobId: candidate.jobId,
          jobCode: candidate.job.code,
          jobTitle: candidate.job.title,
          department: candidate.job.department,
          targetDepartmentId,
          offeredRoleId,
          baseSalary: initialOffer.baseSalary,
          currency,
          signingBonus: initialOffer.signingBonus,
          equity: initialOffer.equity,
          startDate: startDate.toISOString(),
        },
      },
      actor.id,
    );

    const [updatedOffer] = await this.prisma.$transaction([
      this.prisma.atsOffer.update({
        where: { id: initialOffer.id },
        data: { approvalRequestId: approvalRequest.id },
        include: {
          candidate: { select: { id: true, fullName: true, email: true, stage: true } },
          job: { select: { id: true, code: true, title: true, department: true } },
          offeredRole: { select: { id: true, name: true, displayName: true } },
          targetDepartment: { select: { id: true, code: true, name: true } },
          approvalRequest: {
            include: {
              workflow: true,
              logs: {
                where: { deletedAt: null },
                orderBy: { createdAt: 'asc' },
                include: { actor: { select: { id: true, email: true, fullName: true } } },
              },
            },
          },
        },
      }),
      this.prisma.atsCandidate.update({
        where: { id: candidate.id },
        data: {
          stage: CandidateStage.OFFER_PENDING,
          ...(targetDepartmentId ? { targetDepartmentId } : {}),
        },
      }),
    ]);

    return {
      ...updatedOffer,
      candidate: {
        ...updatedOffer.candidate,
        stage: CandidateStage.OFFER_PENDING,
      },
    };
  }

  async listOffers(query: ListPeopleOffersQueryDto = {}) {
    return this.atsService.listOffers(query);
  }

  @OnEvent(ApprovalEvents.OFFER_APPROVED)
  async handleOfferApprovedStageTransition(
    payload: ApprovalDecisionEventPayload,
  ): Promise<void> {
    if (payload.entityType !== ApprovalEntityType.OFFER || !payload.entityId) {
      return;
    }

    const offer = await this.prisma.atsOffer.findFirst({
      where: { id: payload.entityId, deletedAt: null },
      include: { candidate: true },
    });
    if (!offer) return;

    if (
      offer.candidate &&
      !offer.candidate.onboardedUserId &&
      offer.candidate.stage !== CandidateStage.HIRED
    ) {
      await this.prisma.atsCandidate.update({
        where: { id: offer.candidateId },
        data: { stage: CandidateStage.OFFERED },
      });
    }
  }

  // ==========================================================================
  // 3. ATOMIC EMPLOYEE ONBOARDING (/ws/people/onboarding)
  // ==========================================================================

  async getOnboardingOverview() {
    // Reconcile any offers first by running listCandidates
    await this.listCandidates();

    const [unonboardedWithOffers, onboardedCandidates] = await Promise.all([
      this.prisma.atsCandidate.findMany({
        where: {
          deletedAt: null,
          onboardedUserId: null,
          offers: { some: { deletedAt: null } },
        },
        include: {
          job: {
            select: {
              id: true,
              code: true,
              title: true,
              department: true,
              departmentId: true,
              requisitionId: true,
            },
          },
          targetDepartment: {
            select: { id: true, code: true, name: true, giteaOrgName: true },
          },
          offers: {
            where: { deletedAt: null },
            orderBy: { createdAt: 'desc' },
            include: {
              offeredRole: { select: { id: true, name: true, displayName: true } },
              targetDepartment: { select: { id: true, code: true, name: true, giteaOrgName: true } },
              approvalRequest: {
                select: { id: true, status: true, currentStep: true, totalSteps: true, decidedAt: true },
              },
            },
          },
        },
        orderBy: { updatedAt: 'desc' },
      }),
      this.prisma.atsCandidate.findMany({
        where: {
          deletedAt: null,
          onboardedUserId: { not: null },
        },
        include: {
          job: { select: { id: true, code: true, title: true, department: true } },
          targetDepartment: {
            select: { id: true, code: true, name: true, giteaOrgName: true, workspacePath: true },
          },
          onboardedUser: {
            select: {
              id: true,
              employeeCode: true,
              email: true,
              fullName: true,
              department: true,
              primaryDepartmentId: true,
              jobTitle: true,
              giteaUsername: true,
              giteaUserId: true,
              isActive: true,
              createdAt: true,
              primaryDepartment: {
                select: { id: true, code: true, name: true, giteaOrgName: true, workspacePath: true },
              },
              userRoles: {
                where: { deletedAt: null },
                include: { role: { select: { id: true, name: true, displayName: true } } },
              },
              departmentMembers: {
                where: { deletedAt: null },
                include: {
                  department: { select: { id: true, code: true, name: true, giteaOrgName: true } },
                },
              },
            },
          },
          offers: {
            where: { deletedAt: null },
            orderBy: { createdAt: 'desc' },
            take: 1,
          },
          dmsDocuments: {
            where: { deletedAt: null },
            orderBy: { createdAt: 'desc' },
            select: {
              id: true,
              code: true,
              title: true,
              category: true,
              status: true,
              currentVersionLabel: true,
              folder: { select: { id: true, name: true, path: true } },
            },
          },
        },
        orderBy: { onboardedAt: 'desc' },
      }),
    ]);

    const readyCandidates = unonboardedWithOffers.filter((c) =>
      c.offers.some(
        (o) =>
          o.status === OfferStatus.APPROVED ||
          o.status === OfferStatus.ACCEPTED ||
          o.approvalRequest?.status === ApprovalStatus.APPROVED,
      ),
    );

    const pendingOfferCandidates = unonboardedWithOffers.filter(
      (c) => !readyCandidates.some((r) => r.id === c.id),
    );

    return {
      readyCandidates,
      pendingOfferCandidates,
      onboardedEmployees: onboardedCandidates,
      summary: {
        readyToOnboardCount: readyCandidates.length,
        pendingApprovalCount: pendingOfferCandidates.length,
        totalOnboardedCount: onboardedCandidates.length,
      },
    };
  }

  async onboardCandidate(
    candidateId: string,
    dto: PeopleOnboardCandidateDto = {},
    actor: AuthenticatedUser,
  ) {
    const candidate = await this.prisma.atsCandidate.findFirst({
      where: { id: candidateId, deletedAt: null },
      include: {
        job: {
          include: {
            requisition: true,
            departmentRef: true,
          },
        },
        targetDepartment: true,
        resumeFile: {
          include: {
            versions: {
              where: { deletedAt: null },
              orderBy: { versionNumber: 'desc' },
              take: 1,
            },
          },
        },
        ndaFile: {
          include: {
            versions: {
              where: { deletedAt: null },
              orderBy: { versionNumber: 'desc' },
              take: 1,
            },
          },
        },
        offers: {
          where: { deletedAt: null },
          orderBy: { createdAt: 'desc' },
          include: {
            approvalRequest: true,
            offeredRole: true,
            targetDepartment: true,
          },
        },
      },
    });

    if (!candidate) {
      throw new NotFoundException(`Candidate ${candidateId} not found`);
    }

    if (candidate.onboardedUserId) {
      throw new BadRequestException(
        `Candidate ${candidate.fullName} is already onboarded (userId=${candidate.onboardedUserId})`,
      );
    }

    const normalizedEmail = candidate.email.trim().toLowerCase();
    const existingEmailUser = await this.prisma.user.findFirst({
      where: { email: normalizedEmail, deletedAt: null },
    });
    if (existingEmailUser) {
      throw new ConflictException(`User with email "${normalizedEmail}" already exists`);
    }

    if (candidate.offers.length === 0) {
      throw new BadRequestException(
        'Cannot onboard candidate without an approved compensation offer',
      );
    }

    for (const o of candidate.offers) {
      if (
        o.status === OfferStatus.PENDING_APPROVAL &&
        o.approvalRequest?.status === ApprovalStatus.APPROVED
      ) {
        o.status = OfferStatus.APPROVED;
      } else if (
        o.status === OfferStatus.PENDING_APPROVAL &&
        o.approvalRequest?.status === ApprovalStatus.REJECTED
      ) {
        o.status = OfferStatus.REJECTED;
      }
    }

    const approvedOffer = candidate.offers.find(
      (o) => o.status === OfferStatus.APPROVED || o.status === OfferStatus.ACCEPTED,
    );

    if (!approvedOffer) {
      const latestStatus = candidate.offers[0]?.status ?? 'NONE';
      throw new BadRequestException(
        `Candidate cannot be onboarded until an offer is APPROVED (current offer status: ${latestStatus})`,
      );
    }

    // Resolve target Department
    let targetDept = null as Awaited<ReturnType<typeof this.prisma.department.findFirst>>;
    if (dto.departmentCode) {
      targetDept = await this.prisma.department.findFirst({
        where: { code: dto.departmentCode.trim().toUpperCase(), deletedAt: null },
      });
    } else if (dto.departmentId) {
      targetDept = await this.prisma.department.findFirst({
        where: { id: dto.departmentId, deletedAt: null },
      });
    } else if (approvedOffer.targetDepartmentId) {
      targetDept = await this.prisma.department.findFirst({
        where: { id: approvedOffer.targetDepartmentId, deletedAt: null },
      });
    } else if (candidate.targetDepartmentId) {
      targetDept = await this.prisma.department.findFirst({
        where: { id: candidate.targetDepartmentId, deletedAt: null },
      });
    } else if (candidate.job.departmentId) {
      targetDept = await this.prisma.department.findFirst({
        where: { id: candidate.job.departmentId, deletedAt: null },
      });
    } else {
      targetDept = await this.prisma.department.findFirst({
        where: {
          deletedAt: null,
          OR: [
            { name: { contains: candidate.job.department, mode: 'insensitive' } },
            { code: 'ENG-PROD' },
          ],
        },
      });
    }

    if (!targetDept) {
      throw new NotFoundException('Target corporate department could not be resolved');
    }

    // Resolve target RBAC Role
    let targetRole = null as Awaited<ReturnType<typeof this.prisma.role.findFirst>>;
    if (dto.roleName) {
      targetRole = await this.prisma.role.findFirst({
        where: { name: dto.roleName.trim().toUpperCase(), deletedAt: null },
      });
    } else if (dto.roleId) {
      targetRole = await this.prisma.role.findFirst({
        where: { id: dto.roleId, deletedAt: null },
      });
    } else if (approvedOffer.offeredRoleId) {
      targetRole = await this.prisma.role.findFirst({
        where: { id: approvedOffer.offeredRoleId, deletedAt: null },
      });
    } else if (candidate.job.requisition?.targetRoleId) {
      targetRole = await this.prisma.role.findFirst({
        where: { id: candidate.job.requisition.targetRoleId, deletedAt: null },
      });
    } else {
      targetRole = await this.prisma.role.findFirst({
        where: {
          name: this.defaultRoleNameForDepartment(targetDept.code),
          deletedAt: null,
        },
      });
    }

    if (!targetRole) {
      throw new NotFoundException('Target RBAC role could not be resolved');
    }

    // Ensure MinIO StoredFile artifacts for CV & Signed Offer/NDA
    const cvMarkdown = [
      `# Candidate Curriculum Vitae (CV Summary)`,
      ``,
      `- **Full Name:** ${candidate.fullName}`,
      `- **Email:** ${normalizedEmail}`,
      `- **Target Department:** ${targetDept.code} — ${targetDept.name}`,
      `- **Assigned Role:** ${targetRole.name} (${targetRole.displayName})`,
      `- **Job Opening:** ${candidate.job.title} (${candidate.job.code})`,
      ``,
      `## Screening & Technical Notes`,
      candidate.notes || 'Verified through PEOPLE-OPS technical hiring pipeline.',
    ].join('\n');

    let resumeFile = candidate.resumeFile;
    let resumeFileVersionId = candidate.resumeFile?.versions?.[0]?.id ?? null;

    if (!resumeFile) {
      const uploadedCv = await this.storageService.uploadBuffer(
        {
          fileName: `${this.sanitizeSlug(candidate.fullName)}_CV.md`,
          mimeType: 'text/markdown',
          buffer: Buffer.from(cvMarkdown, 'utf8'),
          module: 'ATS',
          entityType: 'CANDIDATE_RESUME',
          entityId: candidate.id,
          versionLabel: 'v1.0',
          changeNote: 'Archived candidate CV during atomic PEOPLE-OPS onboarding',
        },
        actor.id,
      );
      resumeFile = { ...uploadedCv.file, versions: [uploadedCv.version] };
      resumeFileVersionId = uploadedCv.version?.id ?? null;
    }

    const offerNdaMarkdown = [
      `# Signed Employment Offer & Non-Disclosure Agreement (NDA)`,
      ``,
      `- **Employee:** ${candidate.fullName} (<${normalizedEmail}>)`,
      `- **Department:** ${targetDept.code} (${targetDept.name})`,
      `- **Gitea Organization:** \`${targetDept.giteaOrgName}\``,
      `- **RBAC Role:** \`${targetRole.name}\``,
      `- **Position Title:** ${dto.jobTitle || approvedOffer.title || candidate.job.title}`,
      `- **Annual Base Salary:** ${approvedOffer.currency} ${approvedOffer.baseSalary.toLocaleString()}`,
      `- **Start Date:** ${approvedOffer.startDate.toISOString().slice(0, 10)}`,
      `- **Executed By:** ${actor.email} at ${new Date().toISOString()}`,
    ].join('\n');

    let ndaFile = candidate.ndaFile;
    let ndaFileVersionId = candidate.ndaFile?.versions?.[0]?.id ?? null;

    if (!ndaFile) {
      const uploadedNda = await this.storageService.uploadBuffer(
        {
          fileName: `${this.sanitizeSlug(candidate.fullName)}_Signed_Offer_NDA.md`,
          mimeType: 'text/markdown',
          buffer: Buffer.from(offerNdaMarkdown, 'utf8'),
          module: 'ATS',
          entityType: 'CANDIDATE_NDA',
          entityId: candidate.id,
          versionLabel: 'v1.0',
          changeNote: 'Generated signed Offer & NDA during atomic PEOPLE-OPS onboarding',
        },
        actor.id,
      );
      ndaFile = { ...uploadedNda.file, versions: [uploadedNda.version] };
      ndaFileVersionId = uploadedNda.version?.id ?? null;
    }

    const temporaryPassword = dto.temporaryPassword || 'WelcomeSecOps123!';
    const passwordHash = await bcrypt.hash(temporaryPassword, 10);
    const shortSuffix = randomUUID().slice(0, 6).toUpperCase();
    const year = new Date().getFullYear();
    const employeeCode = `EMP-${year}-${shortSuffix}`;
    const finalJobTitle =
      dto.jobTitle?.trim() || approvedOffer.title || candidate.job.title;

    const peopleOpsDept = await this.prisma.department.findFirst({
      where: { code: 'PEOPLE-OPS', deletedAt: null },
    });

    const txResult = await this.prisma.$transaction(async (tx) => {
      const now = new Date();

      // 1. Create User with primaryDepartmentId
      const newUser = await tx.user.create({
        data: {
          employeeCode,
          email: normalizedEmail,
          fullName: candidate.fullName,
          passwordHash,
          department: targetDept.name,
          primaryDepartmentId: targetDept.id,
          jobTitle: finalJobTitle,
          isActive: true,
          emailVerified: true,
        },
      });

      // 2. Create DepartmentMember binding
      await tx.departmentMember.create({
        data: {
          departmentId: targetDept.id,
          userId: newUser.id,
          memberRole: DepartmentMemberRole.MEMBER,
          isPrimary: true,
          title: finalJobTitle,
        },
      });

      // 3. Assign RBAC Role scoped to target Department
      await tx.userRole.create({
        data: {
          userId: newUser.id,
          roleId: targetRole.id,
          departmentId: targetDept.id,
          assignedById: actor.id,
        },
      });

      // 4. Update AtsCandidate -> HIRED & AtsOffer -> ACCEPTED
      const updatedCandidate = await tx.atsCandidate.update({
        where: { id: candidate.id },
        data: {
          stage: CandidateStage.HIRED,
          targetDepartmentId: targetDept.id,
          onboardedUserId: newUser.id,
          onboardedAt: now,
          resumeFileId: resumeFile!.id,
          ndaFileId: ndaFile!.id,
        },
      });

      const updatedOffer = await tx.atsOffer.update({
        where: { id: approvedOffer.id },
        data: {
          status: OfferStatus.ACCEPTED,
          targetDepartmentId: targetDept.id,
          respondedAt: now,
          offerLetterFileId: approvedOffer.offerLetterFileId ?? ndaFile!.id,
        },
      });

      // 5. Update linked JobRequisition filledCount if applicable
      const linkedReqId = candidate.requisitionId || candidate.job.requisitionId;
      if (linkedReqId) {
        const req = await tx.jobRequisition.findUnique({ where: { id: linkedReqId } });
        if (req) {
          const nextFilled = req.filledCount + 1;
          await tx.jobRequisition.update({
            where: { id: req.id },
            data: {
              filledCount: nextFilled,
              status:
                nextFilled >= req.headcount ? RequisitionStatus.FILLED : req.status,
            },
          });
        }
      }

      // 6. Archive CV & Signed Offer/NDA into Corporate DMS (/hr-onboarding)
      let hrFolder = await tx.dmsFolder.findFirst({
        where: {
          deletedAt: null,
          OR: [{ path: '/hr-onboarding' }, { slug: 'hr-onboarding', parentId: null }],
        },
      });

      if (!hrFolder) {
        hrFolder = await tx.dmsFolder.create({
          data: {
            name: 'HR & Onboarding',
            slug: 'hr-onboarding',
            path: '/hr-onboarding',
            department: 'People & Talent',
            departmentId: peopleOpsDept?.id ?? targetDept.id,
            isSystem: true,
            createdById: actor.id,
          },
        });
      }

      const cvDoc = await tx.dmsDocument.create({
        data: {
          folderId: hrFolder.id,
          departmentId: peopleOpsDept?.id ?? targetDept.id,
          code: `DOC-CV-${year}-${shortSuffix}`,
          title: `${candidate.fullName} — Curriculum Vitae (CV)`,
          description: `Archived CV record for onboarded employee ${candidate.fullName} (${normalizedEmail}).`,
          category: DocumentCategory.CV,
          mimeType: resumeFile!.mimeType,
          status: DocumentStatus.PUBLISHED,
          currentVersionLabel: 'v1.0',
          currentFileId: resumeFile!.id,
          tags: ['onboarding', 'cv', targetDept.code.toLowerCase()],
          ownerId: actor.id,
          candidateId: candidate.id,
          publishedAt: now,
          versions: {
            create: {
              fileId: resumeFile!.id,
              fileVersionId: resumeFileVersionId,
              versionNumber: 1,
              versionLabel: 'v1.0',
              changeLog: 'Archived candidate CV upon atomic onboarding',
              contentMarkdown: cvMarkdown,
              status: DocumentStatus.PUBLISHED,
              isOfficial: true,
              uploadedById: actor.id,
              publishedAt: now,
            },
          },
        },
        include: {
          folder: { select: { id: true, name: true, path: true } },
        },
      });

      const ndaDoc = await tx.dmsDocument.create({
        data: {
          folderId: hrFolder.id,
          departmentId: peopleOpsDept?.id ?? targetDept.id,
          code: `DOC-NDA-${year}-${shortSuffix}`,
          title: `${candidate.fullName} — Signed Offer & NDA`,
          description: `Executed compensation offer and confidentiality NDA for ${candidate.fullName} (${normalizedEmail}).`,
          category: DocumentCategory.NDA,
          mimeType: ndaFile!.mimeType,
          status: DocumentStatus.PUBLISHED,
          currentVersionLabel: 'v1.0',
          currentFileId: ndaFile!.id,
          tags: ['onboarding', 'nda', 'offer', targetDept.code.toLowerCase()],
          ownerId: actor.id,
          candidateId: candidate.id,
          publishedAt: now,
          versions: {
            create: {
              fileId: ndaFile!.id,
              fileVersionId: ndaFileVersionId,
              versionNumber: 1,
              versionLabel: 'v1.0',
              changeLog: 'Archived signed Offer & NDA upon atomic onboarding',
              contentMarkdown: offerNdaMarkdown,
              status: DocumentStatus.PUBLISHED,
              isOfficial: true,
              uploadedById: actor.id,
              publishedAt: now,
            },
          },
        },
        include: {
          folder: { select: { id: true, name: true, path: true } },
        },
      });

      // Grant Document ACLs to HR actor (ADMIN) and new employee (READ)
      for (const docId of [cvDoc.id, ndaDoc.id]) {
        await tx.resourceAcl.createMany({
          data: [
            {
              resourceType: 'DOCUMENT',
              resourceId: docId,
              userId: actor.id,
              departmentId: peopleOpsDept?.id ?? null,
              accessLevel: AccessLevel.ADMIN,
              grantedById: actor.id,
            },
            ...(newUser.id !== actor.id
              ? [
                  {
                    resourceType: 'DOCUMENT',
                    resourceId: docId,
                    userId: newUser.id,
                    departmentId: targetDept.id,
                    accessLevel: AccessLevel.READ,
                    grantedById: actor.id,
                  },
                ]
              : []),
          ],
          skipDuplicates: true,
        });
      }

      // 7. Create Onboarding Welcome Notification
      await tx.notification.create({
        data: {
          userId: newUser.id,
          departmentId: targetDept.id,
          type: NotificationType.ONBOARDING,
          severity: 'INFO',
          title: `Welcome to ${targetDept.code} (${targetDept.name})`,
          message: `Your account (${employeeCode}), RBAC role (${targetRole.name}), Gitea org (${targetDept.giteaOrgName}), and DMS onboarding records are active.`,
          linkUrl: targetDept.workspacePath,
        },
      });

      return { newUser, updatedCandidate, updatedOffer, cvDoc, ndaDoc };
    });

    // 8. Provision Gitea User & Grant Department Organization Access
    let giteaResult = {
      giteaUsername: null as string | null,
      giteaUserId: null as number | null,
      orgGranted: null as string | null,
      giteaAccessGranted: false,
      webUrl: this.giteaBridge.getBaseUrl(),
    };

    try {
      const provisioned = await this.giteaBridge.provisionUserAndGrantOrgAccess({
        userId: txResult.newUser.id,
        email: normalizedEmail,
        fullName: candidate.fullName,
        usernameHint: dto.giteaUsername,
        password: temporaryPassword,
        departmentCode: targetDept.code,
      });

      await this.prisma.atsCandidate.update({
        where: { id: candidate.id },
        data: { giteaAccessGranted: true },
      });

      giteaResult = {
        giteaUsername: provisioned.giteaUsername,
        giteaUserId: provisioned.giteaUserId,
        orgGranted: provisioned.orgGranted ?? targetDept.giteaOrgName,
        giteaAccessGranted: true,
        webUrl: `${this.giteaBridge.getBaseUrl()}/${provisioned.orgGranted ?? targetDept.giteaOrgName}`,
      };
    } catch (err) {
      this.logger.warn(
        `Gitea user provisioning warning for ${normalizedEmail}: ${(err as Error).message}`,
      );
    }

    let cvDownloadUrl: string | null = null;
    let ndaDownloadUrl: string | null = null;
    try {
      const [cvDl, ndaDl] = await Promise.all([
        this.storageService.getPresignedDownloadUrl(resumeFile!.id),
        this.storageService.getPresignedDownloadUrl(ndaFile!.id),
      ]);
      cvDownloadUrl = cvDl.downloadUrl;
      ndaDownloadUrl = ndaDl.downloadUrl;
    } catch {
      // Optional presigned URL enrichment
    }

    return {
      onboarded: true,
      user: {
        id: txResult.newUser.id,
        employeeCode: txResult.newUser.employeeCode,
        email: txResult.newUser.email,
        fullName: txResult.newUser.fullName,
        jobTitle: txResult.newUser.jobTitle,
        temporaryPassword,
        role: {
          id: targetRole.id,
          name: targetRole.name,
          displayName: targetRole.displayName,
        },
        department: {
          id: targetDept.id,
          code: targetDept.code,
          name: targetDept.name,
          workspacePath: targetDept.workspacePath,
          giteaOrgName: targetDept.giteaOrgName,
        },
      },
      gitea: giteaResult,
      candidate: {
        ...txResult.updatedCandidate,
        giteaAccessGranted: giteaResult.giteaAccessGranted,
      },
      offer: txResult.updatedOffer,
      archivedDocuments: {
        folderPath: '/hr-onboarding',
        cvDocument: {
          ...txResult.cvDoc,
          downloadUrl: cvDownloadUrl,
        },
        offerNdaDocument: {
          ...txResult.ndaDoc,
          downloadUrl: ndaDownloadUrl,
        },
      },
    };
  }

  // ==========================================================================
  // 4. CORPORATE DMS & EMPLOYEE HANDBOOK GITEA SYNC (/ws/people/dms)
  // ==========================================================================

  async listDmsFolders() {
    return this.dmsService.listFolders();
  }

  async createDmsFolder(dto: PeopleCreateDmsFolderDto, actor: AuthenticatedUser) {
    return this.dmsService.createFolder(dto, actor);
  }

  async listDmsDocuments(query: PeopleListDmsDocsQueryDto, actor: AuthenticatedUser) {
    const andConditions: Prisma.DmsDocumentWhereInput[] = [];

    if (query.folderId) {
      if (query.folderId === 'root' || query.folderId === 'unfiled') {
        andConditions.push({ folderId: null });
      } else {
        andConditions.push({ folderId: query.folderId });
      }
    }
    if (query.category) {
      andConditions.push({ category: query.category });
    }
    if (query.status) {
      andConditions.push({ status: query.status });
    }
    if (query.search?.trim()) {
      const term = query.search.trim();
      andConditions.push({
        OR: [
          { title: { contains: term, mode: 'insensitive' } },
          { code: { contains: term, mode: 'insensitive' } },
          { description: { contains: term, mode: 'insensitive' } },
          { tags: { has: term } },
        ],
      });
    }

    // PEOPLE-OPS HR governance visibility: HR/Admin/Auditor can govern corporate folders (/hr-onboarding, /corporate-policies, /security-assessments) + ACL-permitted docs
    const isCorporateHrOrAdmin = Boolean(
      actor.roles?.includes('ADMIN') ||
        actor.roles?.includes('SUPER_ADMIN') ||
        actor.roles?.includes('EXEC_AUDITOR') ||
        actor.roles?.includes('HR'),
    );

    if (!isCorporateHrOrAdmin) {
      return this.dmsService.listDocuments(query, actor);
    }

    return this.prisma.dmsDocument.findMany({
      where: {
        deletedAt: null,
        ...(andConditions.length > 0 ? { AND: andConditions } : {}),
      },
      include: {
        folder: {
          select: { id: true, name: true, slug: true, path: true },
        },
        owner: {
          select: { id: true, email: true, fullName: true, department: true },
        },
        syncedRepo: {
          select: { id: true, fullName: true, webUrl: true, latestCommitSha: true },
        },
        versions: {
          where: { deletedAt: null },
          orderBy: { versionNumber: 'desc' },
          take: 1,
          select: {
            id: true,
            versionNumber: true,
            versionLabel: true,
            gitCommitSha: true,
            status: true,
            isOfficial: true,
            approvalRequestId: true,
            publishedAt: true,
            createdAt: true,
          },
        },
      },
      orderBy: { updatedAt: 'desc' },
    });
  }

  async getDmsDocumentById(id: string, actor: AuthenticatedUser) {
    const isCorporateHrOrAdmin = Boolean(
      actor.roles?.includes('ADMIN') ||
        actor.roles?.includes('SUPER_ADMIN') ||
        actor.roles?.includes('EXEC_AUDITOR') ||
        actor.roles?.includes('HR'),
    );

    if (!isCorporateHrOrAdmin) {
      const hasAcl = await this.rbacService.checkResourceAccess(
        actor.id,
        actor.roles ?? [],
        'DOCUMENT',
        id,
        AccessLevel.READ,
        true,
      );
      if (!hasAcl) {
        throw new ForbiddenException(`Access denied to DOCUMENT ${id}`);
      }
    }

    const detail = await this.dmsService.getDocumentById(id);
    const syncedRepo = detail.syncedRepoId
      ? await this.prisma.gitRepository.findUnique({
          where: { id: detail.syncedRepoId },
          select: { id: true, fullName: true, webUrl: true, latestCommitSha: true },
        })
      : null;

    return {
      ...detail,
      syncedRepo,
    };
  }

  async createDmsDocument(dto: PeopleCreateDmsDocDto, actor: AuthenticatedUser) {
    return this.dmsService.createDocument(dto, actor);
  }

  async uploadDmsVersion(
    id: string,
    dto: PeopleUploadDmsVersionDto,
    actor: AuthenticatedUser,
  ) {
    return this.dmsService.uploadNewVersion(id, dto, actor);
  }

  async getDmsVersionDownload(documentId: string, versionNumber: number) {
    return this.dmsService.getVersionDownload(documentId, versionNumber);
  }

  async publishDmsDocument(
    id: string,
    dto: PeoplePublishDmsDocDto,
    actor: AuthenticatedUser,
  ) {
    return this.dmsService.publishDocument(id, dto, actor);
  }

  async listDmsDocumentAcls(id: string) {
    return this.dmsService.listDocumentAcls(id);
  }

  async grantDmsDocumentAcl(
    id: string,
    dto: PeopleGrantDmsAclDto,
    actor: AuthenticatedUser,
  ) {
    return this.dmsService.grantDocumentAcl(id, dto, actor);
  }

  async revokeDmsDocumentAcl(id: string, targetUserId: string) {
    return this.dmsService.revokeDocumentAcl(id, targetUserId);
  }

  async syncEmployeeHandbookFromGitea(
    dto: SyncHandbookDto = {},
    actor: AuthenticatedUser,
  ) {
    const org = 'people-ops';
    const repo = 'employee-handbook';
    const branch = dto.branch?.trim() || 'main';
    const chapterPath =
      dto.filePath?.trim() || 'chapters/01-security-and-acceptable-use.md';

    // 1. Fetch live commits + README.md + Chapter 1 Markdown from Gitea
    const [commits, readmeFile, chapterFile] = await Promise.all([
      this.giteaBridge.getRepoCommits(org, repo, branch, 1),
      this.giteaBridge.getRepoFileContent(org, repo, 'README.md', branch).catch(() => null),
      this.giteaBridge.getRepoFileContent(org, repo, chapterPath, branch),
    ]);

    const latestCommit = commits[0];
    const commitSha = latestCommit?.sha || chapterFile.sha || 'HEAD';
    const commitMessage =
      latestCommit?.commit?.message?.split('\n')[0] ||
      'Synced from people-ops/employee-handbook';

    const syncedAtIso = new Date().toISOString();
    const combinedMarkdown = [
      readmeFile?.content?.trim() || '# SEC-OPS Corporate Employee Handbook',
      '',
      '---',
      '',
      chapterFile.content.trim(),
      '',
      '---',
      `> **Git Provenance:** Synchronized from \`${org}/${repo}\` (\`${branch}\` @ \`${commitSha.slice(
        0,
        12,
      )}\`) — *${commitMessage}* on ${syncedAtIso}`,
    ].join('\n');

    // 2. Ensure DB references for PEOPLE-OPS department, repo, and /corporate-policies folder
    const peopleDept = await this.prisma.department.findFirst({
      where: { code: 'PEOPLE-OPS', deletedAt: null },
    });

    const dbRepo = await this.prisma.gitRepository.findUnique({
      where: { fullName: `${org}/${repo}` },
    });

    if (dbRepo && commitSha !== 'HEAD') {
      await this.prisma.gitRepository
        .update({
          where: { id: dbRepo.id },
          data: {
            latestCommitSha: commitSha,
            latestCommitMsg: commitMessage,
          },
        })
        .catch(() => undefined);
    }

    let policyFolder = await this.prisma.dmsFolder.findFirst({
      where: {
        deletedAt: null,
        OR: [{ path: '/corporate-policies' }, { slug: 'corporate-policies', parentId: null }],
      },
    });

    if (!policyFolder) {
      policyFolder = await this.prisma.dmsFolder.create({
        data: {
          name: 'Corporate Policies & Handbook',
          slug: 'corporate-policies',
          path: '/corporate-policies',
          department: 'People & Talent',
          departmentId: peopleDept?.id ?? null,
          syncedRepoId: dbRepo?.id ?? null,
          syncedBranch: branch,
          isSystem: true,
          createdById: actor.id,
        },
      });
    }

    // 3. Create or version DOC-POL-2026-001 in DMS + MinIO StorageService
    const existingDoc = await this.prisma.dmsDocument.findUnique({
      where: { code: 'DOC-POL-2026-001' },
      include: {
        versions: {
          orderBy: { versionNumber: 'desc' },
        },
      },
    });

    const now = new Date();
    const shouldStayDraftForApproval = Boolean(dto.submitForApproval);
    const targetStatus = shouldStayDraftForApproval
      ? DocumentStatus.DRAFT
      : DocumentStatus.PUBLISHED;

    if (!existingDoc) {
      const versionLabel = 'v1.0';
      const storageRes = await this.storageService.uploadBuffer(
        {
          fileName: `Corporate_Employee_Handbook_${versionLabel}.md`,
          mimeType: 'text/markdown',
          buffer: Buffer.from(combinedMarkdown, 'utf8'),
          module: 'DMS',
          entityType: 'DOCUMENT',
          versionLabel,
          changeNote: `Synced from ${org}/${repo} @ ${commitSha.slice(0, 8)}`,
        },
        actor.id,
      );

      const createdDoc = await this.prisma.dmsDocument.create({
        data: {
          folderId: policyFolder.id,
          departmentId: peopleDept?.id ?? null,
          code: 'DOC-POL-2026-001',
          title: 'Corporate Employee Handbook 2026',
          description: `Official Employee Handbook synchronized from Gitea repository ${org}/${repo}.`,
          category: DocumentCategory.HANDBOOK,
          mimeType: 'text/markdown',
          status: targetStatus,
          currentVersionLabel: versionLabel,
          currentFileId: storageRes.file.id,
          syncedRepoId: dbRepo?.id ?? null,
          syncedFilePath: chapterPath,
          syncedCommitSha: commitSha,
          tags: ['handbook', 'policy', 'people-ops', 'git-synced'],
          ownerId: actor.id,
          publishedAt: shouldStayDraftForApproval ? null : now,
          versions: {
            create: {
              fileId: storageRes.file.id,
              fileVersionId: storageRes.version.id,
              versionNumber: 1,
              versionLabel,
              gitCommitSha: commitSha,
              changeLog: `Synced ${chapterPath} & README.md from ${org}/${repo} @ ${commitSha.slice(
                0,
                8,
              )}`,
              contentMarkdown: combinedMarkdown,
              status: targetStatus,
              isOfficial: !shouldStayDraftForApproval,
              uploadedById: actor.id,
              publishedAt: shouldStayDraftForApproval ? null : now,
            },
          },
        },
        include: {
          folder: true,
          versions: { orderBy: { versionNumber: 'desc' } },
        },
      });

      await this.rbacService.grantResourceAcl(
        {
          resourceType: 'DOCUMENT',
          resourceId: createdDoc.id,
          userId: actor.id,
          accessLevel: AccessLevel.ADMIN,
        },
        actor.id,
      );

      if (shouldStayDraftForApproval) {
        await this.dmsService.publishDocument(
          createdDoc.id,
          {
            versionId: createdDoc.versions[0]?.id,
            summary: `Publish Employee Handbook synced from ${org}/${repo} @ ${commitSha.slice(0, 8)}`,
          },
          actor,
        );
      }

      return {
        synced: true,
        document: await this.getDmsDocumentById(createdDoc.id, actor),
        syncedFrom: {
          org,
          repo,
          branch,
          commitSha,
          commitMessage,
          files: ['README.md', chapterPath],
        },
      };
    }

    // Existing DOC-POL-2026-001 -> upload new version snapshot (v2.0, v3.0, ...)
    const maxVersionNum = existingDoc.versions.reduce(
      (max, v) => (v.versionNumber > max ? v.versionNumber : max),
      0,
    );
    const nextVersionNum = maxVersionNum + 1;
    let versionLabel = `v${nextVersionNum}.0`;
    if (existingDoc.versions.some((v) => v.versionLabel === versionLabel)) {
      versionLabel = `v${nextVersionNum}.${commitSha.slice(0, 4)}`;
    }

    const changeLog = `Synced ${chapterPath} & README.md from ${org}/${repo} (${branch} @ ${commitSha.slice(
      0,
      8,
    )})`;

    const storageRes = existingDoc.currentFileId
      ? await this.storageService.uploadNewVersionBuffer(
          existingDoc.currentFileId,
          {
            fileName: `Corporate_Employee_Handbook_${versionLabel}.md`,
            mimeType: 'text/markdown',
            buffer: Buffer.from(combinedMarkdown, 'utf8'),
            module: 'DMS',
            entityType: 'DOCUMENT',
            entityId: existingDoc.id,
            versionLabel,
            changeNote: changeLog,
          },
          actor.id,
        )
      : await this.storageService.uploadBuffer(
          {
            fileName: `Corporate_Employee_Handbook_${versionLabel}.md`,
            mimeType: 'text/markdown',
            buffer: Buffer.from(combinedMarkdown, 'utf8'),
            module: 'DMS',
            entityType: 'DOCUMENT',
            entityId: existingDoc.id,
            versionLabel,
            changeNote: changeLog,
          },
          actor.id,
        );

    if (!shouldStayDraftForApproval) {
      await this.prisma.dmsDocumentVersion.updateMany({
        where: { documentId: existingDoc.id, isOfficial: true },
        data: { isOfficial: false },
      });
    }

    const createdVersion = await this.prisma.dmsDocumentVersion.create({
      data: {
        documentId: existingDoc.id,
        fileId: storageRes.file.id,
        fileVersionId: storageRes.version.id,
        versionNumber: nextVersionNum,
        versionLabel,
        gitCommitSha: commitSha,
        changeLog,
        contentMarkdown: combinedMarkdown,
        status: targetStatus,
        isOfficial: !shouldStayDraftForApproval,
        uploadedById: actor.id,
        publishedAt: shouldStayDraftForApproval ? null : now,
        deletedAt: null,
      },
    });

    await this.prisma.dmsDocument.update({
      where: { id: existingDoc.id },
      data: {
        folderId: existingDoc.folderId ?? policyFolder.id,
        departmentId: existingDoc.departmentId ?? peopleDept?.id ?? null,
        currentVersionLabel: versionLabel,
        currentFileId: storageRes.file.id,
        syncedRepoId: dbRepo?.id ?? existingDoc.syncedRepoId,
        syncedFilePath: chapterPath,
        syncedCommitSha: commitSha,
        status: targetStatus,
        publishedAt: shouldStayDraftForApproval ? existingDoc.publishedAt : now,
        deletedAt: null,
      },
    });

    await this.rbacService.grantResourceAcl(
      {
        resourceType: 'DOCUMENT',
        resourceId: existingDoc.id,
        userId: actor.id,
        accessLevel: AccessLevel.ADMIN,
      },
      actor.id,
    );

    if (shouldStayDraftForApproval) {
      await this.dmsService.publishDocument(
        existingDoc.id,
        {
          versionId: createdVersion.id,
          summary: `Publish Employee Handbook ${versionLabel} synced from ${org}/${repo} @ ${commitSha.slice(
            0,
            8,
          )}`,
        },
        actor,
      );
    }

    return {
      synced: true,
      version: createdVersion,
      document: await this.getDmsDocumentById(existingDoc.id, actor),
      syncedFrom: {
        org,
        repo,
        branch,
        commitSha,
        commitMessage,
        files: ['README.md', chapterPath],
      },
    };
  }
}
