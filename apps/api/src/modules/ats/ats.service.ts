import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import {
  AccessLevel,
  ApprovalEntityType,
  ApprovalStatus,
  CandidateStage,
  DocumentCategory,
  DocumentStatus,
  EmploymentType,
  InterviewStatus,
  JobStatus,
  OfferStatus,
  Prisma,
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
import {
  CreateCandidateDto,
  CreateInterviewDto,
  CreateJobDto,
  CreateOfferDto,
  CreateScorecardDto,
  ListCandidatesQueryDto,
  ListJobsQueryDto,
  ListOffersQueryDto,
  OnboardCandidateDto,
  UpdateCandidateDto,
  UpdateCandidateStageDto,
  UpdateJobDto,
} from './dto/ats.dto';
import { GoogleCalendarService } from './google-calendar.service';

const ALL_STAGES: CandidateStage[] = [
  CandidateStage.APPLIED,
  CandidateStage.SCREENING,
  CandidateStage.INTERVIEW,
  CandidateStage.OFFER_PENDING,
  CandidateStage.OFFER,
  CandidateStage.OFFERED,
  CandidateStage.HIRED,
  CandidateStage.REJECTED,
];

@Injectable()
export class AtsService {
  private readonly logger = new Logger(AtsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storageService: StorageService,
    private readonly rbacService: RbacService,
    private readonly approvalService: ApprovalEngineService,
    private readonly googleCalendarService: GoogleCalendarService,
    @Optional() private readonly giteaBridge?: GiteaBridgeService,
  ) {}

  // ============================================================================
  // HELPERS
  // ============================================================================

  private emptyStageCounts(): Record<CandidateStage, number> {
    return {
      APPLIED: 0,
      SCREENING: 0,
      INTERVIEW: 0,
      OFFER_PENDING: 0,
      OFFER: 0,
      OFFERED: 0,
      HIRED: 0,
      REJECTED: 0,
    };
  }

  private computeStageCounts(
    candidates: Array<{ stage: CandidateStage }>,
  ): Record<CandidateStage, number> {
    const counts = this.emptyStageCounts();
    for (const c of candidates) {
      if (counts[c.stage] !== undefined) {
        counts[c.stage] += 1;
      }
    }
    return counts;
  }

  private decodeBase64Buffer(raw: string): Buffer {
    const trimmed = raw.trim();
    const commaIdx = trimmed.indexOf(',');
    const cleanBase64 =
      trimmed.startsWith('data:') && commaIdx !== -1 ? trimmed.slice(commaIdx + 1) : trimmed;
    return Buffer.from(cleanBase64, 'base64');
  }

  private sanitizeSlug(input: string): string {
    return input
      .replace(/[^a-zA-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 48);
  }

  private async generateJobCode(department: string): Promise<string> {
    const year = new Date().getFullYear();
    const deptCode =
      department
        .replace(/[^a-zA-Z0-9]/g, '')
        .toUpperCase()
        .slice(0, 6) || 'GEN';

    for (let attempt = 0; attempt < 5; attempt++) {
      const suffix = Math.random().toString(36).substring(2, 6).toUpperCase();
      const code = `JOB-${year}-${deptCode}-${suffix}`;
      const existing = await this.prisma.atsJob.findUnique({ where: { code } });
      if (!existing) {
        return code;
      }
    }
    return `JOB-${year}-${deptCode}-${randomUUID().slice(0, 8).toUpperCase()}`;
  }

  private validateScoreRange(score: number, fieldName: string): void {
    if (!Number.isInteger(score) || score < 1 || score > 5) {
      throw new BadRequestException(`${fieldName} must be an integer between 1 and 5`);
    }
  }

  private buildCandidateCvMarkdown(candidate: {
    fullName: string;
    email: string;
    phone?: string | null;
    linkedinUrl?: string | null;
    portfolioUrl?: string | null;
    source?: string | null;
    notes?: string | null;
    job: { code: string; title: string; department: string; location?: string | null };
  }): string {
    return [
      `# Candidate Curriculum Vitae (CV Summary)`,
      ``,
      `- **Full Name:** ${candidate.fullName}`,
      `- **Email:** ${candidate.email}`,
      `- **Phone:** ${candidate.phone || 'N/A'}`,
      `- **LinkedIn:** ${candidate.linkedinUrl || 'N/A'}`,
      `- **Portfolio:** ${candidate.portfolioUrl || 'N/A'}`,
      `- **Source:** ${candidate.source || 'Direct Application'}`,
      `- **Requisition:** ${candidate.job.title} (${candidate.job.code})`,
      `- **Department:** ${candidate.job.department}`,
      ``,
      `## Recruiter & Screening Summary`,
      candidate.notes || 'Verified through SEC-OPS technical recruitment pipeline.',
      ``,
      `---`,
      `*Archived automatically by SEC-OPS Mini-ATS Onboarding Engine.*`,
    ].join('\n');
  }

  private buildSignedOfferAndNdaMarkdown(params: {
    candidateFullName: string;
    candidateEmail: string;
    jobCode: string;
    jobDepartment: string;
    offerTitle: string;
    baseSalary: number;
    currency: string;
    signingBonus?: number | null;
    equity?: string | null;
    startDate: Date;
    terms?: string | null;
    roleName: string;
    onboardedByEmail: string;
  }): string {
    return [
      `# Signed Employment Offer & Non-Disclosure Agreement (NDA)`,
      ``,
      `## 1. Parties`,
      `- **Employer:** SEC-OPS & Compliance Portal Organization`,
      `- **Employee / Candidate:** ${params.candidateFullName} (<${params.candidateEmail}>)`,
      `- **Requisition Code:** ${params.jobCode}`,
      `- **Department:** ${params.jobDepartment}`,
      `- **Assigned RBAC Role:** ${params.roleName}`,
      ``,
      `## 2. Compensation & Role Terms`,
      `- **Position Title:** ${params.offerTitle}`,
      `- **Annual Base Salary:** ${params.currency} ${params.baseSalary.toLocaleString()}`,
      `- **Signing Bonus:** ${
        params.signingBonus != null
          ? `${params.currency} ${params.signingBonus.toLocaleString()}`
          : 'None'
      }`,
      `- **Equity Grant:** ${params.equity || 'Standard employee equity pool'}`,
      `- **Effective Start Date:** ${params.startDate.toISOString().slice(0, 10)}`,
      ``,
      `## 3. Additional Terms`,
      params.terms ||
        'Subject to SEC-OPS security policies, acceptable use controls, and continuous compliance guidelines.',
      ``,
      `## 4. Confidentiality, Security & IP Assignment (NDA)`,
      `1. The Employee agrees to maintain strict confidentiality over all proprietary source code, vulnerability findings, penetration test reports, cryptographic keys, and client security artifacts.`,
      `2. All inventions, security tooling, and documentation produced within the scope of employment remain the exclusive intellectual property of the Employer.`,
      `3. Access to internal resources is governed by Dynamic RBAC and per-resource Access Control Lists (ACLs).`,
      ``,
      `## 5. Verification & Execution`,
      `- **Offer Approval Status:** APPROVED & ACCEPTED`,
      `- **Processed By (HR/Admin):** ${params.onboardedByEmail}`,
      `- **Executed Timestamp:** ${new Date().toISOString()}`,
    ].join('\n');
  }

  // ============================================================================
  // 1. JOB OPENINGS CRUD
  // ============================================================================

  async listJobs(query: ListJobsQueryDto = {}) {
    const where: Prisma.AtsJobWhereInput = {
      deletedAt: null,
      ...(query.status ? { status: query.status } : {}),
      ...(query.department
        ? { department: { contains: query.department, mode: 'insensitive' } }
        : {}),
      ...(query.search
        ? {
            OR: [
              { title: { contains: query.search, mode: 'insensitive' } },
              { code: { contains: query.search, mode: 'insensitive' } },
              { department: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const jobs = await this.prisma.atsJob.findMany({
      where,
      include: {
        hiringManager: { select: { id: true, email: true, fullName: true } },
        createdBy: { select: { id: true, email: true, fullName: true } },
        candidates: {
          where: { deletedAt: null },
          select: { id: true, stage: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return jobs.map((job) => {
      const stageCounts = this.computeStageCounts(job.candidates);
      const { candidates, ...rest } = job;
      return {
        ...rest,
        totalCandidates: candidates.length,
        stageCounts,
      };
    });
  }

  async createJob(dto: CreateJobDto, actor: AuthenticatedUser) {
    if (
      dto.salaryMin != null &&
      dto.salaryMax != null &&
      Number(dto.salaryMin) > Number(dto.salaryMax)
    ) {
      throw new BadRequestException('salaryMin cannot exceed salaryMax');
    }

    if (dto.hiringManagerId) {
      const manager = await this.prisma.user.findFirst({
        where: { id: dto.hiringManagerId, deletedAt: null },
      });
      if (!manager) {
        throw new NotFoundException(`Hiring manager ${dto.hiringManagerId} not found`);
      }
    }

    let code = dto.code?.trim().toUpperCase();
    if (code) {
      const existing = await this.prisma.atsJob.findUnique({ where: { code } });
      if (existing) {
        throw new ConflictException(`Job code "${code}" already exists`);
      }
    } else {
      code = await this.generateJobCode(dto.department);
    }

    const status = dto.status ?? JobStatus.OPEN;
    const job = await this.prisma.atsJob.create({
      data: {
        code,
        title: dto.title.trim(),
        department: dto.department.trim(),
        location: dto.location?.trim() ?? null,
        employmentType: dto.employmentType ?? EmploymentType.FULL_TIME,
        status,
        description: dto.description,
        requirements: dto.requirements ?? null,
        salaryMin: dto.salaryMin ?? null,
        salaryMax: dto.salaryMax ?? null,
        currency: dto.currency?.trim().toUpperCase() || 'USD',
        headcount: dto.headcount ?? 1,
        hiringManagerId: dto.hiringManagerId ?? null,
        createdById: actor.id,
        publishedAt: status === JobStatus.OPEN ? new Date() : null,
      },
      include: {
        hiringManager: { select: { id: true, email: true, fullName: true } },
        createdBy: { select: { id: true, email: true, fullName: true } },
      },
    });

    return {
      ...job,
      totalCandidates: 0,
      stageCounts: this.emptyStageCounts(),
    };
  }

  async getJobById(id: string) {
    const job = await this.prisma.atsJob.findFirst({
      where: { id, deletedAt: null },
      include: {
        hiringManager: { select: { id: true, email: true, fullName: true } },
        createdBy: { select: { id: true, email: true, fullName: true } },
        candidates: {
          where: { deletedAt: null },
          orderBy: [{ stageOrder: 'asc' }, { createdAt: 'desc' }],
          include: {
            assignedRecruiter: { select: { id: true, email: true, fullName: true } },
            offers: {
              where: { deletedAt: null },
              orderBy: { createdAt: 'desc' },
              take: 1,
            },
          },
        },
        offers: {
          where: { deletedAt: null },
          orderBy: { createdAt: 'desc' },
        },
      },
    });

    if (!job) {
      throw new NotFoundException(`Job opening ${id} not found`);
    }

    return {
      ...job,
      totalCandidates: job.candidates.length,
      stageCounts: this.computeStageCounts(job.candidates),
    };
  }

  async updateJob(id: string, dto: UpdateJobDto) {
    const existing = await this.prisma.atsJob.findFirst({
      where: { id, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException(`Job opening ${id} not found`);
    }

    const nextMin = dto.salaryMin !== undefined ? dto.salaryMin : existing.salaryMin;
    const nextMax = dto.salaryMax !== undefined ? dto.salaryMax : existing.salaryMax;
    if (nextMin != null && nextMax != null && Number(nextMin) > Number(nextMax)) {
      throw new BadRequestException('salaryMin cannot exceed salaryMax');
    }

    let publishedAt = existing.publishedAt;
    let closedAt = existing.closedAt;
    if (dto.status === JobStatus.OPEN && !publishedAt) {
      publishedAt = new Date();
    }
    if (dto.status === JobStatus.CLOSED && !closedAt) {
      closedAt = new Date();
    }

    const updated = await this.prisma.atsJob.update({
      where: { id },
      data: {
        ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
        ...(dto.department !== undefined ? { department: dto.department.trim() } : {}),
        ...(dto.location !== undefined ? { location: dto.location } : {}),
        ...(dto.employmentType !== undefined ? { employmentType: dto.employmentType } : {}),
        ...(dto.status !== undefined ? { status: dto.status } : {}),
        ...(dto.description !== undefined ? { description: dto.description } : {}),
        ...(dto.requirements !== undefined ? { requirements: dto.requirements } : {}),
        ...(dto.salaryMin !== undefined ? { salaryMin: dto.salaryMin } : {}),
        ...(dto.salaryMax !== undefined ? { salaryMax: dto.salaryMax } : {}),
        ...(dto.currency !== undefined ? { currency: dto.currency.toUpperCase() } : {}),
        ...(dto.headcount !== undefined ? { headcount: dto.headcount } : {}),
        ...(dto.hiringManagerId !== undefined ? { hiringManagerId: dto.hiringManagerId } : {}),
        publishedAt,
        closedAt,
      },
      include: {
        hiringManager: { select: { id: true, email: true, fullName: true } },
        createdBy: { select: { id: true, email: true, fullName: true } },
        candidates: {
          where: { deletedAt: null },
          select: { id: true, stage: true },
        },
      },
    });

    const stageCounts = this.computeStageCounts(updated.candidates);
    const { candidates, ...rest } = updated;
    return {
      ...rest,
      totalCandidates: candidates.length,
      stageCounts,
    };
  }

  async deleteJob(id: string) {
    const existing = await this.prisma.atsJob.findFirst({
      where: { id, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException(`Job opening ${id} not found`);
    }

    const deletedAt = new Date();
    await this.prisma.atsJob.update({
      where: { id },
      data: { deletedAt, status: JobStatus.CLOSED, closedAt: existing.closedAt ?? deletedAt },
    });

    return { id, deleted: true, deletedAt };
  }

  // ============================================================================
  // 2. CANDIDATES & KANBAN PIPELINE
  // ============================================================================

  async listCandidates(query: ListCandidatesQueryDto = {}) {
    const where: Prisma.AtsCandidateWhereInput = {
      deletedAt: null,
      ...(query.jobId ? { jobId: query.jobId } : {}),
      ...(query.stage ? { stage: query.stage } : {}),
      ...(query.search
        ? {
            OR: [
              { fullName: { contains: query.search, mode: 'insensitive' } },
              { firstName: { contains: query.search, mode: 'insensitive' } },
              { lastName: { contains: query.search, mode: 'insensitive' } },
              { email: { contains: query.search, mode: 'insensitive' } },
              { source: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const candidates = await this.prisma.atsCandidate.findMany({
      where,
      include: {
        job: { select: { id: true, code: true, title: true, department: true, status: true } },
        assignedRecruiter: { select: { id: true, email: true, fullName: true } },
        onboardedUser: { select: { id: true, email: true, fullName: true } },
        resumeFile: { select: { id: true, originalName: true, mimeType: true, sizeBytes: true } },
        ndaFile: { select: { id: true, originalName: true, mimeType: true, sizeBytes: true } },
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

    return candidates.map((c) => {
      const avgScore =
        c.scorecards.length > 0
          ? Number(
              (
                c.scorecards.reduce((sum, s) => sum + s.overallScore, 0) / c.scorecards.length
              ).toFixed(2),
            )
          : null;
      return {
        ...c,
        averageScore: avgScore,
        latestOffer: c.offers[0] ?? null,
      };
    });
  }

  async createCandidate(dto: CreateCandidateDto, actor: AuthenticatedUser) {
    const job = await this.prisma.atsJob.findFirst({
      where: { id: dto.jobId, deletedAt: null },
    });
    if (!job) {
      throw new NotFoundException(`Job opening ${dto.jobId} not found`);
    }

    const firstName = dto.firstName.trim();
    const lastName = dto.lastName.trim();
    const fullName = `${firstName} ${lastName}`.trim();
    const email = dto.email.trim().toLowerCase();
    const stage = dto.stage ?? CandidateStage.APPLIED;

    let resumeFileId = dto.resumeFileId ?? null;
    if (dto.resumeBase64) {
      const buffer = this.decodeBase64Buffer(dto.resumeBase64);
      const uploaded = await this.storageService.uploadBuffer(
        {
          fileName: dto.resumeFileName || `${this.sanitizeSlug(fullName)}_CV.pdf`,
          mimeType: dto.resumeMimeType || 'application/pdf',
          buffer,
          module: 'ATS',
          entityType: 'CANDIDATE_RESUME',
          changeNote: `Uploaded CV for candidate ${fullName}`,
        },
        actor.id,
      );
      resumeFileId = uploaded.file.id;
    }

    let ndaFileId = dto.ndaFileId ?? null;
    if (dto.ndaBase64) {
      const buffer = this.decodeBase64Buffer(dto.ndaBase64);
      const uploaded = await this.storageService.uploadBuffer(
        {
          fileName: dto.ndaFileName || `${this.sanitizeSlug(fullName)}_NDA.pdf`,
          mimeType: dto.ndaMimeType || 'application/pdf',
          buffer,
          module: 'ATS',
          entityType: 'CANDIDATE_NDA',
          changeNote: `Uploaded NDA for candidate ${fullName}`,
        },
        actor.id,
      );
      ndaFileId = uploaded.file.id;
    }

    let stageOrder = dto.stageOrder;
    if (stageOrder === undefined) {
      const existingInStage = await this.prisma.atsCandidate.count({
        where: { jobId: dto.jobId, stage, deletedAt: null },
      });
      stageOrder = existingInStage + 1;
    }

    const created = await this.prisma.atsCandidate.create({
      data: {
        jobId: dto.jobId,
        firstName,
        lastName,
        fullName,
        email,
        phone: dto.phone?.trim() ?? null,
        linkedinUrl: dto.linkedinUrl?.trim() ?? null,
        portfolioUrl: dto.portfolioUrl?.trim() ?? null,
        source: dto.source?.trim() ?? null,
        stage,
        stageOrder,
        notes: dto.notes ?? null,
        resumeFileId,
        ndaFileId,
        assignedRecruiterId: dto.assignedRecruiterId ?? actor.id,
      },
    });

    return this.getCandidateById(created.id);
  }

  async getCandidateById(id: string) {
    const candidate = await this.prisma.atsCandidate.findFirst({
      where: { id, deletedAt: null },
      include: {
        job: true,
        assignedRecruiter: { select: { id: true, email: true, fullName: true } },
        onboardedUser: {
          select: {
            id: true,
            email: true,
            fullName: true,
            department: true,
            jobTitle: true,
            isActive: true,
            createdAt: true,
            userRoles: {
              where: { deletedAt: null },
              include: { role: { select: { id: true, name: true, displayName: true } } },
            },
          },
        },
        resumeFile: {
          include: {
            versions: {
              where: { deletedAt: null },
              orderBy: { versionNumber: 'desc' },
            },
          },
        },
        ndaFile: {
          include: {
            versions: {
              where: { deletedAt: null },
              orderBy: { versionNumber: 'desc' },
            },
          },
        },
        interviews: {
          where: { deletedAt: null },
          orderBy: { scheduledStart: 'asc' },
          include: {
            interviewer: { select: { id: true, email: true, fullName: true } },
            scorecards: {
              where: { deletedAt: null },
              include: {
                reviewer: { select: { id: true, email: true, fullName: true } },
              },
            },
          },
        },
        scorecards: {
          where: { deletedAt: null },
          orderBy: { submittedAt: 'desc' },
          include: {
            reviewer: { select: { id: true, email: true, fullName: true } },
            interview: { select: { id: true, title: true, round: true, scheduledStart: true } },
          },
        },
        offers: {
          where: { deletedAt: null },
          orderBy: { createdAt: 'desc' },
          include: {
            offeredRole: { select: { id: true, name: true, displayName: true } },
            createdBy: { select: { id: true, email: true, fullName: true } },
            approvalRequest: {
              include: {
                workflow: true,
                logs: {
                  where: { deletedAt: null },
                  orderBy: { createdAt: 'asc' },
                  include: {
                    actor: { select: { id: true, email: true, fullName: true } },
                  },
                },
              },
            },
          },
        },
        dmsDocuments: {
          where: { deletedAt: null },
          orderBy: { createdAt: 'desc' },
          include: {
            folder: { select: { id: true, name: true, path: true } },
          },
        },
      },
    });

    if (!candidate) {
      throw new NotFoundException(`Candidate ${id} not found`);
    }

    // Reconcile any PENDING_APPROVAL offers if their ApprovalRequest already reached terminal state
    for (const offer of candidate.offers) {
      if (
        offer.status === OfferStatus.PENDING_APPROVAL &&
        offer.approvalRequest?.status === ApprovalStatus.APPROVED
      ) {
        offer.status = OfferStatus.APPROVED;
        await this.prisma.atsOffer.update({
          where: { id: offer.id },
          data: { status: OfferStatus.APPROVED },
        });
      } else if (
        offer.status === OfferStatus.PENDING_APPROVAL &&
        offer.approvalRequest?.status === ApprovalStatus.REJECTED
      ) {
        offer.status = OfferStatus.REJECTED;
        await this.prisma.atsOffer.update({
          where: { id: offer.id },
          data: { status: OfferStatus.REJECTED },
        });
      }
    }

    let resumeDownloadUrl: string | null = null;
    if (candidate.resumeFileId) {
      try {
        const dl = await this.storageService.getPresignedDownloadUrl(candidate.resumeFileId);
        resumeDownloadUrl = dl.downloadUrl;
      } catch {
        resumeDownloadUrl = null;
      }
    }

    let ndaDownloadUrl: string | null = null;
    if (candidate.ndaFileId) {
      try {
        const dl = await this.storageService.getPresignedDownloadUrl(candidate.ndaFileId);
        ndaDownloadUrl = dl.downloadUrl;
      } catch {
        ndaDownloadUrl = null;
      }
    }

    const totalScorecards = candidate.scorecards.length;
    const scorecardSummary =
      totalScorecards === 0
        ? {
            count: 0,
            averageOverall: null,
            averageTechnical: null,
            averageCommunication: null,
            averageProblemSolving: null,
            averageCultureFit: null,
          }
        : {
            count: totalScorecards,
            averageOverall: Number(
              (
                candidate.scorecards.reduce((s, x) => s + x.overallScore, 0) / totalScorecards
              ).toFixed(2),
            ),
            averageTechnical: Number(
              (
                candidate.scorecards.reduce((s, x) => s + x.technicalScore, 0) / totalScorecards
              ).toFixed(2),
            ),
            averageCommunication: Number(
              (
                candidate.scorecards.reduce((s, x) => s + x.communicationScore, 0) / totalScorecards
              ).toFixed(2),
            ),
            averageProblemSolving: Number(
              (
                candidate.scorecards.reduce((s, x) => s + x.problemSolvingScore, 0) /
                totalScorecards
              ).toFixed(2),
            ),
            averageCultureFit: Number(
              (
                candidate.scorecards.reduce((s, x) => s + x.cultureFitScore, 0) / totalScorecards
              ).toFixed(2),
            ),
          };

    return {
      ...candidate,
      resumeDownloadUrl,
      ndaDownloadUrl,
      scorecardSummary,
    };
  }

  async updateCandidate(id: string, dto: UpdateCandidateDto, actor: AuthenticatedUser) {
    const existing = await this.prisma.atsCandidate.findFirst({
      where: { id, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException(`Candidate ${id} not found`);
    }

    const firstName = dto.firstName !== undefined ? dto.firstName.trim() : existing.firstName;
    const lastName = dto.lastName !== undefined ? dto.lastName.trim() : existing.lastName;
    const fullName = `${firstName} ${lastName}`.trim();

    let resumeFileId = dto.resumeFileId !== undefined ? dto.resumeFileId : existing.resumeFileId;
    if (dto.resumeBase64) {
      const uploaded = await this.storageService.uploadBuffer(
        {
          fileName: dto.resumeFileName || `${this.sanitizeSlug(fullName)}_CV.pdf`,
          mimeType: dto.resumeMimeType || 'application/pdf',
          buffer: this.decodeBase64Buffer(dto.resumeBase64),
          module: 'ATS',
          entityType: 'CANDIDATE_RESUME',
          entityId: id,
        },
        actor.id,
      );
      resumeFileId = uploaded.file.id;
    }

    let ndaFileId = dto.ndaFileId !== undefined ? dto.ndaFileId : existing.ndaFileId;
    if (dto.ndaBase64) {
      const uploaded = await this.storageService.uploadBuffer(
        {
          fileName: dto.ndaFileName || `${this.sanitizeSlug(fullName)}_NDA.pdf`,
          mimeType: dto.ndaMimeType || 'application/pdf',
          buffer: this.decodeBase64Buffer(dto.ndaBase64),
          module: 'ATS',
          entityType: 'CANDIDATE_NDA',
          entityId: id,
        },
        actor.id,
      );
      ndaFileId = uploaded.file.id;
    }

    await this.prisma.atsCandidate.update({
      where: { id },
      data: {
        firstName,
        lastName,
        fullName,
        ...(dto.email !== undefined ? { email: dto.email.trim().toLowerCase() } : {}),
        ...(dto.phone !== undefined ? { phone: dto.phone } : {}),
        ...(dto.linkedinUrl !== undefined ? { linkedinUrl: dto.linkedinUrl } : {}),
        ...(dto.portfolioUrl !== undefined ? { portfolioUrl: dto.portfolioUrl } : {}),
        ...(dto.source !== undefined ? { source: dto.source } : {}),
        ...(dto.stage !== undefined ? { stage: dto.stage } : {}),
        ...(dto.stageOrder !== undefined ? { stageOrder: dto.stageOrder } : {}),
        ...(dto.notes !== undefined ? { notes: dto.notes } : {}),
        ...(dto.assignedRecruiterId !== undefined
          ? { assignedRecruiterId: dto.assignedRecruiterId }
          : {}),
        resumeFileId,
        ndaFileId,
      },
    });

    return this.getCandidateById(id);
  }

  async updateCandidateStage(id: string, dto: UpdateCandidateStageDto) {
    const existing = await this.prisma.atsCandidate.findFirst({
      where: { id, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException(`Candidate ${id} not found`);
    }

    if (!ALL_STAGES.includes(dto.stage)) {
      throw new BadRequestException(`Invalid candidate stage: ${dto.stage}`);
    }

    let stageOrder = dto.stageOrder;
    if (stageOrder === undefined) {
      const countInTargetStage = await this.prisma.atsCandidate.count({
        where: { jobId: existing.jobId, stage: dto.stage, deletedAt: null },
      });
      stageOrder = countInTargetStage + 1;
    }

    const updated = await this.prisma.atsCandidate.update({
      where: { id },
      data: {
        stage: dto.stage,
        stageOrder,
        ...(dto.notes !== undefined ? { notes: dto.notes } : {}),
      },
      include: {
        job: { select: { id: true, code: true, title: true, department: true } },
      },
    });

    return updated;
  }

  // ============================================================================
  // 3. INTERVIEWS, GOOGLE CALENDAR SYNC & SCORECARDS
  // ============================================================================

  async scheduleInterview(candidateId: string, dto: CreateInterviewDto, actor: AuthenticatedUser) {
    const candidate = await this.prisma.atsCandidate.findFirst({
      where: { id: candidateId, deletedAt: null },
      include: { job: true },
    });
    if (!candidate) {
      throw new NotFoundException(`Candidate ${candidateId} not found`);
    }

    const scheduledStart = new Date(dto.scheduledStart);
    const scheduledEnd = new Date(dto.scheduledEnd);
    if (Number.isNaN(scheduledStart.getTime()) || Number.isNaN(scheduledEnd.getTime())) {
      throw new BadRequestException('Invalid scheduledStart or scheduledEnd timestamp');
    }
    if (scheduledEnd <= scheduledStart) {
      throw new BadRequestException('scheduledEnd must be after scheduledStart');
    }

    const interviewerId = dto.interviewerId || actor.id;
    const interviewer = await this.prisma.user.findFirst({
      where: { id: interviewerId, deletedAt: null },
    });
    if (!interviewer) {
      throw new NotFoundException(`Interviewer user ${interviewerId} not found`);
    }

    const timezone = dto.timezone?.trim() || 'UTC';
    const existingRoundCount = await this.prisma.atsInterview.count({
      where: { candidateId, deletedAt: null },
    });
    const round = dto.round ?? existingRoundCount + 1;

    const syncResult = await this.googleCalendarService.syncInterviewEvent({
      title: dto.title.trim(),
      description: dto.notes ?? `Interview Round ${round} for ${candidate.job.title}`,
      scheduledStart,
      scheduledEnd,
      timezone,
      location: dto.location ?? 'Google Meet',
      meetingUrl: dto.meetingUrl ?? null,
      candidateName: candidate.fullName,
      candidateEmail: candidate.email,
      interviewerName: interviewer.fullName,
      interviewerEmail: interviewer.email,
    });

    const interview = await this.prisma.atsInterview.create({
      data: {
        candidateId,
        interviewerId,
        title: dto.title.trim(),
        round,
        scheduledStart,
        scheduledEnd,
        timezone,
        location: dto.location ?? 'Google Meet',
        meetingUrl: syncResult.meetingUrl,
        status: InterviewStatus.SCHEDULED,
        googleEventId: syncResult.googleEventId,
        calendarSyncStatus: syncResult.calendarSyncStatus,
        calendarSyncMeta: syncResult.calendarSyncMeta as Prisma.InputJsonValue,
        notes: dto.notes ?? null,
      },
      include: {
        candidate: { select: { id: true, fullName: true, email: true, stage: true } },
        interviewer: { select: { id: true, email: true, fullName: true } },
      },
    });

    return interview;
  }

  async listCandidateInterviews(candidateId: string) {
    const candidate = await this.prisma.atsCandidate.findFirst({
      where: { id: candidateId, deletedAt: null },
    });
    if (!candidate) {
      throw new NotFoundException(`Candidate ${candidateId} not found`);
    }

    return this.prisma.atsInterview.findMany({
      where: { candidateId, deletedAt: null },
      include: {
        interviewer: { select: { id: true, email: true, fullName: true } },
        scorecards: {
          where: { deletedAt: null },
          include: {
            reviewer: { select: { id: true, email: true, fullName: true } },
          },
        },
      },
      orderBy: { scheduledStart: 'asc' },
    });
  }

  async submitScorecard(
    interviewId: string,
    dto: CreateScorecardDto,
    actor: AuthenticatedUser,
  ) {
    const interview = await this.prisma.atsInterview.findFirst({
      where: { id: interviewId, deletedAt: null },
    });
    if (!interview) {
      throw new NotFoundException(`Interview ${interviewId} not found`);
    }

    this.validateScoreRange(dto.technicalScore, 'technicalScore');
    this.validateScoreRange(dto.communicationScore, 'communicationScore');
    this.validateScoreRange(dto.problemSolvingScore, 'problemSolvingScore');
    this.validateScoreRange(dto.cultureFitScore, 'cultureFitScore');

    const overallScore = Number(
      (
        (dto.technicalScore +
          dto.communicationScore +
          dto.problemSolvingScore +
          dto.cultureFitScore) /
        4
      ).toFixed(2),
    );

    const scorecard = await this.prisma.atsScorecard.upsert({
      where: {
        interviewId_reviewerId: {
          interviewId,
          reviewerId: actor.id,
        },
      },
      update: {
        technicalScore: dto.technicalScore,
        communicationScore: dto.communicationScore,
        problemSolvingScore: dto.problemSolvingScore,
        cultureFitScore: dto.cultureFitScore,
        overallScore,
        recommendation: dto.recommendation,
        strengths: dto.strengths ?? null,
        concerns: dto.concerns ?? null,
        feedback: dto.feedback ?? null,
        submittedAt: new Date(),
        deletedAt: null,
      },
      create: {
        interviewId,
        candidateId: interview.candidateId,
        reviewerId: actor.id,
        technicalScore: dto.technicalScore,
        communicationScore: dto.communicationScore,
        problemSolvingScore: dto.problemSolvingScore,
        cultureFitScore: dto.cultureFitScore,
        overallScore,
        recommendation: dto.recommendation,
        strengths: dto.strengths ?? null,
        concerns: dto.concerns ?? null,
        feedback: dto.feedback ?? null,
      },
      include: {
        reviewer: { select: { id: true, email: true, fullName: true } },
        interview: { select: { id: true, title: true, round: true } },
      },
    });

    if (interview.status === InterviewStatus.SCHEDULED) {
      await this.prisma.atsInterview.update({
        where: { id: interviewId },
        data: { status: InterviewStatus.COMPLETED },
      });
    }

    return scorecard;
  }

  async listCandidateScorecards(candidateId: string) {
    const candidate = await this.prisma.atsCandidate.findFirst({
      where: { id: candidateId, deletedAt: null },
    });
    if (!candidate) {
      throw new NotFoundException(`Candidate ${candidateId} not found`);
    }

    return this.prisma.atsScorecard.findMany({
      where: { candidateId, deletedAt: null },
      include: {
        reviewer: { select: { id: true, email: true, fullName: true } },
        interview: { select: { id: true, title: true, round: true, scheduledStart: true } },
      },
      orderBy: { submittedAt: 'desc' },
    });
  }

  // ============================================================================
  // 4. TRIGGER 1: OFFER CREATION -> POLYMORPHIC APPROVAL ENGINE
  // ============================================================================

  async createOffer(candidateId: string, dto: CreateOfferDto, actor: AuthenticatedUser) {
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
      if (!role) {
        throw new NotFoundException(`Offered RBAC role ${dto.offeredRoleId} not found`);
      }
      offeredRoleId = role.id;
    } else if (dto.offeredRoleName) {
      const role = await this.prisma.role.findFirst({
        where: { name: dto.offeredRoleName.trim().toUpperCase(), deletedAt: null },
      });
      if (!role) {
        throw new NotFoundException(`Offered RBAC role "${dto.offeredRoleName}" not found`);
      }
      offeredRoleId = role.id;
    }

    const startDate = new Date(dto.startDate);
    if (Number.isNaN(startDate.getTime())) {
      throw new BadRequestException('Invalid offer startDate');
    }

    const currency = dto.currency?.trim().toUpperCase() || candidate.job.currency || 'USD';

    const initialOffer = await this.prisma.atsOffer.create({
      data: {
        candidateId: candidate.id,
        jobId: candidate.jobId,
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
        summary: `Base salary ${currency} ${initialOffer.baseSalary.toLocaleString()} starting ${startDate
          .toISOString()
          .slice(0, 10)} for ${candidate.fullName} (${candidate.job.title})`,
        context: {
          offerId: initialOffer.id,
          candidateId: candidate.id,
          candidateName: candidate.fullName,
          candidateEmail: candidate.email,
          jobId: candidate.jobId,
          jobCode: candidate.job.code,
          jobTitle: candidate.job.title,
          department: candidate.job.department,
          offerTitle: initialOffer.title,
          baseSalary: initialOffer.baseSalary,
          currency,
          signingBonus: initialOffer.signingBonus,
          equity: initialOffer.equity,
          startDate: startDate.toISOString(),
          offeredRoleId,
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
        data: { stage: CandidateStage.OFFER },
      }),
    ]);

    return {
      ...updatedOffer,
      candidate: {
        ...updatedOffer.candidate,
        stage: CandidateStage.OFFER,
      },
    };
  }

  async listOffers(query: ListOffersQueryDto = {}) {
    const offers = await this.prisma.atsOffer.findMany({
      where: {
        deletedAt: null,
        ...(query.candidateId ? { candidateId: query.candidateId } : {}),
        ...(query.jobId ? { jobId: query.jobId } : {}),
        ...(query.status ? { status: query.status } : {}),
      },
      include: {
        candidate: {
          select: {
            id: true,
            fullName: true,
            email: true,
            stage: true,
            onboardedUserId: true,
          },
        },
        job: { select: { id: true, code: true, title: true, department: true } },
        offeredRole: { select: { id: true, name: true, displayName: true } },
        createdBy: { select: { id: true, email: true, fullName: true } },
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
      orderBy: { createdAt: 'desc' },
    });

    return offers;
  }

  @OnEvent(ApprovalEvents.OFFER_APPROVED)
  async handleOfferApproved(payload: ApprovalDecisionEventPayload): Promise<void> {
    if (payload.entityType !== ApprovalEntityType.OFFER || !payload.entityId) {
      return;
    }

    const offer = await this.prisma.atsOffer.findFirst({
      where: { id: payload.entityId, deletedAt: null },
    });
    if (!offer) {
      this.logger.warn(`OFFER_APPROVED received for unknown AtsOffer ${payload.entityId}`);
      return;
    }

    if (offer.status !== OfferStatus.ACCEPTED) {
      await this.prisma.atsOffer.update({
        where: { id: offer.id },
        data: { status: OfferStatus.APPROVED },
      });
    }
  }

  @OnEvent(ApprovalEvents.OFFER_REJECTED)
  async handleOfferRejected(payload: ApprovalDecisionEventPayload): Promise<void> {
    if (payload.entityType !== ApprovalEntityType.OFFER || !payload.entityId) {
      return;
    }

    const offer = await this.prisma.atsOffer.findFirst({
      where: { id: payload.entityId, deletedAt: null },
    });
    if (!offer) {
      this.logger.warn(`OFFER_REJECTED received for unknown AtsOffer ${payload.entityId}`);
      return;
    }

    await this.prisma.atsOffer.update({
      where: { id: offer.id },
      data: { status: OfferStatus.REJECTED, respondedAt: new Date() },
    });
  }

  // ============================================================================
  // 5. TRIGGER 2: ONBOARD HIRED CANDIDATE -> IAM USER + RBAC ROLE + DMS ARCHIVE
  // ============================================================================

  async onboardCandidate(
    candidateId: string,
    dto: OnboardCandidateDto,
    actor: AuthenticatedUser,
  ) {
    const candidate = await this.prisma.atsCandidate.findFirst({
      where: { id: candidateId, deletedAt: null },
      include: {
        job: true,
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
          },
        },
      },
    });

    if (!candidate) {
      throw new NotFoundException(`Candidate ${candidateId} not found`);
    }

    if (candidate.onboardedUserId) {
      throw new BadRequestException(
        `Candidate ${candidate.fullName} has already been onboarded (userId=${candidate.onboardedUserId})`,
      );
    }

    const normalizedEmail = candidate.email.trim().toLowerCase();
    const existingEmailUser = await this.prisma.user.findFirst({
      where: { email: normalizedEmail, deletedAt: null },
    });
    if (existingEmailUser) {
      throw new ConflictException(
        `An internal user account with email "${normalizedEmail}" already exists`,
      );
    }

    if (candidate.offers.length === 0) {
      throw new BadRequestException(
        'Cannot onboard candidate without an approved compensation offer',
      );
    }

    // Reconcile offer status if ApprovalEngine already marked request APPROVED/REJECTED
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

    // Pre-resolve target RBAC Role name for NDA document text & validation
    let targetRoleRecord = null as Awaited<ReturnType<typeof this.prisma.role.findFirst>>;
    if (dto.roleName) {
      targetRoleRecord = await this.prisma.role.findFirst({
        where: { name: dto.roleName.trim().toUpperCase(), deletedAt: null },
      });
    } else if (dto.roleId) {
      targetRoleRecord = await this.prisma.role.findFirst({
        where: { id: dto.roleId, deletedAt: null },
      });
    } else if (approvedOffer.offeredRoleId) {
      targetRoleRecord = await this.prisma.role.findFirst({
        where: { id: approvedOffer.offeredRoleId, deletedAt: null },
      });
    } else {
      targetRoleRecord = await this.prisma.role.findFirst({
        where: { name: 'DEVELOPER', deletedAt: null },
      });
    }

    if (!targetRoleRecord) {
      throw new NotFoundException(
        `Target RBAC role "${dto.roleName || dto.roleId || 'DEVELOPER'}" not found`,
      );
    }

    // Ensure StoredFile records exist via StorageService.uploadBuffer
    const cvMarkdown = this.buildCandidateCvMarkdown(candidate);
    let resumeFile = candidate.resumeFile;
    let resumeFileVersionId = candidate.resumeFile?.versions?.[0]?.id ?? null;

    if (!resumeFile) {
      const uploadedCv = await this.storageService.uploadBuffer(
        {
          fileName: `${this.sanitizeSlug(candidate.fullName)}_CV_Summary.md`,
          mimeType: 'text/markdown',
          buffer: Buffer.from(cvMarkdown, 'utf8'),
          module: 'ATS',
          entityType: 'CANDIDATE_RESUME',
          entityId: candidate.id,
          versionLabel: 'v1.0',
          changeNote: 'Auto-generated CV summary during candidate onboarding',
        },
        actor.id,
      );
      resumeFile = { ...uploadedCv.file, versions: [uploadedCv.version] };
      resumeFileVersionId = uploadedCv.version?.id ?? null;
    }

    const offerNdaMarkdown = this.buildSignedOfferAndNdaMarkdown({
      candidateFullName: candidate.fullName,
      candidateEmail: normalizedEmail,
      jobCode: candidate.job.code,
      jobDepartment: dto.department || candidate.job.department,
      offerTitle: approvedOffer.title || candidate.job.title,
      baseSalary: approvedOffer.baseSalary,
      currency: approvedOffer.currency,
      signingBonus: approvedOffer.signingBonus,
      equity: approvedOffer.equity,
      startDate: approvedOffer.startDate,
      terms: approvedOffer.terms,
      roleName: targetRoleRecord.name,
      onboardedByEmail: actor.email,
    });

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
          changeNote: 'Generated signed Offer & NDA letter upon onboarding',
        },
        actor.id,
      );
      ndaFile = { ...uploadedNda.file, versions: [uploadedNda.version] };
      ndaFileVersionId = uploadedNda.version?.id ?? null;
    }

    const temporaryPassword = dto.temporaryPassword || 'WelcomeSecOps123!';
    const passwordHash = await bcrypt.hash(temporaryPassword, 10);
    const shortSuffix = randomUUID().slice(0, 8).toUpperCase();
    const year = new Date().getFullYear();

    const result = await this.prisma.$transaction(async (tx) => {
      const now = new Date();

      // 1. Create internal User account
      const newUser = await tx.user.create({
        data: {
          email: normalizedEmail,
          fullName: candidate.fullName,
          passwordHash,
          department: dto.department?.trim() || candidate.job.department,
          jobTitle: dto.jobTitle?.trim() || approvedOffer.title || candidate.job.title,
          isActive: true,
          emailVerified: true,
        },
      });

      // 2. Assign RBAC Role via UserRole
      await tx.userRole.create({
        data: {
          userId: newUser.id,
          roleId: targetRoleRecord.id,
          assignedById: actor.id,
        },
      });

      // 3. Update AtsCandidate -> HIRED & AtsOffer -> ACCEPTED
      const updatedCandidate = await tx.atsCandidate.update({
        where: { id: candidate.id },
        data: {
          stage: CandidateStage.HIRED,
          onboardedUserId: newUser.id,
          onboardedAt: now,
          resumeFileId: resumeFile!.id,
          ndaFileId: ndaFile!.id,
        },
      });

      await tx.atsOffer.update({
        where: { id: approvedOffer.id },
        data: {
          status: OfferStatus.ACCEPTED,
          respondedAt: now,
          offerLetterFileId: approvedOffer.offerLetterFileId ?? ndaFile!.id,
        },
      });

      // 4. Find or create `/hr-onboarding` DmsFolder & archive CV + Offer/NDA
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
            isSystem: true,
            createdById: actor.id,
          },
        });
      }

      const cvDoc = await tx.dmsDocument.create({
        data: {
          folderId: hrFolder.id,
          code: `DOC-CV-${year}-${shortSuffix}`,
          title: `${candidate.fullName} — Curriculum Vitae (CV)`,
          description: `Archived CV record for onboarded employee ${candidate.fullName} (${normalizedEmail}).`,
          category: DocumentCategory.CV,
          mimeType: resumeFile!.mimeType,
          status: DocumentStatus.PUBLISHED,
          currentVersionLabel: 'v1.0',
          currentFileId: resumeFile!.id,
          tags: ['onboarding', 'cv', candidate.job.department.toLowerCase()],
          ownerId: actor.id,
          candidateId: candidate.id,
          publishedAt: now,
          versions: {
            create: {
              fileId: resumeFile!.id,
              fileVersionId: resumeFileVersionId,
              versionNumber: 1,
              versionLabel: 'v1.0',
              changeLog: 'Archived candidate CV upon onboarding',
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
          versions: true,
        },
      });

      const ndaDoc = await tx.dmsDocument.create({
        data: {
          folderId: hrFolder.id,
          code: `DOC-NDA-${year}-${shortSuffix}`,
          title: `${candidate.fullName} — Signed Offer & NDA`,
          description: `Executed compensation offer and confidentiality NDA for ${candidate.fullName} (${normalizedEmail}).`,
          category: DocumentCategory.NDA,
          mimeType: ndaFile!.mimeType,
          status: DocumentStatus.PUBLISHED,
          currentVersionLabel: 'v1.0',
          currentFileId: ndaFile!.id,
          tags: ['onboarding', 'nda', 'offer', candidate.job.department.toLowerCase()],
          ownerId: actor.id,
          candidateId: candidate.id,
          publishedAt: now,
          versions: {
            create: {
              fileId: ndaFile!.id,
              fileVersionId: ndaFileVersionId,
              versionNumber: 1,
              versionLabel: 'v1.0',
              changeLog: 'Archived signed Offer & NDA upon onboarding',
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
          versions: true,
        },
      });

      // Grant per-document ACLs: ADMIN for HR actor, READ for newly onboarded employee
      for (const doc of [cvDoc, ndaDoc]) {
        await tx.resourceAcl.upsert({
          where: {
            resourceType_resourceId_userId: {
              resourceType: 'DOCUMENT',
              resourceId: doc.id,
              userId: actor.id,
            },
          },
          update: {
            accessLevel: AccessLevel.ADMIN,
            grantedById: actor.id,
            deletedAt: null,
          },
          create: {
            resourceType: 'DOCUMENT',
            resourceId: doc.id,
            userId: actor.id,
            accessLevel: AccessLevel.ADMIN,
            grantedById: actor.id,
          },
        });

        await tx.resourceAcl.upsert({
          where: {
            resourceType_resourceId_userId: {
              resourceType: 'DOCUMENT',
              resourceId: doc.id,
              userId: newUser.id,
            },
          },
          update: {
            accessLevel: AccessLevel.READ,
            grantedById: actor.id,
            deletedAt: null,
          },
          create: {
            resourceType: 'DOCUMENT',
            resourceId: doc.id,
            userId: newUser.id,
            accessLevel: AccessLevel.READ,
            grantedById: actor.id,
          },
        });
      }

      return {
        user: {
          id: newUser.id,
          email: newUser.email,
          fullName: newUser.fullName,
          department: newUser.department,
          jobTitle: newUser.jobTitle,
          isActive: newUser.isActive,
          emailVerified: newUser.emailVerified,
          roles: [targetRoleRecord.name],
          createdAt: newUser.createdAt,
        },
        role: {
          id: targetRoleRecord.id,
          name: targetRoleRecord.name,
          displayName: targetRoleRecord.displayName,
        },
        candidate: updatedCandidate,
        archivedDocuments: [cvDoc, ndaDoc],
        temporaryPassword,
      };
    });

    // Best-effort Gitea Organization provisioning for newly onboarded employee
    if (this.giteaBridge) {
      try {
        const giteaRes = await this.giteaBridge.provisionUserAndGrantOrgAccess({
          userId: result.user.id,
          email: result.user.email,
          fullName: result.user.fullName,
          password: temporaryPassword,
          departmentCode: candidate.targetDepartmentId
            ? undefined
            : result.user.department ?? undefined,
        });
        if (giteaRes.giteaUsername) {
          await this.prisma.atsCandidate
            .update({
              where: { id: candidate.id },
              data: { giteaAccessGranted: true },
            })
            .catch(() => undefined);
        }
      } catch (err) {
        this.logger.warn(
          `Gitea onboarding access grant deferred for ${result.user.email}: ${(err as Error).message}`,
        );
      }
    }

    return result;
  }
}
