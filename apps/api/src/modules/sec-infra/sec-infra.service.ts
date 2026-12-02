import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import {
  AccessLevel,
  ApprovalEntityType,
  ApprovalStatus,
  DeployEnvironment,
  DeploymentStatus,
  DocumentCategory,
  DocumentStatus,
  GitRepoKind,
  PipelineStatus,
  QaSignOffStatus,
  ReleaseTrainStatus,
  SystemHealthStatus,
  SystemSyncStatus,
  VulnProjectRole,
  VulnProjectStatus,
  VulnSeverity,
  VulnStatus,
} from '@prisma/client';
import {
  ApprovalDecisionEventPayload,
  ApprovalEngineService,
  ApprovalEvents,
  AuthenticatedUser,
  GiteaBridgeService,
  PrismaService,
  RbacService,
  RedisService,
  StorageService,
} from '../../core';
import {
  calculateCvss31,
  computeDefaultSlaDeadline,
  scoreToSeverity,
} from './cvss.helper';
import {
  CreateManagedSystemDto,
  CreateSecCommentDto,
  CreateSecVulnerabilityDto,
  CreateSecurityGatePolicyDto,
  GenerateSecReportDto,
  RequestDeploymentDto,
  RequestSecVulnExceptionDto,
  RollbackDeploymentDto,
  UpdateManagedSystemDto,
  UpdateSecVulnerabilityDto,
  UpdateSecurityGatePolicyDto,
  UploadSecPocDto,
} from './dto/sec-infra.dto';

const ALLOWED_VULN_TRANSITIONS: Record<VulnStatus, VulnStatus[]> = {
  [VulnStatus.DRAFT]: [
    VulnStatus.OPEN,
    VulnStatus.IN_PROGRESS,
    VulnStatus.READY_FOR_RETEST,
    VulnStatus.CLOSED,
    VulnStatus.RISK_ACCEPTED,
  ],
  [VulnStatus.OPEN]: [
    VulnStatus.DRAFT,
    VulnStatus.IN_PROGRESS,
    VulnStatus.READY_FOR_RETEST,
    VulnStatus.CLOSED,
    VulnStatus.RISK_ACCEPTED,
  ],
  [VulnStatus.IN_PROGRESS]: [
    VulnStatus.OPEN,
    VulnStatus.READY_FOR_RETEST,
    VulnStatus.CLOSED,
    VulnStatus.RISK_ACCEPTED,
  ],
  [VulnStatus.READY_FOR_RETEST]: [
    VulnStatus.OPEN,
    VulnStatus.IN_PROGRESS,
    VulnStatus.CLOSED,
    VulnStatus.RISK_ACCEPTED,
  ],
  [VulnStatus.CLOSED]: [
    VulnStatus.OPEN,
    VulnStatus.IN_PROGRESS,
    VulnStatus.READY_FOR_RETEST,
  ],
  [VulnStatus.RISK_ACCEPTED]: [
    VulnStatus.OPEN,
    VulnStatus.IN_PROGRESS,
    VulnStatus.CLOSED,
  ],
};

const CANONICAL_MINIO_BUCKETS = [
  'secops-files',
  'dms-files',
  'vuln-pocs',
  'ci-artifacts',
  'ats-cvs',
] as const;

@Injectable()
export class SecInfraService {
  private readonly logger = new Logger(SecInfraService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly rbacService: RbacService,
    private readonly storageService: StorageService,
    private readonly approvalService: ApprovalEngineService,
    private readonly giteaBridge: GiteaBridgeService,
    private readonly redisService: RedisService,
  ) {}

  // ==========================================================================
  // INTERNAL CODE GENERATORS
  // ==========================================================================

  private async generateVulnCode(explicitCode?: string): Promise<string> {
    if (explicitCode && explicitCode.trim()) {
      const normalized = explicitCode.trim().toUpperCase();
      const existing = await this.prisma.vulnerability.findUnique({
        where: { code: normalized },
      });
      if (existing) {
        throw new ConflictException(`Vulnerability code "${normalized}" already exists`);
      }
      return normalized;
    }

    const year = new Date().getFullYear();
    const prefix = `VULN-${year}-`;
    const existingCodes = await this.prisma.vulnerability.findMany({
      where: { code: { startsWith: prefix } },
      select: { code: true },
    });

    let maxNum = 0;
    for (const item of existingCodes) {
      const parsed = Number.parseInt(item.code.slice(prefix.length), 10);
      if (!Number.isNaN(parsed) && parsed > maxNum) {
        maxNum = parsed;
      }
    }

    let candidateNum = maxNum + 1;
    while (true) {
      const candidate = `${prefix}${String(candidateNum).padStart(3, '0')}`;
      const conflict = await this.prisma.vulnerability.findUnique({
        where: { code: candidate },
      });
      if (!conflict) return candidate;
      candidateNum += 1;
    }
  }

  private async generateGateCode(explicitCode?: string): Promise<string> {
    if (explicitCode && explicitCode.trim()) {
      const normalized = explicitCode.trim().toUpperCase();
      const existing = await this.prisma.securityGatePolicy.findUnique({
        where: { code: normalized },
      });
      if (existing) {
        throw new ConflictException(`Security gate policy code "${normalized}" already exists`);
      }
      return normalized;
    }

    const prefix = 'GATE-SEC-';
    const count = await this.prisma.securityGatePolicy.count();
    let idx = count + 1;
    while (true) {
      const candidate = `${prefix}${String(idx).padStart(2, '0')}`;
      const conflict = await this.prisma.securityGatePolicy.findUnique({
        where: { code: candidate },
      });
      if (!conflict) return candidate;
      idx += 1;
    }
  }

  private async generateSystemCode(explicitCode?: string, name?: string): Promise<string> {
    if (explicitCode && explicitCode.trim()) {
      const normalized = explicitCode.trim().toUpperCase();
      const existing = await this.prisma.managedSystem.findUnique({
        where: { code: normalized },
      });
      if (existing) {
        throw new ConflictException(`Managed system code "${normalized}" already exists`);
      }
      return normalized;
    }

    const slugPart = (name || 'APP')
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 10);
    let idx = 1;
    while (true) {
      const candidate = idx === 1 ? `SYS-${slugPart}-PROD` : `SYS-${slugPart}-${idx}`;
      const conflict = await this.prisma.managedSystem.findUnique({
        where: { code: candidate },
      });
      if (!conflict) return candidate;
      idx += 1;
    }
  }

  private async generateDeploymentCode(isRollback = false): Promise<string> {
    const year = new Date().getFullYear();
    const prefix = isRollback ? `DEPLOY-${year}-RB-` : `DEPLOY-${year}-`;
    const existing = await this.prisma.systemDeployment.findMany({
      where: { code: { startsWith: prefix } },
      select: { code: true },
    });

    let maxNum = 0;
    for (const item of existing) {
      const parsed = Number.parseInt(item.code.slice(prefix.length), 10);
      if (!Number.isNaN(parsed) && parsed > maxNum) {
        maxNum = parsed;
      }
    }

    let candidateNum = maxNum + 1;
    while (true) {
      const candidate = `${prefix}${String(candidateNum).padStart(3, '0')}`;
      const conflict = await this.prisma.systemDeployment.findUnique({
        where: { code: candidate },
      });
      if (!conflict) return candidate;
      candidateNum += 1;
    }
  }

  private async generateReportDocCode(baseKey: string): Promise<string> {
    const cleanBase = `RPT-${baseKey}`
      .toUpperCase()
      .replace(/[^A-Z0-9_-]+/g, '-')
      .slice(0, 48);
    const existing = await this.prisma.dmsDocument.findUnique({
      where: { code: cleanBase },
    });
    if (!existing) return cleanBase;

    let idx = 2;
    while (true) {
      const candidate = `${cleanBase}-${idx}`;
      const conflict = await this.prisma.dmsDocument.findUnique({
        where: { code: candidate },
      });
      if (!conflict) return candidate;
      idx += 1;
    }
  }

  // ==========================================================================
  // DEPT 3: CYBER-SEC — OVERVIEW, VULNERABILITIES, POCS, GATES & REPORTS
  // ==========================================================================

  calculateCvssVector(vector: string) {
    return calculateCvss31(vector);
  }

  async getSecCatalog() {
    const [projects, repositories, users] = await Promise.all([
      this.prisma.vulnProject.findMany({
        where: { deletedAt: null },
        include: {
          repo: { select: { id: true, fullName: true, name: true, latestCommitSha: true } },
          lead: { select: { id: true, fullName: true, email: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.gitRepository.findMany({
        where: { deletedAt: null },
        select: {
          id: true,
          orgName: true,
          name: true,
          fullName: true,
          slug: true,
          repoKind: true,
          primaryLanguage: true,
          defaultBranch: true,
          latestCommitSha: true,
          latestCommitMsg: true,
          webUrl: true,
        },
        orderBy: [{ orgName: 'asc' }, { name: 'asc' }],
      }),
      this.prisma.user.findMany({
        where: { deletedAt: null, isActive: true },
        select: {
          id: true,
          fullName: true,
          email: true,
          department: true,
          jobTitle: true,
        },
        orderBy: { fullName: 'asc' },
      }),
    ]);

    return { projects, repositories, users };
  }

  async getSecOverview() {
    const now = new Date();
    const [vulnerabilities, repositories, activePolicies, projects, users] =
      await Promise.all([
        this.prisma.vulnerability.findMany({
          where: { deletedAt: null },
          include: {
            project: { select: { id: true, code: true, name: true } },
            repo: {
              select: {
                id: true,
                name: true,
                fullName: true,
                orgName: true,
                latestCommitSha: true,
              },
            },
            assignedTo: { select: { id: true, fullName: true, email: true } },
            reportedBy: { select: { id: true, fullName: true, email: true } },
          },
          orderBy: [{ cvssScore: 'desc' }, { createdAt: 'desc' }],
        }),
        this.prisma.gitRepository.findMany({
          where: { deletedAt: null },
          include: {
            department: { select: { id: true, code: true, name: true } },
          },
          orderBy: [{ orgName: 'asc' }, { name: 'asc' }],
        }),
        this.prisma.securityGatePolicy.findMany({
          where: { deletedAt: null, isActive: true },
        }),
        this.prisma.vulnProject.findMany({
          where: { deletedAt: null },
          select: { id: true, code: true, name: true, status: true, repoId: true },
          orderBy: { createdAt: 'desc' },
        }),
        this.prisma.user.findMany({
          where: { deletedAt: null, isActive: true },
          select: { id: true, fullName: true, email: true, department: true, jobTitle: true },
          orderBy: { fullName: 'asc' },
        }),
      ]);

    const bySeverity: Record<VulnSeverity, number> = {
      CRITICAL: 0,
      HIGH: 0,
      MEDIUM: 0,
      LOW: 0,
      INFO: 0,
    };
    const byStatus: Record<VulnStatus, number> = {
      DRAFT: 0,
      OPEN: 0,
      IN_PROGRESS: 0,
      READY_FOR_RETEST: 0,
      CLOSED: 0,
      RISK_ACCEPTED: 0,
    };

    let scoreSum = 0;
    let maxScore = 0;
    let overdueCount = 0;
    let dueSoonCount = 0;
    let onTrackCount = 0;

    const slaItems = vulnerabilities.map((v) => {
      bySeverity[v.severity] = (bySeverity[v.severity] ?? 0) + 1;
      byStatus[v.status] = (byStatus[v.status] ?? 0) + 1;
      scoreSum += v.cvssScore;
      if (v.cvssScore > maxScore) {
        maxScore = v.cvssScore;
      }

      const isResolved =
        v.status === VulnStatus.CLOSED || v.status === VulnStatus.RISK_ACCEPTED;
      const dueMs = v.slaDeadline ? new Date(v.slaDeadline).getTime() : null;
      const diffHours =
        dueMs !== null ? Math.round(((dueMs - now.getTime()) / 3_600_000) * 10) / 10 : null;
      const isOverdue = !isResolved && diffHours !== null && diffHours < 0;
      const isDueSoon = !isResolved && diffHours !== null && diffHours >= 0 && diffHours <= 72;

      if (!isResolved && diffHours !== null) {
        if (isOverdue) overdueCount += 1;
        else if (isDueSoon) dueSoonCount += 1;
        else onTrackCount += 1;
      }

      return {
        id: v.id,
        code: v.code,
        title: v.title,
        severity: v.severity,
        cvssScore: v.cvssScore,
        cvssVector: v.cvssVector,
        status: v.status,
        slaDeadline: v.slaDeadline,
        remainingHours: diffHours,
        isOverdue,
        isDueSoon,
        isResolved,
        commitSha: v.commitSha,
        filePath: v.filePath,
        project: v.project,
        repo: v.repo,
        assignedTo: v.assignedTo,
      };
    });

    slaItems.sort((a, b) => {
      if (a.isOverdue !== b.isOverdue) return a.isOverdue ? -1 : 1;
      if (a.isResolved !== b.isResolved) return a.isResolved ? 1 : -1;
      const aTime = a.slaDeadline ? new Date(a.slaDeadline).getTime() : Number.MAX_SAFE_INTEGER;
      const bTime = b.slaDeadline ? new Date(b.slaDeadline).getTime() : Number.MAX_SAFE_INTEGER;
      return aTime - bTime;
    });

    const activeCount =
      byStatus.OPEN + byStatus.IN_PROGRESS + byStatus.READY_FOR_RETEST;
    const slaTrackedTotal = overdueCount + dueSoonCount + onTrackCount + byStatus.CLOSED;
    const compliancePercent =
      slaTrackedTotal > 0
        ? Math.round(((slaTrackedTotal - overdueCount) / slaTrackedTotal) * 1000) / 10
        : 100;

    const repositorySummary = repositories.map((repo) => {
      const repoVulns = vulnerabilities.filter((v) => v.repoId === repo.id);
      const openVulns = repoVulns.filter(
        (v) => v.status !== VulnStatus.CLOSED && v.status !== VulnStatus.RISK_ACCEPTED,
      );
      const openCritical = openVulns.filter((v) => v.severity === VulnSeverity.CRITICAL).length;
      const openHigh = openVulns.filter((v) => v.severity === VulnSeverity.HIGH).length;
      const openMedium = openVulns.filter((v) => v.severity === VulnSeverity.MEDIUM).length;
      const openLow = openVulns.filter((v) => v.severity === VulnSeverity.LOW).length;
      const resolvedCount = repoVulns.length - openVulns.length;

      const gateBlocked = activePolicies.some(
        (p) =>
          (p.blockPrMerge || p.blockProdDeploy) &&
          (openCritical > p.maxCriticalVulns || openHigh > p.maxHighVulns),
      );

      return {
        repoId: repo.id,
        name: repo.name,
        fullName: repo.fullName,
        orgName: repo.orgName,
        repoKind: repo.repoKind,
        departmentCode: repo.department.code,
        latestCommitSha: repo.latestCommitSha,
        totalVulns: repoVulns.length,
        openVulns: openVulns.length,
        openCritical,
        openHigh,
        openMedium,
        openLow,
        resolvedCount,
        gateBlocked,
      };
    });

    return {
      cvssDistribution: {
        bySeverity,
        total: vulnerabilities.length,
        averageScore:
          vulnerabilities.length > 0
            ? Math.round((scoreSum / vulnerabilities.length) * 10) / 10
            : 0,
        maxScore,
      },
      lifecycleCounts: {
        active: activeCount,
        draft: byStatus.DRAFT,
        closed: byStatus.CLOSED,
        riskAccepted: byStatus.RISK_ACCEPTED,
        byStatus,
      },
      slaSummary: {
        compliancePercent,
        overdueCount,
        dueSoonCount,
        onTrackCount,
        items: slaItems,
      },
      repositorySummary,
      activeGatesCount: activePolicies.length,
      projects,
      repositories: repositories.map((r) => ({
        id: r.id,
        name: r.name,
        fullName: r.fullName,
        orgName: r.orgName,
        repoKind: r.repoKind,
        latestCommitSha: r.latestCommitSha,
        defaultBranch: r.defaultBranch,
      })),
      assignableUsers: users,
    };
  }

  private async enrichPocList(
    pocs: Array<{
      id: string;
      vulnerabilityId: string;
      fileId: string;
      caption: string | null;
      createdAt: Date;
      file: {
        id: string;
        originalName: string;
        mimeType: string;
        sizeBytes: number;
        currentVersion: number;
      };
      uploadedBy: { id: string; email: string; fullName: string };
    }>,
  ) {
    return Promise.all(
      pocs.map(async (poc) => {
        try {
          const presigned = await this.storageService.getPresignedDownloadUrl(poc.fileId);
          return {
            ...poc,
            downloadUrl: presigned.downloadUrl,
            fileName: presigned.fileName,
            mimeType: presigned.mimeType,
            sizeBytes: presigned.sizeBytes,
          };
        } catch {
          return {
            ...poc,
            downloadUrl: null,
            fileName: poc.file.originalName,
            mimeType: poc.file.mimeType,
            sizeBytes: poc.file.sizeBytes,
          };
        }
      }),
    );
  }

  async listSecVulnerabilities(filters?: {
    projectId?: string;
    repoId?: string;
    severity?: VulnSeverity;
    status?: VulnStatus;
    search?: string;
  }) {
    const vulns = await this.prisma.vulnerability.findMany({
      where: {
        deletedAt: null,
        ...(filters?.projectId ? { projectId: filters.projectId } : {}),
        ...(filters?.repoId ? { repoId: filters.repoId } : {}),
        ...(filters?.severity ? { severity: filters.severity } : {}),
        ...(filters?.status ? { status: filters.status } : {}),
        ...(filters?.search
          ? {
              OR: [
                { code: { contains: filters.search, mode: 'insensitive' } },
                { title: { contains: filters.search, mode: 'insensitive' } },
                { filePath: { contains: filters.search, mode: 'insensitive' } },
                { commitSha: { contains: filters.search, mode: 'insensitive' } },
                { cweId: { contains: filters.search, mode: 'insensitive' } },
                { affectedAsset: { contains: filters.search, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      include: {
        project: {
          select: {
            id: true,
            code: true,
            name: true,
            clientName: true,
            status: true,
            repoId: true,
          },
        },
        repo: {
          select: {
            id: true,
            name: true,
            fullName: true,
            orgName: true,
            latestCommitSha: true,
            webUrl: true,
          },
        },
        pullRequest: {
          select: {
            id: true,
            giteaPrNumber: true,
            title: true,
            status: true,
            sourceBranch: true,
          },
        },
        pipeline: {
          select: { id: true, code: true, status: true },
        },
        reportedBy: { select: { id: true, email: true, fullName: true } },
        assignedTo: { select: { id: true, email: true, fullName: true } },
        verifiedBy: { select: { id: true, email: true, fullName: true } },
        approvalRequest: {
          include: {
            workflow: true,
            requester: { select: { id: true, email: true, fullName: true } },
            logs: {
              where: { deletedAt: null },
              orderBy: { createdAt: 'asc' },
              include: {
                actor: { select: { id: true, email: true, fullName: true } },
              },
            },
          },
        },
        pocFiles: {
          where: { deletedAt: null },
          orderBy: { createdAt: 'desc' },
          include: {
            file: {
              select: {
                id: true,
                originalName: true,
                mimeType: true,
                sizeBytes: true,
                currentVersion: true,
              },
            },
            uploadedBy: { select: { id: true, email: true, fullName: true } },
          },
        },
        comments: {
          where: { deletedAt: null },
          orderBy: { createdAt: 'asc' },
          include: {
            author: {
              select: {
                id: true,
                email: true,
                fullName: true,
                department: true,
                jobTitle: true,
              },
            },
          },
        },
      },
      orderBy: [{ cvssScore: 'desc' }, { createdAt: 'desc' }],
    });

    return Promise.all(
      vulns.map(async (v) => {
        const enrichedPocs = await this.enrichPocList(v.pocFiles);
        return {
          ...v,
          pocFiles: enrichedPocs,
          pocCount: enrichedPocs.length,
          commentCount: v.comments.length,
        };
      }),
    );
  }

  async getSecVulnerabilityById(id: string) {
    const items = await this.listSecVulnerabilities();
    const match = items.find((item) => item.id === id || item.code === id);
    if (!match) {
      throw new NotFoundException(`Vulnerability "${id}" not found`);
    }
    return match;
  }

  private async resolveTargetVulnProject(
    explicitProjectId: string | undefined,
    repoId: string | undefined,
    actor: AuthenticatedUser,
  ): Promise<string> {
    if (explicitProjectId) {
      const proj = await this.prisma.vulnProject.findFirst({
        where: { id: explicitProjectId, deletedAt: null },
      });
      if (!proj) {
        throw new NotFoundException(`VulnProject "${explicitProjectId}" not found`);
      }
      return proj.id;
    }

    if (repoId) {
      const repoProj = await this.prisma.vulnProject.findFirst({
        where: { repoId, deletedAt: null },
        orderBy: { createdAt: 'desc' },
      });
      if (repoProj) return repoProj.id;
    }

    const firstProj = await this.prisma.vulnProject.findFirst({
      where: { deletedAt: null },
      orderBy: { createdAt: 'asc' },
    });
    if (firstProj) return firstProj.id;

    const secDept = await this.prisma.department.findFirst({
      where: { code: 'CYBER-SEC', deletedAt: null },
    });
    const created = await this.prisma.vulnProject.create({
      data: {
        code: 'PRJ-2026-SEC-AUTO',
        name: 'CYBER-SEC Continuous AppSec Assessment',
        departmentId: secDept?.id ?? null,
        repoId: repoId ?? null,
        status: VulnProjectStatus.ACTIVE,
        leadId: actor.id,
        createdById: actor.id,
      },
    });
    return created.id;
  }

  async createSecVulnerability(dto: CreateSecVulnerabilityDto, user: AuthenticatedUser) {
    if (dto.status === VulnStatus.RISK_ACCEPTED) {
      throw new BadRequestException(
        'Cannot create a vulnerability directly as RISK_ACCEPTED. Submit a VULN_EXCEPTION approval request after logging the finding.',
      );
    }

    const projectId = await this.resolveTargetVulnProject(
      dto.projectId,
      dto.repoId,
      user,
    );

    let resolvedCommitSha = dto.commitSha?.trim() || null;
    if (dto.repoId) {
      const repo = await this.prisma.gitRepository.findFirst({
        where: { id: dto.repoId, deletedAt: null },
      });
      if (!repo) {
        throw new NotFoundException(`GitRepository "${dto.repoId}" not found`);
      }
      if (!resolvedCommitSha && repo.latestCommitSha) {
        resolvedCommitSha = repo.latestCommitSha;
      }
    }

    if (dto.assignedToId) {
      const assignee = await this.prisma.user.findFirst({
        where: { id: dto.assignedToId, deletedAt: null },
      });
      if (!assignee) {
        throw new NotFoundException(`Assigned user "${dto.assignedToId}" not found`);
      }
    }

    let cvssVector: string | null = null;
    let cvssScore = 0;
    let severity: VulnSeverity = dto.severity ?? VulnSeverity.MEDIUM;

    if (dto.cvssVector && dto.cvssVector.trim()) {
      const calc = calculateCvss31(dto.cvssVector);
      cvssVector = calc.vector;
      cvssScore = dto.cvssScore !== undefined ? dto.cvssScore : calc.score;
      severity = dto.severity ?? calc.severity;
    } else if (dto.cvssScore !== undefined) {
      cvssScore = dto.cvssScore;
      severity = dto.severity ?? scoreToSeverity(dto.cvssScore);
    }

    const slaDeadline = dto.slaDeadline
      ? new Date(dto.slaDeadline)
      : computeDefaultSlaDeadline(severity);
    const code = await this.generateVulnCode(dto.code);
    const initialStatus = dto.status ?? VulnStatus.OPEN;

    const created = await this.prisma.vulnerability.create({
      data: {
        projectId,
        repoId: dto.repoId ?? null,
        pullRequestId: dto.pullRequestId ?? null,
        pipelineId: dto.pipelineId ?? null,
        commitSha: resolvedCommitSha,
        filePath: dto.filePath?.trim() || null,
        code,
        title: dto.title.trim(),
        description: dto.description.trim(),
        impact: dto.impact?.trim() || null,
        remediation: dto.remediation?.trim() || null,
        references: dto.references?.trim() || null,
        affectedAsset: dto.affectedAsset?.trim() || null,
        cweId: dto.cweId?.trim() || null,
        owaspCategory: dto.owaspCategory?.trim() || null,
        cvssVector,
        cvssScore,
        severity,
        status: initialStatus,
        slaDeadline,
        reportedById: user.id,
        assignedToId: dto.assignedToId ?? null,
        resolvedAt: initialStatus === VulnStatus.CLOSED ? new Date() : null,
        verifiedById: initialStatus === VulnStatus.CLOSED ? user.id : null,
      },
    });

    return this.getSecVulnerabilityById(created.id);
  }

  async updateSecVulnerability(
    id: string,
    dto: UpdateSecVulnerabilityDto,
    user: AuthenticatedUser,
  ) {
    const vuln = await this.prisma.vulnerability.findFirst({
      where: { id, deletedAt: null },
    });
    if (!vuln) {
      throw new NotFoundException(`Vulnerability "${id}" not found`);
    }

    if (dto.status !== undefined && dto.status !== vuln.status) {
      const allowedNext = ALLOWED_VULN_TRANSITIONS[vuln.status] ?? [];
      if (!allowedNext.includes(dto.status)) {
        throw new BadRequestException(
          `Invalid vulnerability lifecycle transition from ${vuln.status} to ${dto.status}`,
        );
      }

      if (dto.status === VulnStatus.RISK_ACCEPTED) {
        const isApproved = await this.approvalService.isEntityApproved(
          ApprovalEntityType.VULN_EXCEPTION,
          vuln.id,
        );
        if (!isApproved) {
          throw new BadRequestException(
            'Cannot mark vulnerability as RISK_ACCEPTED without an APPROVED VULN_EXCEPTION request from the Polymorphic Approval Engine.',
          );
        }
      }
    }

    if (dto.projectId) {
      const proj = await this.prisma.vulnProject.findFirst({
        where: { id: dto.projectId, deletedAt: null },
      });
      if (!proj) {
        throw new NotFoundException(`VulnProject "${dto.projectId}" not found`);
      }
    }

    if (dto.repoId) {
      const repo = await this.prisma.gitRepository.findFirst({
        where: { id: dto.repoId, deletedAt: null },
      });
      if (!repo) {
        throw new NotFoundException(`GitRepository "${dto.repoId}" not found`);
      }
    }

    let cvssVector = vuln.cvssVector;
    let cvssScore = vuln.cvssScore;
    let severity = vuln.severity;

    if (dto.cvssVector !== undefined) {
      if (dto.cvssVector && dto.cvssVector.trim()) {
        const calc = calculateCvss31(dto.cvssVector);
        cvssVector = calc.vector;
        cvssScore = dto.cvssScore !== undefined ? dto.cvssScore : calc.score;
        severity = dto.severity ?? calc.severity;
      } else {
        cvssVector = null;
        if (dto.cvssScore !== undefined) {
          cvssScore = dto.cvssScore;
          severity = dto.severity ?? scoreToSeverity(dto.cvssScore);
        } else if (dto.severity !== undefined) {
          severity = dto.severity;
        }
      }
    } else if (dto.cvssScore !== undefined) {
      cvssScore = dto.cvssScore;
      severity = dto.severity ?? scoreToSeverity(dto.cvssScore);
    } else if (dto.severity !== undefined) {
      severity = dto.severity;
    }

    const nextStatus = dto.status ?? vuln.status;
    let resolvedAt = vuln.resolvedAt;
    let verifiedById = vuln.verifiedById;

    if (dto.status && dto.status !== vuln.status) {
      if (dto.status === VulnStatus.CLOSED) {
        resolvedAt = new Date();
        verifiedById = user.id;
      } else if (dto.status === VulnStatus.RISK_ACCEPTED) {
        resolvedAt = vuln.resolvedAt ?? new Date();
      } else {
        resolvedAt = null;
      }
    }

    await this.prisma.vulnerability.update({
      where: { id: vuln.id },
      data: {
        ...(dto.projectId !== undefined ? { projectId: dto.projectId } : {}),
        ...(dto.repoId !== undefined ? { repoId: dto.repoId } : {}),
        ...(dto.commitSha !== undefined
          ? { commitSha: dto.commitSha?.trim() || null }
          : {}),
        ...(dto.filePath !== undefined
          ? { filePath: dto.filePath?.trim() || null }
          : {}),
        ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
        ...(dto.description !== undefined ? { description: dto.description.trim() } : {}),
        ...(dto.impact !== undefined ? { impact: dto.impact?.trim() || null } : {}),
        ...(dto.remediation !== undefined
          ? { remediation: dto.remediation?.trim() || null }
          : {}),
        ...(dto.references !== undefined
          ? { references: dto.references?.trim() || null }
          : {}),
        ...(dto.affectedAsset !== undefined
          ? { affectedAsset: dto.affectedAsset?.trim() || null }
          : {}),
        ...(dto.cweId !== undefined ? { cweId: dto.cweId?.trim() || null } : {}),
        ...(dto.owaspCategory !== undefined
          ? { owaspCategory: dto.owaspCategory?.trim() || null }
          : {}),
        cvssVector,
        cvssScore,
        severity,
        status: nextStatus,
        ...(dto.slaDeadline !== undefined
          ? { slaDeadline: dto.slaDeadline ? new Date(dto.slaDeadline) : null }
          : {}),
        ...(dto.assignedToId !== undefined ? { assignedToId: dto.assignedToId } : {}),
        resolvedAt,
        verifiedById,
      },
    });

    return this.getSecVulnerabilityById(vuln.id);
  }

  async uploadSecPoc(vulnId: string, dto: UploadSecPocDto, user: AuthenticatedUser) {
    const vuln = await this.prisma.vulnerability.findFirst({
      where: { id: vulnId, deletedAt: null },
    });
    if (!vuln) {
      throw new NotFoundException(`Vulnerability "${vulnId}" not found`);
    }

    let targetFileId: string;
    const fileName = dto.fileName?.trim() || `${vuln.code.toLowerCase()}-poc.txt`;
    const mimeType = dto.mimeType?.trim() || 'text/plain';

    if (dto.base64Content || dto.content) {
      const buffer = dto.base64Content
        ? Buffer.from(dto.base64Content.replace(/^data:[^;]+;base64,/, ''), 'base64')
        : Buffer.from(dto.content ?? '', 'utf8');

      if (buffer.length === 0) {
        throw new BadRequestException('PoC evidence payload cannot be empty');
      }

      const uploaded = await this.storageService.uploadBuffer(
        {
          fileName,
          mimeType,
          buffer,
          module: 'VULN',
          entityType: 'VULNERABILITY',
          entityId: vuln.id,
          changeNote: dto.caption || `PoC evidence for ${vuln.code}`,
        },
        user.id,
      );
      targetFileId = uploaded.file.id;
    } else if (dto.fileId) {
      const existingFile = await this.prisma.storedFile.findFirst({
        where: { id: dto.fileId, deletedAt: null },
      });
      if (!existingFile) {
        throw new NotFoundException(`StoredFile "${dto.fileId}" not found`);
      }
      await this.storageService.confirmVersionUploaded(existingFile.id).catch(() => null);
      targetFileId = existingFile.id;
    } else {
      throw new BadRequestException(
        'Provide PoC evidence via base64Content, content, or fileId',
      );
    }

    const poc = await this.prisma.vulnerabilityPoc.upsert({
      where: {
        vulnerabilityId_fileId: {
          vulnerabilityId: vuln.id,
          fileId: targetFileId,
        },
      },
      update: {
        caption: dto.caption?.trim() || null,
        uploadedById: user.id,
        deletedAt: null,
      },
      create: {
        vulnerabilityId: vuln.id,
        fileId: targetFileId,
        caption: dto.caption?.trim() || null,
        uploadedById: user.id,
      },
      include: {
        file: {
          select: {
            id: true,
            originalName: true,
            mimeType: true,
            sizeBytes: true,
            currentVersion: true,
          },
        },
        uploadedBy: { select: { id: true, email: true, fullName: true } },
      },
    });

    const [enriched] = await this.enrichPocList([poc]);
    return enriched;
  }

  async addSecComment(vulnId: string, dto: CreateSecCommentDto, user: AuthenticatedUser) {
    const vuln = await this.prisma.vulnerability.findFirst({
      where: { id: vulnId, deletedAt: null },
    });
    if (!vuln) {
      throw new NotFoundException(`Vulnerability "${vulnId}" not found`);
    }

    return this.prisma.vulnerabilityComment.create({
      data: {
        vulnerabilityId: vuln.id,
        authorId: user.id,
        content: dto.content.trim(),
        isInternal: dto.isInternal ?? false,
      },
      include: {
        author: {
          select: {
            id: true,
            email: true,
            fullName: true,
            department: true,
            jobTitle: true,
          },
        },
      },
    });
  }

  async requestSecVulnException(
    vulnId: string,
    dto: RequestSecVulnExceptionDto,
    user: AuthenticatedUser,
  ) {
    const vuln = await this.prisma.vulnerability.findFirst({
      where: { id: vulnId, deletedAt: null },
      include: {
        project: { select: { id: true, code: true, name: true } },
        repo: { select: { id: true, fullName: true } },
      },
    });
    if (!vuln) {
      throw new NotFoundException(`Vulnerability "${vulnId}" not found`);
    }

    if (vuln.status === VulnStatus.RISK_ACCEPTED) {
      throw new BadRequestException('Vulnerability is already marked as RISK_ACCEPTED');
    }

    const existingPending = await this.prisma.approvalRequest.findFirst({
      where: {
        entityType: ApprovalEntityType.VULN_EXCEPTION,
        entityId: vuln.id,
        status: ApprovalStatus.PENDING,
        deletedAt: null,
      },
    });
    if (existingPending) {
      throw new BadRequestException(
        `A pending VULN_EXCEPTION request (${existingPending.id}) already exists for ${vuln.code}`,
      );
    }

    const approvalRequest = await this.approvalService.createRequest(
      {
        entityType: ApprovalEntityType.VULN_EXCEPTION,
        entityId: vuln.id,
        title: `Risk Acceptance Exception: [${vuln.code}] ${vuln.title}`,
        summary: dto.justification.trim(),
        context: {
          vulnerabilityId: vuln.id,
          vulnCode: vuln.code,
          title: vuln.title,
          severity: vuln.severity,
          cvssScore: vuln.cvssScore,
          cvssVector: vuln.cvssVector,
          repoFullName: vuln.repo?.fullName ?? null,
          commitSha: vuln.commitSha,
          filePath: vuln.filePath,
          projectId: vuln.projectId,
          projectCode: vuln.project.code,
          projectName: vuln.project.name,
          justification: dto.justification.trim(),
          compensatingControls: dto.compensatingControls?.trim() || null,
        },
      },
      user.id,
    );

    const secDept = await this.prisma.department.findFirst({
      where: { code: 'CYBER-SEC', deletedAt: null },
    });
    if (secDept) {
      await this.prisma.approvalRequest
        .update({
          where: { id: approvalRequest.id },
          data: { departmentId: secDept.id },
        })
        .catch(() => undefined);
    }

    const updatedVuln = await this.prisma.vulnerability.update({
      where: { id: vuln.id },
      data: {
        riskJustification: dto.justification.trim(),
        approvalRequestId: approvalRequest.id,
      },
      include: {
        project: { select: { id: true, code: true, name: true } },
        repo: { select: { id: true, fullName: true, name: true } },
        approvalRequest: true,
      },
    });

    return {
      vulnerability: updatedVuln,
      approvalRequest,
    };
  }

  @OnEvent(ApprovalEvents.VULN_EXCEPTION_APPROVED)
  async onVulnExceptionApproved(payload: ApprovalDecisionEventPayload): Promise<void> {
    if (payload.entityType !== ApprovalEntityType.VULN_EXCEPTION) return;
    try {
      await this.prisma.vulnerability.updateMany({
        where: {
          id: payload.entityId,
          deletedAt: null,
          status: { not: VulnStatus.RISK_ACCEPTED },
        },
        data: {
          status: VulnStatus.RISK_ACCEPTED,
          resolvedAt: payload.decidedAt ?? new Date(),
          approvalRequestId: payload.requestId,
        },
      });
    } catch (err) {
      this.logger.warn(
        `SecInfraService VULN_EXCEPTION_APPROVED sync warning: ${(err as Error).message}`,
      );
    }
  }

  // ==========================================================================
  // CYBER-SEC: CI/CD SECURITY GATES & LIVE SEMGREP RULES FROM GITEA
  // ==========================================================================

  async listSecurityGates() {
    const [policies, ruleRepos, allRepos, openVulns] = await Promise.all([
      this.prisma.securityGatePolicy.findMany({
        where: { deletedAt: null },
        include: {
          department: { select: { id: true, code: true, name: true } },
          ruleRepo: {
            select: {
              id: true,
              name: true,
              fullName: true,
              orgName: true,
              defaultBranch: true,
              latestCommitSha: true,
              webUrl: true,
            },
          },
          createdBy: { select: { id: true, fullName: true, email: true } },
        },
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.gitRepository.findMany({
        where: { deletedAt: null, repoKind: GitRepoKind.SECURITY_RULES },
        include: {
          department: { select: { id: true, code: true, name: true } },
        },
        orderBy: { name: 'asc' },
      }),
      this.prisma.gitRepository.findMany({
        where: { deletedAt: null },
        include: {
          department: { select: { id: true, code: true, name: true } },
        },
        orderBy: [{ orgName: 'asc' }, { name: 'asc' }],
      }),
      this.prisma.vulnerability.findMany({
        where: {
          deletedAt: null,
          status: { notIn: [VulnStatus.CLOSED, VulnStatus.RISK_ACCEPTED] },
        },
        select: {
          id: true,
          code: true,
          title: true,
          repoId: true,
          severity: true,
          cvssScore: true,
          status: true,
          filePath: true,
          commitSha: true,
        },
      }),
    ]);

    const enrichedRuleRepos = await Promise.all(
      ruleRepos.map(async (repo) => {
        try {
          const ref = repo.defaultBranch || 'main';
          const [tree, commits] = await Promise.all([
            this.giteaBridge.getRepoFileTree(repo.orgName, repo.name, ref),
            this.giteaBridge.getRepoCommits(repo.orgName, repo.name, ref, 10),
          ]);

          const ruleBlobEntries = tree.entries.filter(
            (e) =>
              e.type === 'blob' &&
              (/\.(ya?ml|json|md)$/i.test(e.path) || e.path.startsWith('rules/')),
          );

          const ruleFiles = await Promise.all(
            ruleBlobEntries.slice(0, 15).map(async (entry) => {
              try {
                const blob = await this.giteaBridge.getRepoFileContent(
                  repo.orgName,
                  repo.name,
                  entry.path,
                  ref,
                );
                return {
                  path: blob.path,
                  name: blob.name,
                  sha: blob.sha,
                  size: blob.size,
                  content: blob.content,
                  isRuleYaml: /\.(ya?ml)$/i.test(blob.path),
                };
              } catch {
                return null;
              }
            }),
          );

          return {
            ...repo,
            liveTreeSha: tree.commitSha,
            ruleFiles: ruleFiles.filter((f): f is NonNullable<typeof f> => f !== null),
            recentCommits: commits.map((c) => ({
              sha: c.sha,
              message: c.commit?.message?.split('\n')[0] ?? '',
              authorName: c.commit?.author?.name ?? 'secopsadmin',
              date: c.commit?.author?.date ?? null,
            })),
          };
        } catch (err) {
          this.logger.warn(
            `Live Gitea rule fetch fallback for ${repo.fullName}: ${(err as Error).message}`,
          );
          return {
            ...repo,
            liveTreeSha: repo.latestCommitSha,
            ruleFiles: [],
            recentCommits: [],
          };
        }
      }),
    );

    const activePolicies = policies.filter((p) => p.isActive);
    const evaluations = allRepos
      .filter((r) => r.repoKind === GitRepoKind.APPLICATION)
      .map((repo) => this.buildRepoGateEvaluation(repo, openVulns, activePolicies));

    return {
      policies,
      ruleRepositories: enrichedRuleRepos,
      evaluations,
      allRepositories: allRepos.map((r) => ({
        id: r.id,
        name: r.name,
        fullName: r.fullName,
        orgName: r.orgName,
        repoKind: r.repoKind,
      })),
    };
  }

  private buildRepoGateEvaluation(
    repo: {
      id: string;
      name: string;
      fullName: string;
      orgName: string;
      repoKind: GitRepoKind;
      latestCommitSha: string | null;
      latestBuildStatus: PipelineStatus;
    },
    openVulns: Array<{
      id: string;
      code: string;
      title: string;
      repoId: string | null;
      severity: VulnSeverity;
      cvssScore: number;
      status: VulnStatus;
      filePath: string | null;
      commitSha: string | null;
    }>,
    activePolicies: Array<{
      id: string;
      code: string;
      name: string;
      maxCriticalVulns: number;
      maxHighVulns: number;
      blockPrMerge: boolean;
      blockProdDeploy: boolean;
      requireSastPass: boolean;
    }>,
  ) {
    const repoVulns = openVulns.filter((v) => v.repoId === repo.id);
    const openCritical = repoVulns.filter((v) => v.severity === VulnSeverity.CRITICAL).length;
    const openHigh = repoVulns.filter((v) => v.severity === VulnSeverity.HIGH).length;

    const prBlockingReasons: string[] = [];
    const cdBlockingReasons: string[] = [];

    for (const pol of activePolicies) {
      if (pol.blockPrMerge) {
        if (openCritical > pol.maxCriticalVulns) {
          prBlockingReasons.push(
            `[${pol.code}] ${openCritical} open CRITICAL > max ${pol.maxCriticalVulns}`,
          );
        }
        if (openHigh > pol.maxHighVulns) {
          prBlockingReasons.push(
            `[${pol.code}] ${openHigh} open HIGH > max ${pol.maxHighVulns}`,
          );
        }
      }
      if (pol.blockProdDeploy && openCritical > pol.maxCriticalVulns) {
        cdBlockingReasons.push(
          `[${pol.code}] ${openCritical} open CRITICAL > max ${pol.maxCriticalVulns}`,
        );
      }
    }

    return {
      repoId: repo.id,
      name: repo.name,
      fullName: repo.fullName,
      orgName: repo.orgName,
      latestCommitSha: repo.latestCommitSha,
      latestBuildStatus: repo.latestBuildStatus,
      openCriticalVulns: openCritical,
      openHighVulns: openHigh,
      totalOpenVulns: repoVulns.length,
      prMergeAllowed: prBlockingReasons.length === 0,
      prodDeployAllowed: cdBlockingReasons.length === 0,
      prBlockingReasons,
      cdBlockingReasons,
      findings: repoVulns,
    };
  }

  async evaluateSecurityGateForRepo(repoIdentifier: string) {
    const trimmed = (repoIdentifier || '').trim();
    const repo = await this.prisma.gitRepository.findFirst({
      where: {
        deletedAt: null,
        OR: [{ id: trimmed }, { fullName: trimmed }, { name: trimmed }, { slug: trimmed }],
      },
    });
    if (!repo) {
      throw new NotFoundException(`GitRepository "${repoIdentifier}" not found`);
    }

    const [activePolicies, openVulns] = await Promise.all([
      this.prisma.securityGatePolicy.findMany({
        where: { deletedAt: null, isActive: true },
      }),
      this.prisma.vulnerability.findMany({
        where: {
          repoId: repo.id,
          deletedAt: null,
          status: { notIn: [VulnStatus.CLOSED, VulnStatus.RISK_ACCEPTED] },
        },
        select: {
          id: true,
          code: true,
          title: true,
          repoId: true,
          severity: true,
          cvssScore: true,
          status: true,
          filePath: true,
          commitSha: true,
        },
      }),
    ]);

    return this.buildRepoGateEvaluation(repo, openVulns, activePolicies);
  }

  async createSecurityGatePolicy(
    dto: CreateSecurityGatePolicyDto,
    user: AuthenticatedUser,
  ) {
    const secDept = await this.prisma.department.findFirst({
      where: { code: 'CYBER-SEC', deletedAt: null },
    });

    let ruleRepoId = dto.ruleRepoId ?? null;
    if (!ruleRepoId) {
      const defaultRuleRepo = await this.prisma.gitRepository.findFirst({
        where: {
          deletedAt: null,
          OR: [
            { fullName: 'cyber-sec/semgrep-security-rules' },
            { repoKind: GitRepoKind.SECURITY_RULES },
          ],
        },
      });
      ruleRepoId = defaultRuleRepo?.id ?? null;
    }

    const code = await this.generateGateCode(dto.code);

    return this.prisma.securityGatePolicy.create({
      data: {
        code,
        name: dto.name.trim(),
        description: dto.description?.trim() || null,
        departmentId: secDept?.id ?? null,
        ruleRepoId,
        maxCriticalVulns: dto.maxCriticalVulns ?? 0,
        maxHighVulns: dto.maxHighVulns ?? 0,
        blockPrMerge: dto.blockPrMerge ?? true,
        blockProdDeploy: dto.blockProdDeploy ?? true,
        requireSastPass: dto.requireSastPass ?? true,
        isActive: dto.isActive ?? true,
        createdById: user.id,
      },
      include: {
        department: { select: { id: true, code: true, name: true } },
        ruleRepo: { select: { id: true, name: true, fullName: true, orgName: true } },
        createdBy: { select: { id: true, fullName: true, email: true } },
      },
    });
  }

  async updateSecurityGatePolicy(id: string, dto: UpdateSecurityGatePolicyDto) {
    const existing = await this.prisma.securityGatePolicy.findFirst({
      where: { id, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException(`SecurityGatePolicy "${id}" not found`);
    }

    return this.prisma.securityGatePolicy.update({
      where: { id: existing.id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.description !== undefined
          ? { description: dto.description?.trim() || null }
          : {}),
        ...(dto.ruleRepoId !== undefined ? { ruleRepoId: dto.ruleRepoId } : {}),
        ...(dto.maxCriticalVulns !== undefined
          ? { maxCriticalVulns: dto.maxCriticalVulns }
          : {}),
        ...(dto.maxHighVulns !== undefined ? { maxHighVulns: dto.maxHighVulns } : {}),
        ...(dto.blockPrMerge !== undefined ? { blockPrMerge: dto.blockPrMerge } : {}),
        ...(dto.blockProdDeploy !== undefined
          ? { blockProdDeploy: dto.blockProdDeploy }
          : {}),
        ...(dto.requireSastPass !== undefined
          ? { requireSastPass: dto.requireSastPass }
          : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      },
      include: {
        department: { select: { id: true, code: true, name: true } },
        ruleRepo: { select: { id: true, name: true, fullName: true, orgName: true } },
        createdBy: { select: { id: true, fullName: true, email: true } },
      },
    });
  }

  // ==========================================================================
  // CYBER-SEC: SECURITY ASSESSMENT REPORTS -> MINIO + CORPORATE DMS
  // ==========================================================================

  private buildSecurityAssessmentMarkdown(params: {
    project: {
      id: string;
      code: string;
      name: string;
      clientName: string | null;
      description: string | null;
      status: VulnProjectStatus;
      lead: { fullName: string; email: string };
    } | null;
    repo: {
      id: string;
      fullName: string;
      latestCommitSha: string | null;
    } | null;
    vulnerabilities: Array<{
      code: string;
      title: string;
      description: string;
      impact: string | null;
      remediation: string | null;
      affectedAsset: string | null;
      cweId: string | null;
      owaspCategory: string | null;
      cvssVector: string | null;
      cvssScore: number;
      severity: VulnSeverity;
      status: VulnStatus;
      slaDeadline: Date | null;
      commitSha: string | null;
      filePath: string | null;
      riskJustification: string | null;
      reportedBy: { fullName: string };
      assignedTo: { fullName: string } | null;
      pocFiles: Array<{ caption: string | null; file: { originalName: string } }>;
    }>;
    versionLabel: string;
    generatedBy: AuthenticatedUser;
    customTitle?: string;
  }): string {
    const { project, repo, vulnerabilities, versionLabel, generatedBy, customTitle } = params;
    const now = new Date();

    const bySeverity: Record<VulnSeverity, number> = {
      CRITICAL: 0,
      HIGH: 0,
      MEDIUM: 0,
      LOW: 0,
      INFO: 0,
    };
    const byStatus: Record<VulnStatus, number> = {
      DRAFT: 0,
      OPEN: 0,
      IN_PROGRESS: 0,
      READY_FOR_RETEST: 0,
      CLOSED: 0,
      RISK_ACCEPTED: 0,
    };
    let overdueCount = 0;

    for (const v of vulnerabilities) {
      bySeverity[v.severity] += 1;
      byStatus[v.status] += 1;
      const isResolved =
        v.status === VulnStatus.CLOSED || v.status === VulnStatus.RISK_ACCEPTED;
      if (!isResolved && v.slaDeadline && new Date(v.slaDeadline) < now) {
        overdueCount += 1;
      }
    }

    const overallRisk =
      bySeverity.CRITICAL > 0
        ? 'CRITICAL'
        : bySeverity.HIGH > 0
          ? 'HIGH'
          : bySeverity.MEDIUM > 0
            ? 'MODERATE'
            : bySeverity.LOW > 0
              ? 'LOW'
              : 'INFORMATIONAL';

    const reportHeading =
      customTitle?.trim() ||
      (project
        ? `${project.name} — Security Assessment Report`
        : repo
          ? `${repo.fullName} — Repository AppSec Assessment Report`
          : 'Enterprise CYBER-SEC Assessment Report');

    const lines: string[] = [
      `# ${reportHeading}`,
      ``,
      `| Metadata | Value |`,
      `| --- | --- |`,
      `| **Department** | \`CYBER-SEC\` (Cybersecurity & AppSec) |`,
      ...(project ? [`| **Assessment Project** | \`${project.code}\` — ${project.name} |`] : []),
      ...(repo
        ? [
            `| **Governing Git Repository** | \`${repo.fullName}\` (${repo.latestCommitSha ? repo.latestCommitSha.slice(0, 8) : 'HEAD'}) |`,
          ]
        : []),
      ...(project
        ? [`| **Security Lead** | ${project.lead.fullName} (${project.lead.email}) |`]
        : []),
      `| **Document Version** | \`${versionLabel}\` |`,
      `| **Generated By** | ${generatedBy.fullName} (${generatedBy.email}) |`,
      `| **Generated At (UTC)** | ${now.toISOString()} |`,
      ``,
      `---`,
      ``,
      `## 1. Executive Risk Posture`,
      ``,
      project?.description ||
        `Formal offensive security, SAST, and source-level vulnerability assessment conducted under ISO/IEC 27001 & OWASP ASVS controls.`,
      ``,
      `- **Overall Risk Classification:** **${overallRisk}**`,
      `- **Total Findings Evaluated:** **${vulnerabilities.length}**`,
      `- **Active Remediation Queue:** **${byStatus.OPEN + byStatus.IN_PROGRESS + byStatus.READY_FOR_RETEST}**`,
      `- **SLA Breached Findings:** **${overdueCount}**`,
      `- **Verified Closed Findings:** **${byStatus.CLOSED}**`,
      `- **Approved Risk Exceptions:** **${byStatus.RISK_ACCEPTED}**`,
      ``,
      `## 2. CVSS v3.1 Severity & Lifecycle Matrix`,
      ``,
      `| Severity Tier | Count | Corporate SLA Target |`,
      `| --- | :---: | --- |`,
      `| **CRITICAL (9.0 - 10.0)** | ${bySeverity.CRITICAL} | 3 Days |`,
      `| **HIGH (7.0 - 8.9)** | ${bySeverity.HIGH} | 7 Days |`,
      `| **MEDIUM (4.0 - 6.9)** | ${bySeverity.MEDIUM} | 30 Days |`,
      `| **LOW (0.1 - 3.9)** | ${bySeverity.LOW} | 90 Days |`,
      `| **INFO (0.0)** | ${bySeverity.INFO} | Advisory |`,
      ``,
      `---`,
      ``,
      `## 3. Detailed Technical Findings & Git Code Bindings`,
      ``,
    ];

    if (vulnerabilities.length === 0) {
      lines.push(`_Zero security findings were logged within the selected scope._`, ``);
    } else {
      vulnerabilities.forEach((v, idx) => {
        lines.push(
          `### 3.${idx + 1} [${v.code}] ${v.title}`,
          ``,
          `- **Severity & CVSS v3.1:** \`${v.severity}\` (**${v.cvssScore.toFixed(1)}**${v.cvssVector ? ` — \`${v.cvssVector}\`` : ''})`,
          `- **Lifecycle State:** \`${v.status}\``,
          `- **Git Code Binding:** ${v.filePath ? `\`${v.filePath}\`` : 'N/A'}${v.commitSha ? ` @ \`${v.commitSha.slice(0, 10)}\`` : ''}`,
          `- **Affected Endpoint / Asset:** \`${v.affectedAsset || 'N/A'}\``,
          `- **CWE / OWASP Mapping:** ${[v.cweId, v.owaspCategory].filter(Boolean).join(' • ') || 'N/A'}`,
          `- **Reporter:** ${v.reportedBy.fullName}${v.assignedTo ? ` | **Assignee:** ${v.assignedTo.fullName}` : ''}`,
          ``,
          `#### Technical Evidence & Root Cause`,
          v.description,
          ``,
          `#### Business Impact`,
          v.impact || 'Potential confidentiality or integrity violation across tenant boundary.',
          ``,
          `#### Remediation Guidance`,
          v.remediation || 'Enforce server-side authorization guards and parameterized queries.',
          ``,
        );

        if (v.riskJustification) {
          lines.push(`#### Approved Risk Exception Justification`, `> ${v.riskJustification}`, ``);
        }

        if (v.pocFiles.length > 0) {
          lines.push(
            `#### Attached PoC Artifacts`,
            ...v.pocFiles.map(
              (p) => `- \`${p.file.originalName}\`${p.caption ? ` — ${p.caption}` : ''}`,
            ),
            ``,
          );
        }

        lines.push(`---`, ``);
      });
    }

    return lines.join('\n');
  }

  private wrapMarkdownAsHtml(title: string, markdown: string): string {
    const escaped = markdown
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${title.replace(/</g, '&lt;')}</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; max-width: 920px; margin: 2rem auto; padding: 0 1.5rem; color: #0f172a; line-height: 1.6; }
    pre { background: #0f172a; color: #f8fafc; padding: 1.25rem; border-radius: 8px; white-space: pre-wrap; font-size: 13px; }
  </style>
</head>
<body>
  <pre>${escaped}</pre>
</body>
</html>`;
  }

  async listSecReports() {
    const secFolder = await this.prisma.dmsFolder.findFirst({
      where: {
        deletedAt: null,
        OR: [{ slug: 'security-assessments' }, { path: '/security-assessments' }],
      },
    });

    const [documents, projects, repositories] = await Promise.all([
      this.prisma.dmsDocument.findMany({
        where: {
          deletedAt: null,
          OR: [
            ...(secFolder ? [{ folderId: secFolder.id }] : []),
            { vulnProjectId: { not: null } },
            { category: DocumentCategory.REPORT },
          ],
        },
        include: {
          folder: { select: { id: true, name: true, slug: true, path: true } },
          owner: { select: { id: true, fullName: true, email: true } },
          vulnProject: { select: { id: true, code: true, name: true } },
          syncedRepo: { select: { id: true, fullName: true, name: true } },
          versions: {
            where: { deletedAt: null },
            orderBy: { versionNumber: 'desc' },
            include: {
              uploadedBy: { select: { id: true, fullName: true, email: true } },
            },
          },
        },
        orderBy: { updatedAt: 'desc' },
      }),
      this.prisma.vulnProject.findMany({
        where: { deletedAt: null },
        include: {
          repo: { select: { id: true, fullName: true, name: true, latestCommitSha: true } },
          _count: { select: { vulnerabilities: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.gitRepository.findMany({
        where: { deletedAt: null },
        select: {
          id: true,
          name: true,
          fullName: true,
          orgName: true,
          repoKind: true,
          latestCommitSha: true,
        },
        orderBy: [{ orgName: 'asc' }, { name: 'asc' }],
      }),
    ]);

    const enrichedDocs = await Promise.all(
      documents.map(async (doc) => {
        let downloadUrl: string | null = null;
        if (doc.currentFileId) {
          try {
            const presigned = await this.storageService.getPresignedDownloadUrl(
              doc.currentFileId,
            );
            downloadUrl = presigned.downloadUrl;
          } catch {
            downloadUrl = null;
          }
        }
        return {
          ...doc,
          downloadUrl,
        };
      }),
    );

    return {
      folder: secFolder,
      reports: enrichedDocs,
      projects,
      repositories,
    };
  }

  private async loadReportScopeData(projectId?: string, repoId?: string) {
    let project = projectId
      ? await this.prisma.vulnProject.findFirst({
          where: { id: projectId, deletedAt: null },
          include: {
            lead: { select: { id: true, fullName: true, email: true } },
            members: { where: { deletedAt: null } },
            repo: { select: { id: true, fullName: true, latestCommitSha: true } },
          },
        })
      : null;

    if (!project && !repoId) {
      project = await this.prisma.vulnProject.findFirst({
        where: { deletedAt: null },
        include: {
          lead: { select: { id: true, fullName: true, email: true } },
          members: { where: { deletedAt: null } },
          repo: { select: { id: true, fullName: true, latestCommitSha: true } },
        },
        orderBy: { createdAt: 'asc' },
      });
    }

    const effectiveRepoId = repoId ?? project?.repoId ?? undefined;
    const repo = effectiveRepoId
      ? await this.prisma.gitRepository.findFirst({
          where: { id: effectiveRepoId, deletedAt: null },
          select: { id: true, name: true, fullName: true, latestCommitSha: true },
        })
      : null;

    const vulnerabilities = await this.prisma.vulnerability.findMany({
      where: {
        deletedAt: null,
        ...(project ? { projectId: project.id } : {}),
        ...(repoId ? { repoId } : {}),
      },
      include: {
        reportedBy: { select: { fullName: true } },
        assignedTo: { select: { fullName: true } },
        pocFiles: {
          where: { deletedAt: null },
          include: { file: { select: { originalName: true } } },
        },
      },
      orderBy: [{ cvssScore: 'desc' }, { createdAt: 'asc' }],
    });

    return { project, repo, vulnerabilities };
  }

  async previewSecReport(
    query: { projectId?: string; repoId?: string; title?: string },
    user: AuthenticatedUser,
  ) {
    const { project, repo, vulnerabilities } = await this.loadReportScopeData(
      query.projectId,
      query.repoId,
    );

    const existingDoc = project
      ? await this.prisma.dmsDocument.findFirst({
          where: {
            vulnProjectId: project.id,
            category: DocumentCategory.REPORT,
            deletedAt: null,
          },
          include: {
            versions: {
              where: { deletedAt: null },
              orderBy: { versionNumber: 'desc' },
              take: 1,
            },
          },
          orderBy: { updatedAt: 'desc' },
        })
      : null;

    const nextVersionNumber = existingDoc
      ? (existingDoc.versions[0]?.versionNumber ?? 1) + 1
      : 1;
    const versionLabel = `v${nextVersionNumber}.0`;

    const contentMarkdown = this.buildSecurityAssessmentMarkdown({
      project,
      repo,
      vulnerabilities,
      versionLabel,
      generatedBy: user,
      customTitle: query.title,
    });

    return {
      versionLabel,
      nextVersionNumber,
      existingDocumentCode: existingDoc?.code ?? null,
      findingsCount: vulnerabilities.length,
      contentMarkdown,
    };
  }

  async generateSecReport(dto: GenerateSecReportDto, user: AuthenticatedUser) {
    const { project, repo, vulnerabilities } = await this.loadReportScopeData(
      dto.projectId,
      dto.repoId,
    );

    if (!project && !repo) {
      throw new NotFoundException(
        'Select a valid VulnProject or GitRepository to generate a Security Assessment Report',
      );
    }

    const secDept = await this.prisma.department.findFirst({
      where: { code: 'CYBER-SEC', deletedAt: null },
    });

    let folder = await this.prisma.dmsFolder.findFirst({
      where: {
        deletedAt: null,
        OR: [{ slug: 'security-assessments' }, { path: '/security-assessments' }],
      },
    });
    if (!folder) {
      folder = await this.prisma.dmsFolder.create({
        data: {
          name: 'Security Assessments',
          slug: 'security-assessments',
          path: '/security-assessments',
          department: 'Application Security',
          departmentId: secDept?.id ?? null,
          isSystem: true,
          createdById: user.id,
        },
      });
    }

    const existingDoc = project
      ? await this.prisma.dmsDocument.findFirst({
          where: {
            vulnProjectId: project.id,
            category: DocumentCategory.REPORT,
            deletedAt: null,
          },
          include: {
            versions: {
              where: { deletedAt: null },
              orderBy: { versionNumber: 'desc' },
              take: 1,
            },
          },
          orderBy: { updatedAt: 'desc' },
        })
      : repo
        ? await this.prisma.dmsDocument.findFirst({
            where: {
              syncedRepoId: repo.id,
              folderId: folder.id,
              category: DocumentCategory.REPORT,
              deletedAt: null,
            },
            include: {
              versions: {
                where: { deletedAt: null },
                orderBy: { versionNumber: 'desc' },
                take: 1,
              },
            },
            orderBy: { updatedAt: 'desc' },
          })
        : null;

    const nextVersionNumber = existingDoc
      ? (existingDoc.versions[0]?.versionNumber ?? 1) + 1
      : 1;
    const versionLabel = `v${nextVersionNumber}.0`;
    const isHtml = dto.format === 'html';
    const baseSlug = (project?.code || repo?.name || 'sec-assessment').toLowerCase();
    const ext = isHtml ? 'html' : 'md';
    const mimeType = isHtml ? 'text/html' : 'text/markdown';
    const fileName = `${baseSlug}-security-report-${versionLabel}.${ext}`;

    const contentMarkdown = this.buildSecurityAssessmentMarkdown({
      project,
      repo,
      vulnerabilities,
      versionLabel,
      generatedBy: user,
      customTitle: dto.title,
    });

    const reportTitle =
      dto.title?.trim() ||
      (project
        ? `${project.name} — Security Assessment Report`
        : `${repo!.fullName} — Security Assessment Report`);

    const rawPayload = isHtml
      ? this.wrapMarkdownAsHtml(reportTitle, contentMarkdown)
      : contentMarkdown;
    const buffer = Buffer.from(rawPayload, 'utf8');

    const storageResult =
      existingDoc && existingDoc.currentFileId
        ? await this.storageService.uploadNewVersionBuffer(
            existingDoc.currentFileId,
            {
              fileName,
              mimeType,
              buffer,
              module: 'DMS',
              entityType: project ? 'VULN_PROJECT' : 'GIT_REPOSITORY',
              entityId: project?.id ?? repo!.id,
              versionLabel,
              changeNote:
                dto.changeNote?.trim() ||
                `Security Assessment Report (${versionLabel}) pushed to DMS`,
            },
            user.id,
          )
        : await this.storageService.uploadBuffer(
            {
              fileName,
              mimeType,
              buffer,
              module: 'DMS',
              entityType: project ? 'VULN_PROJECT' : 'GIT_REPOSITORY',
              entityId: project?.id ?? repo!.id,
              versionLabel,
              changeNote:
                dto.changeNote?.trim() ||
                `Initial Security Assessment Report (${versionLabel}) pushed to DMS`,
            },
            user.id,
          );

    const targetStatus = dto.status ?? DocumentStatus.PUBLISHED;
    const now = new Date();

    const document = existingDoc
      ? await this.prisma.dmsDocument.update({
          where: { id: existingDoc.id },
          data: {
            folderId: folder.id,
            ...(dto.title?.trim() ? { title: dto.title.trim() } : {}),
            mimeType,
            status: targetStatus,
            currentVersionLabel: versionLabel,
            currentFileId: storageResult.file.id,
            syncedRepoId: repo?.id ?? existingDoc.syncedRepoId,
            syncedCommitSha: repo?.latestCommitSha ?? existingDoc.syncedCommitSha,
            publishedAt: targetStatus === DocumentStatus.PUBLISHED ? now : existingDoc.publishedAt,
          },
        })
      : await this.prisma.dmsDocument.create({
          data: {
            folderId: folder.id,
            departmentId: secDept?.id ?? null,
            code: await this.generateReportDocCode(project?.code || repo!.name),
            title: reportTitle,
            description: `Formal Security Assessment Report generated by CYBER-SEC for ${project?.code || repo!.fullName}.`,
            category: DocumentCategory.REPORT,
            mimeType,
            status: targetStatus,
            currentVersionLabel: versionLabel,
            currentFileId: storageResult.file.id,
            syncedRepoId: repo?.id ?? null,
            syncedCommitSha: repo?.latestCommitSha ?? null,
            tags: ['security-assessment', 'cyber-sec', baseSlug],
            ownerId: user.id,
            vulnProjectId: project?.id ?? null,
            publishedAt: targetStatus === DocumentStatus.PUBLISHED ? now : null,
          },
        });

    const version = await this.prisma.dmsDocumentVersion.create({
      data: {
        documentId: document.id,
        fileId: storageResult.file.id,
        fileVersionId: storageResult.version.id,
        versionNumber: nextVersionNumber,
        versionLabel,
        gitCommitSha: repo?.latestCommitSha ?? null,
        changeLog:
          dto.changeNote?.trim() ||
          `Pushed ${versionLabel} Security Assessment Report from CYBER-SEC workspace`,
        contentMarkdown,
        status: targetStatus,
        isOfficial: targetStatus === DocumentStatus.PUBLISHED,
        uploadedById: user.id,
        publishedAt: targetStatus === DocumentStatus.PUBLISHED ? now : null,
      },
    });

    // Grant DOCUMENT ACLs to actor, project members, and HR/Compliance leads so DMS displays cleanly
    await this.rbacService.grantResourceAcl(
      {
        resourceType: 'DOCUMENT',
        resourceId: document.id,
        userId: user.id,
        accessLevel: AccessLevel.ADMIN,
      },
      user.id,
    );

    if (project?.members) {
      for (const m of project.members) {
        if (m.userId === user.id) continue;
        await this.rbacService.grantResourceAcl(
          {
            resourceType: 'DOCUMENT',
            resourceId: document.id,
            userId: m.userId,
            accessLevel:
              m.projectRole === VulnProjectRole.LEAD ? AccessLevel.ADMIN : AccessLevel.READ,
          },
          user.id,
        );
      }
    }

    let downloadUrl: string | null = null;
    try {
      const presigned = await this.storageService.getPresignedDownloadUrl(
        storageResult.file.id,
      );
      downloadUrl = presigned.downloadUrl;
    } catch {
      downloadUrl = null;
    }

    const fullDoc = await this.prisma.dmsDocument.findUnique({
      where: { id: document.id },
      include: {
        folder: { select: { id: true, name: true, slug: true, path: true } },
        versions: {
          where: { deletedAt: null },
          orderBy: { versionNumber: 'desc' },
        },
      },
    });

    return {
      document: fullDoc ?? document,
      version,
      file: storageResult.file,
      folder,
      downloadUrl,
      contentMarkdown,
    };
  }

  // ==========================================================================
  // DEPT 4: INFRA-SRE — MANAGED SYSTEMS, GITOPS REPOS, GATED CD & RESOURCES
  // ==========================================================================

  async getInfraCatalog() {
    const [repositories, releaseTrains, qaSignOffs, securityGates] = await Promise.all([
      this.prisma.gitRepository.findMany({
        where: { deletedAt: null },
        select: {
          id: true,
          name: true,
          fullName: true,
          orgName: true,
          repoKind: true,
          defaultBranch: true,
          latestCommitSha: true,
          latestCommitMsg: true,
        },
        orderBy: [{ orgName: 'asc' }, { name: 'asc' }],
      }),
      this.prisma.releaseTrain.findMany({
        where: { deletedAt: null },
        select: {
          id: true,
          code: true,
          name: true,
          versionTag: true,
          status: true,
          targetSystemId: true,
          candidateCommitSha: true,
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.qaSignOff.findMany({
        where: { deletedAt: null },
        select: {
          id: true,
          code: true,
          releaseTrainId: true,
          targetSystemId: true,
          commitSha: true,
          status: true,
          allChecksPassed: true,
          signedOffAt: true,
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.securityGatePolicy.findMany({
        where: { deletedAt: null, isActive: true },
        select: {
          id: true,
          code: true,
          name: true,
          maxCriticalVulns: true,
          blockProdDeploy: true,
        },
      }),
    ]);

    return { repositories, releaseTrains, qaSignOffs, securityGates };
  }

  async listManagedSystems() {
    const [systems, openVulns] = await Promise.all([
      this.prisma.managedSystem.findMany({
        where: { deletedAt: null },
        include: {
          department: { select: { id: true, code: true, name: true } },
          owner: { select: { id: true, fullName: true, email: true, jobTitle: true } },
          governingRepo: {
            select: {
              id: true,
              name: true,
              fullName: true,
              orgName: true,
              repoKind: true,
              defaultBranch: true,
              latestCommitSha: true,
              latestCommitMsg: true,
              latestBuildStatus: true,
              webUrl: true,
            },
          },
          gitopsRepo: {
            select: {
              id: true,
              name: true,
              fullName: true,
              orgName: true,
              repoKind: true,
              defaultBranch: true,
              latestCommitSha: true,
              webUrl: true,
            },
          },
          deployments: {
            where: { deletedAt: null },
            orderBy: { createdAt: 'desc' },
            take: 5,
            include: {
              approvalRequest: {
                select: {
                  id: true,
                  status: true,
                  currentStep: true,
                  totalSteps: true,
                  decidedAt: true,
                },
              },
              qaSignOff: {
                select: {
                  id: true,
                  code: true,
                  status: true,
                  allChecksPassed: true,
                },
              },
              deployedBy: { select: { id: true, fullName: true, email: true } },
            },
          },
          releaseTrains: {
            where: { deletedAt: null },
            orderBy: { createdAt: 'desc' },
            take: 3,
            select: {
              id: true,
              code: true,
              name: true,
              versionTag: true,
              status: true,
              candidateCommitSha: true,
              plannedReleaseAt: true,
            },
          },
          qaSignOffs: {
            where: { deletedAt: null },
            orderBy: { createdAt: 'desc' },
            take: 3,
            select: {
              id: true,
              code: true,
              status: true,
              allChecksPassed: true,
              commitSha: true,
              signedOffAt: true,
            },
          },
        },
        orderBy: { code: 'asc' },
      }),
      this.prisma.vulnerability.findMany({
        where: {
          deletedAt: null,
          status: { notIn: [VulnStatus.CLOSED, VulnStatus.RISK_ACCEPTED] },
        },
        select: { repoId: true, severity: true },
      }),
    ]);

    return systems.map((sys) => {
      const repoVulns = openVulns.filter((v) => v.repoId === sys.governingRepoId);
      const openCriticalVulns = repoVulns.filter(
        (v) => v.severity === VulnSeverity.CRITICAL,
      ).length;
      const openHighVulns = repoVulns.filter(
        (v) => v.severity === VulnSeverity.HIGH,
      ).length;

      return {
        ...sys,
        shaDriftDetected: sys.liveCommitSha !== sys.desiredCommitSha,
        securitySummary: {
          openCriticalVulns,
          openHighVulns,
          totalOpenVulns: repoVulns.length,
        },
      };
    });
  }

  async createManagedSystem(dto: CreateManagedSystemDto, user: AuthenticatedUser) {
    const governingRepo = await this.prisma.gitRepository.findFirst({
      where: { id: dto.governingRepoId, deletedAt: null },
    });
    if (!governingRepo) {
      throw new NotFoundException(`Governing repository "${dto.governingRepoId}" not found`);
    }

    let gitopsRepoId = dto.gitopsRepoId ?? null;
    if (gitopsRepoId) {
      const gRepo = await this.prisma.gitRepository.findFirst({
        where: { id: gitopsRepoId, deletedAt: null },
      });
      if (!gRepo) {
        throw new NotFoundException(`GitOps repository "${gitopsRepoId}" not found`);
      }
    } else {
      const defaultGitops = await this.prisma.gitRepository.findFirst({
        where: {
          deletedAt: null,
          OR: [
            { fullName: 'infra-sre/k8s-gitops-manifests' },
            { repoKind: GitRepoKind.INFRA_GITOPS },
          ],
        },
      });
      gitopsRepoId = defaultGitops?.id ?? null;
    }

    const infraDept = await this.prisma.department.findFirst({
      where: { code: 'INFRA-SRE', deletedAt: null },
    });
    if (!infraDept) {
      throw new NotFoundException('Department INFRA-SRE not found');
    }

    const code = await this.generateSystemCode(dto.code, dto.name);
    const fallbackSha =
      governingRepo.latestCommitSha || '0000000000000000000000000000000000000000';
    const desiredCommitSha = dto.desiredCommitSha?.trim() || fallbackSha;
    const liveCommitSha = dto.liveCommitSha?.trim() || desiredCommitSha;
    const syncStatus =
      liveCommitSha === desiredCommitSha
        ? SystemSyncStatus.SYNCED
        : SystemSyncStatus.OUT_OF_SYNC;

    const created = await this.prisma.managedSystem.create({
      data: {
        code,
        name: dto.name.trim(),
        description: dto.description?.trim() || null,
        departmentId: infraDept.id,
        governingRepoId: governingRepo.id,
        gitopsRepoId,
        environment: dto.environment ?? DeployEnvironment.PRODUCTION,
        targetBranch: dto.targetBranch?.trim() || 'main',
        desiredCommitSha,
        liveCommitSha,
        syncStatus,
        healthStatus: dto.healthStatus ?? SystemHealthStatus.HEALTHY,
        endpointUrl: dto.endpointUrl?.trim() || null,
        ownerId: user.id,
        lastSyncedAt: syncStatus === SystemSyncStatus.SYNCED ? new Date() : null,
        resourceMetrics: dto.resourceMetrics ?? {
          cpuPercent: 16.0,
          memoryPercent: 38.5,
          replicasReady: '2/2',
        },
      },
    });

    const all = await this.listManagedSystems();
    return all.find((s) => s.id === created.id) ?? created;
  }

  async updateManagedSystem(id: string, dto: UpdateManagedSystemDto) {
    const existing = await this.prisma.managedSystem.findFirst({
      where: { id, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException(`ManagedSystem "${id}" not found`);
    }

    const nextDesired =
      dto.desiredCommitSha !== undefined
        ? dto.desiredCommitSha.trim()
        : existing.desiredCommitSha;
    const nextLive =
      dto.liveCommitSha !== undefined ? dto.liveCommitSha.trim() : existing.liveCommitSha;

    const computedSyncStatus =
      dto.syncStatus !== undefined
        ? dto.syncStatus
        : nextLive === nextDesired
          ? SystemSyncStatus.SYNCED
          : SystemSyncStatus.OUT_OF_SYNC;

    await this.prisma.managedSystem.update({
      where: { id: existing.id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.description !== undefined
          ? { description: dto.description?.trim() || null }
          : {}),
        ...(dto.governingRepoId !== undefined
          ? { governingRepoId: dto.governingRepoId }
          : {}),
        ...(dto.gitopsRepoId !== undefined ? { gitopsRepoId: dto.gitopsRepoId } : {}),
        ...(dto.environment !== undefined ? { environment: dto.environment } : {}),
        ...(dto.targetBranch !== undefined
          ? { targetBranch: dto.targetBranch.trim() }
          : {}),
        desiredCommitSha: nextDesired,
        liveCommitSha: nextLive,
        syncStatus: computedSyncStatus,
        ...(dto.healthStatus !== undefined ? { healthStatus: dto.healthStatus } : {}),
        ...(dto.endpointUrl !== undefined
          ? { endpointUrl: dto.endpointUrl?.trim() || null }
          : {}),
        ...(dto.resourceMetrics !== undefined
          ? { resourceMetrics: dto.resourceMetrics }
          : {}),
      },
    });

    const all = await this.listManagedSystems();
    return all.find((s) => s.id === existing.id)!;
  }

  // ==========================================================================
  // INFRA-SRE: GITOPS REPOSITORIES & LIVE K8S/DOCKER/FIREWALL MANIFESTS
  // ==========================================================================

  private classifyManifestCategory(
    filePath: string,
  ): 'k8s' | 'docker' | 'firewall' | 'docs' | 'other' {
    const lower = filePath.toLowerCase();
    if (lower.includes('firewall') || lower.includes('network') || lower.includes('egress')) {
      return 'firewall';
    }
    if (lower.includes('docker') || lower.includes('compose')) {
      return 'docker';
    }
    if (
      lower.includes('cluster') ||
      lower.includes('k8s') ||
      lower.includes('deployment') ||
      lower.includes('service') ||
      lower.includes('ingress') ||
      /\.(ya?ml)$/.test(lower)
    ) {
      return 'k8s';
    }
    if (lower.endsWith('.md')) {
      return 'docs';
    }
    return 'other';
  }

  async listGitopsRepos() {
    const repos = await this.prisma.gitRepository.findMany({
      where: {
        deletedAt: null,
        OR: [
          { repoKind: GitRepoKind.INFRA_GITOPS },
          { department: { code: 'INFRA-SRE' } },
        ],
      },
      include: {
        department: { select: { id: true, code: true, name: true, giteaOrgName: true } },
        gitopsSystems: {
          where: { deletedAt: null },
          select: {
            id: true,
            code: true,
            name: true,
            syncStatus: true,
            healthStatus: true,
            liveCommitSha: true,
            desiredCommitSha: true,
          },
        },
        pullRequests: {
          where: { deletedAt: null },
          orderBy: { createdAt: 'desc' },
          take: 5,
          select: {
            id: true,
            giteaPrNumber: true,
            title: true,
            status: true,
            sourceBranch: true,
            targetBranch: true,
            headCommitSha: true,
          },
        },
      },
      orderBy: { name: 'asc' },
    });

    return Promise.all(
      repos.map(async (repo) => {
        try {
          const [branches, commits] = await Promise.all([
            this.giteaBridge.getRepoBranches(repo.orgName, repo.name),
            this.giteaBridge.getRepoCommits(
              repo.orgName,
              repo.name,
              repo.defaultBranch || 'main',
              8,
            ),
          ]);
          return {
            ...repo,
            branches,
            recentCommits: commits.map((c) => ({
              sha: c.sha,
              message: c.commit?.message?.split('\n')[0] ?? '',
              authorName: c.commit?.author?.name ?? 'secopsadmin',
              authorEmail: c.commit?.author?.email ?? '',
              date: c.commit?.author?.date ?? null,
            })),
          };
        } catch {
          return {
            ...repo,
            branches: [],
            recentCommits: [],
          };
        }
      }),
    );
  }

  async getGitopsRepoManifests(repoParam: string, ref?: string, specificPath?: string) {
    const cleanParam = decodeURIComponent(repoParam).trim();
    const repo = await this.prisma.gitRepository.findFirst({
      where: {
        deletedAt: null,
        OR: [
          { id: cleanParam },
          { name: cleanParam },
          { slug: cleanParam },
          { fullName: cleanParam },
          { fullName: `infra-sre/${cleanParam}` },
        ],
      },
      include: {
        department: { select: { id: true, code: true, name: true } },
        gitopsSystems: {
          where: { deletedAt: null },
          select: {
            id: true,
            code: true,
            name: true,
            syncStatus: true,
            liveCommitSha: true,
            desiredCommitSha: true,
          },
        },
      },
    });

    if (!repo) {
      throw new NotFoundException(`GitOps repository "${repoParam}" not found`);
    }

    const activeRef = ref?.trim() || repo.defaultBranch || 'main';
    const [branches, tree, commits] = await Promise.all([
      this.giteaBridge.getRepoBranches(repo.orgName, repo.name).catch(() => []),
      this.giteaBridge.getRepoFileTree(repo.orgName, repo.name, activeRef),
      this.giteaBridge.getRepoCommits(repo.orgName, repo.name, activeRef, 15).catch(() => []),
    ]);

    const blobEntries = tree.entries.filter((e) => e.type === 'blob');
    const targetEntries = specificPath
      ? blobEntries.filter((e) => e.path === specificPath.replace(/^\/+/, ''))
      : blobEntries.slice(0, 25);

    const manifests = await Promise.all(
      targetEntries.map(async (entry) => {
        const blob = await this.giteaBridge.getRepoFileContent(
          repo.orgName,
          repo.name,
          entry.path,
          activeRef,
        );
        return {
          name: blob.name,
          path: blob.path,
          sha: blob.sha,
          size: blob.size,
          ref: activeRef,
          category: this.classifyManifestCategory(blob.path),
          content: blob.content,
        };
      }),
    );

    return {
      repository: repo,
      ref: activeRef,
      treeSha: tree.commitSha,
      branches,
      entries: tree.entries,
      manifests,
      commits: commits.map((c) => ({
        sha: c.sha,
        message: c.commit?.message ?? '',
        shortMessage: c.commit?.message?.split('\n')[0] ?? '',
        authorName: c.commit?.author?.name ?? 'secopsadmin',
        authorEmail: c.commit?.author?.email ?? '',
        date: c.commit?.author?.date ?? null,
      })),
    };
  }

  // ==========================================================================
  // INFRA-SRE: GATED PRODUCTION CD DEPLOYMENTS & 1-CLICK ROLLBACK
  // ==========================================================================

  private async evaluateDeploymentGates(deployment: {
    id: string;
    systemId: string;
    releaseTrainId: string | null;
    qaSignOffId: string | null;
    approvalRequestId: string | null;
    approvalRequest?: {
      id: string;
      status: ApprovalStatus;
      currentStep: number;
      totalSteps: number;
    } | null;
    qaSignOff?: {
      id: string;
      code: string;
      status: QaSignOffStatus;
      allChecksPassed: boolean;
    } | null;
    system: {
      id: string;
      code: string;
      governingRepoId: string;
    };
  }) {
    // Gate 1: Polymorphic DEPLOYMENT Approval
    const directApproved =
      deployment.approvalRequest?.status === ApprovalStatus.APPROVED;
    const engineApproved =
      directApproved ||
      (await this.approvalService.isEntityApproved(
        ApprovalEntityType.DEPLOYMENT,
        deployment.id,
      ));

    // Gate 2: Mandatory QA Sign-off
    let resolvedQaSignOff = deployment.qaSignOff ?? null;
    if (!resolvedQaSignOff) {
      resolvedQaSignOff = await this.prisma.qaSignOff.findFirst({
        where: {
          deletedAt: null,
          OR: [
            ...(deployment.releaseTrainId
              ? [{ releaseTrainId: deployment.releaseTrainId }]
              : []),
            { targetSystemId: deployment.systemId },
          ],
        },
        orderBy: [{ signedOffAt: 'desc' }, { createdAt: 'desc' }],
        select: {
          id: true,
          code: true,
          status: true,
          allChecksPassed: true,
        },
      });
    }

    const qaPassed = Boolean(
      resolvedQaSignOff &&
        resolvedQaSignOff.status === QaSignOffStatus.APPROVED &&
        resolvedQaSignOff.allChecksPassed === true,
    );

    // Gate 3: Active SecurityGatePolicy (blockProdDeploy === true -> 0 open CRITICAL vulns)
    const [prodPolicies, openCriticalVulns] = await Promise.all([
      this.prisma.securityGatePolicy.findMany({
        where: {
          deletedAt: null,
          isActive: true,
          blockProdDeploy: true,
        },
      }),
      this.prisma.vulnerability.count({
        where: {
          repoId: deployment.system.governingRepoId,
          severity: VulnSeverity.CRITICAL,
          status: { notIn: [VulnStatus.CLOSED, VulnStatus.RISK_ACCEPTED] },
          deletedAt: null,
        },
      }),
    ]);

    let securityGatePassed = true;
    let blockingPolicyCode: string | null = null;

    if (prodPolicies.length > 0) {
      for (const pol of prodPolicies) {
        if (openCriticalVulns > pol.maxCriticalVulns || openCriticalVulns > 0) {
          securityGatePassed = false;
          blockingPolicyCode = pol.code;
          break;
        }
      }
    }

    const blockingReasons: string[] = [];
    if (!engineApproved) {
      blockingReasons.push(
        `DEPLOYMENT_APPROVAL Gate: Polymorphic DEPLOYMENT request is ${deployment.approvalRequest?.status ?? 'MISSING'} (must be APPROVED).`,
      );
    }
    if (!qaPassed) {
      blockingReasons.push(
        `QA_SIGN_OFF Gate: Mandatory QA Release Sign-off (${resolvedQaSignOff?.code ?? 'none'}) must be APPROVED with allChecksPassed=true.`,
      );
    }
    if (!securityGatePassed) {
      blockingReasons.push(
        `SECURITY_GATE (${blockingPolicyCode ?? 'ZERO_CRITICAL'}): ${openCriticalVulns} open CRITICAL vulnerability(ies) exist on governing repository.`,
      );
    }

    return {
      approvalPassed: engineApproved,
      qaSignOffPassed: qaPassed,
      resolvedQaSignOffId: resolvedQaSignOff?.id ?? null,
      resolvedQaSignOffCode: resolvedQaSignOff?.code ?? null,
      securityGatePassed,
      openCriticalVulns,
      enforcedPolicyCount: prodPolicies.length,
      canSync: engineApproved && qaPassed && securityGatePassed,
      blockingReasons,
    };
  }

  async listDeployments() {
    const deployments = await this.prisma.systemDeployment.findMany({
      where: { deletedAt: null },
      include: {
        system: {
          include: {
            governingRepo: {
              select: {
                id: true,
                name: true,
                fullName: true,
                orgName: true,
                latestCommitSha: true,
              },
            },
            gitopsRepo: {
              select: {
                id: true,
                name: true,
                fullName: true,
                orgName: true,
              },
            },
          },
        },
        approvalRequest: {
          include: {
            workflow: true,
            requester: { select: { id: true, email: true, fullName: true } },
            logs: {
              where: { deletedAt: null },
              orderBy: { createdAt: 'asc' },
              include: {
                actor: { select: { id: true, email: true, fullName: true } },
              },
            },
          },
        },
        qaSignOff: {
          include: {
            signedOffBy: { select: { id: true, email: true, fullName: true } },
          },
        },
        releaseTrain: {
          select: {
            id: true,
            code: true,
            name: true,
            versionTag: true,
            status: true,
            releaseBranch: true,
            candidateCommitSha: true,
          },
        },
        pipeline: {
          select: { id: true, code: true, status: true, durationSeconds: true },
        },
        deployedBy: { select: { id: true, email: true, fullName: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    return Promise.all(
      deployments.map(async (dep) => {
        const gates = await this.evaluateDeploymentGates(dep);
        return {
          ...dep,
          gates,
        };
      }),
    );
  }

  async requestDeployment(dto: RequestDeploymentDto, user: AuthenticatedUser) {
    const system = await this.prisma.managedSystem.findFirst({
      where: { id: dto.systemId, deletedAt: null },
      include: {
        governingRepo: { select: { id: true, fullName: true, latestCommitSha: true } },
      },
    });
    if (!system) {
      throw new NotFoundException(`ManagedSystem "${dto.systemId}" not found`);
    }

    let releaseTrainId = dto.releaseTrainId ?? null;
    if (!releaseTrainId) {
      const latestTrain = await this.prisma.releaseTrain.findFirst({
        where: { targetSystemId: system.id, deletedAt: null },
        orderBy: { createdAt: 'desc' },
      });
      releaseTrainId = latestTrain?.id ?? null;
    }

    let qaSignOffId = dto.qaSignOffId ?? null;
    let qaSignOffStatus: string = 'NONE';
    if (!qaSignOffId) {
      const latestQa = await this.prisma.qaSignOff.findFirst({
        where: {
          deletedAt: null,
          OR: [
            ...(releaseTrainId ? [{ releaseTrainId }] : []),
            { targetSystemId: system.id },
          ],
        },
        orderBy: [{ signedOffAt: 'desc' }, { createdAt: 'desc' }],
      });
      qaSignOffId = latestQa?.id ?? null;
      qaSignOffStatus = latestQa?.status ?? 'NONE';
    } else {
      const qa = await this.prisma.qaSignOff.findFirst({
        where: { id: qaSignOffId, deletedAt: null },
      });
      if (!qa) {
        throw new NotFoundException(`QaSignOff "${qaSignOffId}" not found`);
      }
      qaSignOffStatus = qa.status;
    }

    const commitSha =
      dto.commitSha?.trim() ||
      system.desiredCommitSha ||
      system.governingRepo.latestCommitSha ||
      system.liveCommitSha;
    const code = await this.generateDeploymentCode(false);

    const deployment = await this.prisma.systemDeployment.create({
      data: {
        code,
        systemId: system.id,
        pipelineId: dto.pipelineId ?? null,
        releaseTrainId,
        qaSignOffId,
        environment: dto.environment ?? system.environment,
        versionTag: dto.versionTag?.trim() || null,
        commitSha,
        previousCommitSha: system.liveCommitSha,
        status: DeploymentStatus.PENDING_APPROVAL,
        deployedById: user.id,
        notes:
          dto.notes?.trim() ||
          `Requested production CD sync for ${system.code} @ ${commitSha.slice(0, 8)}`,
      },
    });

    const approvalRequest = await this.approvalService.createRequest(
      {
        entityType: ApprovalEntityType.DEPLOYMENT,
        entityId: deployment.id,
        title: `Production CD Sync: ${system.name} ${dto.versionTag ? `(${dto.versionTag}) ` : ''}[${system.code}]`,
        summary:
          dto.notes?.trim() ||
          `Promote commit ${commitSha.slice(0, 8)} to ${system.environment} cluster ${system.code}.`,
        context: {
          deploymentId: deployment.id,
          deploymentCode: deployment.code,
          systemId: system.id,
          systemCode: system.code,
          systemName: system.name,
          governingRepo: system.governingRepo.fullName,
          targetCommitSha: commitSha,
          previousCommitSha: system.liveCommitSha,
          versionTag: dto.versionTag ?? null,
          qaSignOffId,
          qaSignOffStatus,
        },
      },
      user.id,
    );

    await this.prisma.approvalRequest
      .update({
        where: { id: approvalRequest.id },
        data: { departmentId: system.departmentId },
      })
      .catch(() => undefined);

    const updatedDeployment = await this.prisma.systemDeployment.update({
      where: { id: deployment.id },
      data: { approvalRequestId: approvalRequest.id },
      include: {
        system: true,
        approvalRequest: true,
        qaSignOff: true,
        releaseTrain: true,
      },
    });

    return {
      deployment: updatedDeployment,
      approvalRequest,
    };
  }

  @OnEvent(ApprovalEvents.DEPLOYMENT_APPROVED)
  async onDeploymentApproved(payload: ApprovalDecisionEventPayload): Promise<void> {
    if (payload.entityType !== ApprovalEntityType.DEPLOYMENT) return;
    try {
      await this.prisma.systemDeployment.updateMany({
        where: {
          id: payload.entityId,
          deletedAt: null,
          status: DeploymentStatus.PENDING_APPROVAL,
        },
        data: {
          status: DeploymentStatus.READY,
          approvalRequestId: payload.requestId,
        },
      });
      this.logger.log(
        `SystemDeployment ${payload.entityId} transitioned PENDING_APPROVAL -> READY via approval ${payload.requestId}`,
      );
    } catch (err) {
      this.logger.warn(
        `DEPLOYMENT_APPROVED event handler warning: ${(err as Error).message}`,
      );
    }
  }

  @OnEvent(ApprovalEvents.DEPLOYMENT_REJECTED)
  async onDeploymentRejected(payload: ApprovalDecisionEventPayload): Promise<void> {
    if (payload.entityType !== ApprovalEntityType.DEPLOYMENT) return;
    try {
      await this.prisma.systemDeployment.updateMany({
        where: {
          id: payload.entityId,
          deletedAt: null,
          status: DeploymentStatus.PENDING_APPROVAL,
        },
        data: {
          status: DeploymentStatus.FAILED,
          approvalRequestId: payload.requestId,
        },
      });
    } catch (err) {
      this.logger.warn(
        `DEPLOYMENT_REJECTED event handler warning: ${(err as Error).message}`,
      );
    }
  }

  async syncDeployment(deploymentId: string, user: AuthenticatedUser) {
    const deployment = await this.prisma.systemDeployment.findFirst({
      where: { id: deploymentId, deletedAt: null },
      include: {
        system: true,
        approvalRequest: true,
        qaSignOff: true,
      },
    });

    if (!deployment) {
      throw new NotFoundException(`SystemDeployment "${deploymentId}" not found`);
    }

    if (deployment.status === DeploymentStatus.SUCCEEDED) {
      throw new BadRequestException(
        `Deployment ${deployment.code} has already been synced to production`,
      );
    }

    const gates = await this.evaluateDeploymentGates(deployment);
    if (!gates.canSync) {
      throw new BadRequestException(
        `Production CD Sync blocked: ${gates.blockingReasons.join(' | ')}`,
      );
    }

    const now = new Date();
    const [updatedDeployment, updatedSystem] = await this.prisma.$transaction([
      this.prisma.systemDeployment.update({
        where: { id: deployment.id },
        data: {
          status: DeploymentStatus.SUCCEEDED,
          deployedAt: now,
          deployedById: user.id,
          previousCommitSha: deployment.previousCommitSha || deployment.system.liveCommitSha,
          ...(gates.resolvedQaSignOffId && !deployment.qaSignOffId
            ? { qaSignOffId: gates.resolvedQaSignOffId }
            : {}),
        },
        include: {
          system: true,
          approvalRequest: true,
          qaSignOff: true,
          releaseTrain: true,
          deployedBy: { select: { id: true, fullName: true, email: true } },
        },
      }),
      this.prisma.managedSystem.update({
        where: { id: deployment.systemId },
        data: {
          liveCommitSha: deployment.commitSha,
          desiredCommitSha: deployment.commitSha,
          syncStatus: SystemSyncStatus.SYNCED,
          healthStatus: SystemHealthStatus.HEALTHY,
          lastSyncedAt: now,
        },
      }),
    ]);

    if (deployment.releaseTrainId) {
      await this.prisma.releaseTrain
        .updateMany({
          where: {
            id: deployment.releaseTrainId,
            status: ReleaseTrainStatus.READY_FOR_DEPLOY,
          },
          data: {
            status: ReleaseTrainStatus.RELEASED,
            releasedAt: now,
          },
        })
        .catch(() => undefined);
    }

    return {
      deployment: updatedDeployment,
      system: updatedSystem,
      gates,
    };
  }

  async rollbackDeployment(
    deploymentId: string,
    dto: RollbackDeploymentDto,
    user: AuthenticatedUser,
  ) {
    const target = await this.prisma.systemDeployment.findFirst({
      where: { id: deploymentId, deletedAt: null },
      include: {
        system: {
          include: {
            governingRepo: { select: { latestCommitSha: true } },
          },
        },
      },
    });

    if (!target) {
      throw new NotFoundException(`SystemDeployment "${deploymentId}" not found`);
    }

    const revertCommitSha =
      target.previousCommitSha ||
      target.system.governingRepo.latestCommitSha ||
      target.system.liveCommitSha;

    if (!revertCommitSha) {
      throw new BadRequestException(
        `No previousCommitSha recorded for deployment ${target.code} to roll back to`,
      );
    }

    const rollbackCode = await this.generateDeploymentCode(true);
    const now = new Date();

    const [rollbackRecord, revertedSystem] = await this.prisma.$transaction([
      this.prisma.systemDeployment.create({
        data: {
          code: rollbackCode,
          systemId: target.systemId,
          releaseTrainId: target.releaseTrainId,
          qaSignOffId: target.qaSignOffId,
          approvalRequestId: target.approvalRequestId,
          environment: target.environment,
          versionTag: target.versionTag ? `${target.versionTag}-rollback` : 'rollback',
          commitSha: revertCommitSha,
          previousCommitSha: target.system.liveCommitSha,
          status: DeploymentStatus.SUCCEEDED,
          isRollback: true,
          rollbackOfId: target.id,
          deployedById: user.id,
          deployedAt: now,
          notes:
            dto?.reason?.trim() ||
            `1-Click Rollback of ${target.code} reverting ${target.system.code} to ${revertCommitSha.slice(0, 8)}`,
        },
        include: {
          system: true,
          deployedBy: { select: { id: true, fullName: true, email: true } },
        },
      }),
      this.prisma.managedSystem.update({
        where: { id: target.systemId },
        data: {
          liveCommitSha: revertCommitSha,
          desiredCommitSha: revertCommitSha,
          syncStatus: SystemSyncStatus.SYNCED,
          lastSyncedAt: now,
        },
      }),
    ]);

    if (target.status === DeploymentStatus.SUCCEEDED) {
      await this.prisma.systemDeployment
        .update({
          where: { id: target.id },
          data: { status: DeploymentStatus.ROLLED_BACK },
        })
        .catch(() => undefined);
    }

    return {
      rollbackDeployment: rollbackRecord,
      rolledBackDeploymentId: target.id,
      system: revertedSystem,
    };
  }

  // ==========================================================================
  // INFRA-SRE: LIVE MINIO, REDIS, GITEA & CI/CD RUNNER RESOURCE MONITOR
  // ==========================================================================

  private parseRedisInfo(rawInfo: string): Record<string, string> {
    const parsed: Record<string, string> = {};
    for (const line of rawInfo.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const idx = trimmed.indexOf(':');
      if (idx > 0) {
        parsed[trimmed.slice(0, idx)] = trimmed.slice(idx + 1);
      }
    }
    return parsed;
  }

  private async countBucketLiveObjects(
    bucketName: string,
  ): Promise<{ objectCount: number; totalBytes: number }> {
    return new Promise((resolve) => {
      let objectCount = 0;
      let totalBytes = 0;
      let settled = false;

      const finish = () => {
        if (!settled) {
          settled = true;
          resolve({ objectCount, totalBytes });
        }
      };

      const timer = setTimeout(finish, 2500);

      try {
        const stream = this.storageService
          .getClient()
          .listObjectsV2(bucketName, '', true);
        stream.on('data', (obj) => {
          objectCount += 1;
          totalBytes += obj.size ?? 0;
        });
        stream.on('end', () => {
          clearTimeout(timer);
          finish();
        });
        stream.on('error', () => {
          clearTimeout(timer);
          finish();
        });
      } catch {
        clearTimeout(timer);
        finish();
      }
    });
  }

  async getInfraResources() {
    // 1. Live MinIO Buckets + StoredFile DB breakdown
    let liveBuckets: Array<{ name: string; creationDate?: Date }> = [];
    let minioStatus: 'up' | 'down' = 'up';
    try {
      liveBuckets = await this.storageService.getClient().listBuckets();
    } catch (err) {
      minioStatus = 'down';
      this.logger.warn(`MinIO listBuckets warning: ${(err as Error).message}`);
    }

    const storedFiles = await this.prisma.storedFile.findMany({
      where: { deletedAt: null },
      select: {
        id: true,
        bucket: true,
        module: true,
        sizeBytes: true,
        currentVersion: true,
      },
    });

    const allBucketNames = Array.from(
      new Set([
        ...CANONICAL_MINIO_BUCKETS,
        ...liveBuckets.map((b) => b.name),
      ]),
    );

    const bucketStats = await Promise.all(
      allBucketNames.map(async (name) => {
        const liveMeta = liveBuckets.find((b) => b.name === name);
        const liveTotals =
          minioStatus === 'up' && liveMeta
            ? await this.countBucketLiveObjects(name)
            : { objectCount: 0, totalBytes: 0 };

        // Map StoredFile module records as logical allocation telemetry alongside physical S3 objects
        const dbMatches = storedFiles.filter((f) => {
          if (f.bucket === name) return true;
          if (name === 'dms-files' && f.module === 'DMS') return true;
          if (name === 'vuln-pocs' && f.module === 'VULN') return true;
          if (name === 'ci-artifacts' && f.module === 'CICD') return true;
          if (name === 'ats-cvs' && f.module === 'ATS') return true;
          return false;
        });

        const dbBytes = dbMatches.reduce((acc, f) => acc + (f.sizeBytes || 0), 0);
        const quotaBytes = 10 * 1024 * 1024 * 1024; // 10 GiB enterprise bucket quota
        const effectiveBytes = Math.max(liveTotals.totalBytes, dbBytes);
        const effectiveObjects = Math.max(liveTotals.objectCount, dbMatches.length);

        return {
          name,
          existsInMinio: Boolean(liveMeta),
          createdAt: liveMeta?.creationDate ?? null,
          physicalObjects: liveTotals.objectCount,
          physicalBytes: liveTotals.totalBytes,
          trackedDbFiles: dbMatches.length,
          trackedDbBytes: dbBytes,
          effectiveObjects,
          effectiveBytes,
          quotaBytes,
          utilizationPercent:
            Math.round((effectiveBytes / quotaBytes) * 10000) / 100,
        };
      }),
    );

    // 2. Live Redis INFO + DBSIZE + Sessions/Queues
    const redisClient = this.redisService.getClient();
    let redisStatus: 'up' | 'fallback' = 'fallback';
    let redisDbSize = 0;
    let redisInfoMap: Record<string, string> = {};
    let redisPing = 'PONG';

    try {
      redisPing = await this.redisService.ping();
      if (redisClient && redisClient.status === 'ready') {
        redisStatus = 'up';
        const [rawInfo, dbSize] = await Promise.all([
          redisClient.info(),
          redisClient.dbsize(),
        ]);
        redisInfoMap = this.parseRedisInfo(rawInfo);
        redisDbSize = dbSize;
      }
    } catch (err) {
      this.logger.warn(`Redis resource probe warning: ${(err as Error).message}`);
    }

    const [activeSessionsCount, giteaHealth, pipelines, repoCount, openPrCount] =
      await Promise.all([
        this.prisma.session.count({
          where: { deletedAt: null, revokedAt: null, expiresAt: { gt: new Date() } },
        }),
        this.giteaBridge.checkHealth(),
        this.prisma.ciCdPipeline.findMany({
          where: { deletedAt: null },
          include: {
            repo: { select: { id: true, name: true, fullName: true } },
            department: { select: { code: true, name: true } },
          },
          orderBy: { createdAt: 'desc' },
        }),
        this.prisma.gitRepository.count({ where: { deletedAt: null } }),
        this.prisma.gitPullRequest.count({
          where: { deletedAt: null, status: 'OPEN' },
        }),
      ]);

    const statusCounts: Record<string, number> = {
      SUCCESS: 0,
      FAILED: 0,
      RUNNING: 0,
      QUEUED: 0,
      BLOCKED_GATE: 0,
      OTHER: 0,
    };
    let durationSum = 0;
    let durationCount = 0;
    let totalSecurityFindings = 0;

    for (const p of pipelines) {
      if (p.status in statusCounts) {
        statusCounts[p.status] += 1;
      } else {
        statusCounts.OTHER += 1;
      }
      if (typeof p.durationSeconds === 'number' && p.durationSeconds > 0) {
        durationSum += p.durationSeconds;
        durationCount += 1;
      }
      totalSecurityFindings += p.securityFindingsCount ?? 0;
    }

    const completedRuns = statusCounts.SUCCESS + statusCounts.FAILED + statusCounts.BLOCKED_GATE;
    const passRatePercent =
      completedRuns > 0
        ? Math.round((statusCounts.SUCCESS / completedRuns) * 1000) / 10
        : 100;

    return {
      capturedAt: new Date().toISOString(),
      minio: {
        status: minioStatus,
        primaryBucket: this.storageService.getBucketName(),
        totalBuckets: bucketStats.length,
        totalTrackedFiles: storedFiles.length,
        totalBytes: bucketStats.reduce((sum, b) => sum + b.physicalBytes, 0),
        buckets: bucketStats,
      },
      redis: {
        status: redisStatus,
        ping: redisPing,
        version: redisInfoMap.redis_version ?? '7.x',
        uptimeSeconds: Number(redisInfoMap.uptime_in_seconds ?? 0),
        connectedClients: Number(redisInfoMap.connected_clients ?? 1),
        usedMemoryBytes: Number(redisInfoMap.used_memory ?? 0),
        usedMemoryHuman: redisInfoMap.used_memory_human ?? '0B',
        usedMemoryPeakHuman: redisInfoMap.used_memory_peak_human ?? '0B',
        totalKeys: redisDbSize,
        opsPerSec: Number(redisInfoMap.instantaneous_ops_per_sec ?? 0),
        totalCommandsProcessed: Number(redisInfoMap.total_commands_processed ?? 0),
        keyspaceHits: Number(redisInfoMap.keyspace_hits ?? 0),
        keyspaceMisses: Number(redisInfoMap.keyspace_misses ?? 0),
        activeAuthSessions: activeSessionsCount,
        queuedPipelineJobs: statusCounts.QUEUED + statusCounts.RUNNING,
      },
      gitea: {
        ...giteaHealth,
        synchronizedRepositories: repoCount,
        openPullRequests: openPrCount,
      },
      cicdRunners: {
        totalPipelines: pipelines.length,
        statusCounts,
        passRatePercent,
        avgDurationSeconds:
          durationCount > 0 ? Math.round((durationSum / durationCount) * 10) / 10 : 0,
        totalSecurityFindings,
        recentPipelines: pipelines.slice(0, 10).map((p) => ({
          id: p.id,
          code: p.code,
          repoFullName: p.repo.fullName,
          departmentCode: p.department.code,
          branch: p.branch,
          commitSha: p.commitSha,
          status: p.status,
          durationSeconds: p.durationSeconds,
          securityFindingsCount: p.securityFindingsCount,
          createdAt: p.createdAt,
        })),
      },
    };
  }
}
