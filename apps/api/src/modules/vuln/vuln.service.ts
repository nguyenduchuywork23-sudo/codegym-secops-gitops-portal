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
  DocumentCategory,
  DocumentStatus,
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
  PrismaService,
  RbacService,
  StorageService,
} from '../../core';
import {
  calculateCvss31,
  computeDefaultSlaDeadline,
  scoreToSeverity,
} from './cvss.util';
import {
  CalculateCvssDto,
  CreateVulnCommentDto,
  CreateVulnerabilityDto,
  CreateVulnPocDto,
  CreateVulnProjectDto,
  ExportVulnReportDto,
  RequestVulnExceptionDto,
  UpdateVulnerabilityDto,
  UpdateVulnProjectDto,
  UpsertProjectMemberDto,
} from './dto/vuln.dto';

const ALLOWED_STATUS_TRANSITIONS: Record<VulnStatus, VulnStatus[]> = {
  [VulnStatus.DRAFT]: [
    VulnStatus.OPEN,
    VulnStatus.IN_PROGRESS,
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

const DEVELOPER_ALLOWED_TARGET_STATUSES = new Set<VulnStatus>([
  VulnStatus.OPEN,
  VulnStatus.IN_PROGRESS,
  VulnStatus.READY_FOR_RETEST,
]);

@Injectable()
export class VulnService {
  private readonly logger = new Logger(VulnService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly rbacService: RbacService,
    private readonly storageService: StorageService,
    private readonly approvalService: ApprovalEngineService,
  ) {}

  mapProjectRoleToAccessLevel(role: VulnProjectRole): AccessLevel {
    switch (role) {
      case VulnProjectRole.LEAD:
        return AccessLevel.ADMIN;
      case VulnProjectRole.PENTESTER:
        return AccessLevel.WRITE;
      case VulnProjectRole.DEVELOPER:
      case VulnProjectRole.VIEWER:
      default:
        return AccessLevel.READ;
    }
  }

  calculateCvss(dto: CalculateCvssDto) {
    return calculateCvss31(dto.vector);
  }

  private computeVulnStats(
    vulnerabilities: Array<{
      severity: VulnSeverity;
      status: VulnStatus;
      slaDeadline?: Date | null;
    }>,
  ) {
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
      bySeverity[v.severity] = (bySeverity[v.severity] ?? 0) + 1;
      byStatus[v.status] = (byStatus[v.status] ?? 0) + 1;
      const isResolved =
        v.status === VulnStatus.CLOSED || v.status === VulnStatus.RISK_ACCEPTED;
      if (!isResolved && v.slaDeadline && new Date(v.slaDeadline) < now) {
        overdueCount += 1;
      }
    }

    return {
      total: vulnerabilities.length,
      bySeverity,
      byStatus,
      overdueCount,
    };
  }

  private async generateProjectCode(explicitCode?: string): Promise<string> {
    if (explicitCode && explicitCode.trim()) {
      const normalized = explicitCode.trim().toUpperCase();
      const existing = await this.prisma.vulnProject.findUnique({
        where: { code: normalized },
      });
      if (existing) {
        throw new ConflictException(`Project code "${normalized}" already exists`);
      }
      return normalized;
    }

    const year = new Date().getFullYear();
    const prefix = `PRJ-${year}-`;
    const existingCodes = await this.prisma.vulnProject.findMany({
      where: { code: { startsWith: prefix } },
      select: { code: true },
    });

    let maxNum = 0;
    for (const item of existingCodes) {
      const suffix = item.code.slice(prefix.length);
      const parsed = Number.parseInt(suffix, 10);
      if (!Number.isNaN(parsed) && parsed > maxNum) {
        maxNum = parsed;
      }
    }

    let candidateNum = maxNum + 1;
    // Ensure collision-free code
    while (true) {
      const candidate = `${prefix}${String(candidateNum).padStart(3, '0')}`;
      const exists = await this.prisma.vulnProject.findUnique({
        where: { code: candidate },
      });
      if (!exists) return candidate;
      candidateNum += 1;
    }
  }

  private async generateVulnerabilityCode(explicitCode?: string): Promise<string> {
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
      const suffix = item.code.slice(prefix.length);
      const parsed = Number.parseInt(suffix, 10);
      if (!Number.isNaN(parsed) && parsed > maxNum) {
        maxNum = parsed;
      }
    }

    let candidateNum = maxNum + 1;
    while (true) {
      const candidate = `${prefix}${String(candidateNum).padStart(3, '0')}`;
      const exists = await this.prisma.vulnerability.findUnique({
        where: { code: candidate },
      });
      if (!exists) return candidate;
      candidateNum += 1;
    }
  }

  // ==========================================================================
  // PROJECTS & STRICT MEMBER ISOLATION
  // ==========================================================================

  async listProjects(user: AuthenticatedUser) {
    const isAdmin = user.roles.includes('ADMIN');
    const aclLevelByProject = new Map<string, AccessLevel>();

    let projectIdFilter: string[] | undefined;

    if (!isAdmin) {
      const activeAcls = await this.prisma.resourceAcl.findMany({
        where: {
          resourceType: 'PROJECT',
          userId: user.id,
          deletedAt: null,
          OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
        },
      });

      if (activeAcls.length === 0) {
        return [];
      }

      for (const acl of activeAcls) {
        aclLevelByProject.set(acl.resourceId, acl.accessLevel);
      }
      projectIdFilter = Array.from(aclLevelByProject.keys());
    }

    const projects = await this.prisma.vulnProject.findMany({
      where: {
        deletedAt: null,
        ...(projectIdFilter ? { id: { in: projectIdFilter } } : {}),
      },
      include: {
        lead: {
          select: { id: true, email: true, fullName: true, department: true },
        },
        dmsFolder: {
          select: { id: true, name: true, slug: true, path: true },
        },
        members: {
          where: { deletedAt: null },
          include: {
            user: {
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
        vulnerabilities: {
          where: { deletedAt: null },
          select: {
            id: true,
            severity: true,
            status: true,
            slaDeadline: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return projects.map((proj) => {
      const stats = this.computeVulnStats(proj.vulnerabilities);
      const myMembership = proj.members.find((m) => m.userId === user.id);
      const myAccessLevel = isAdmin
        ? AccessLevel.ADMIN
        : (aclLevelByProject.get(proj.id) ?? AccessLevel.READ);
      const { vulnerabilities: _vulns, ...rest } = proj;
      return {
        ...rest,
        stats,
        myAccessLevel,
        myProjectRole: myMembership?.projectRole ?? (isAdmin ? VulnProjectRole.LEAD : null),
      };
    });
  }

  async createProject(dto: CreateVulnProjectDto, user: AuthenticatedUser) {
    const leadId = dto.leadId ?? user.id;
    const leadUser = await this.prisma.user.findFirst({
      where: { id: leadId, deletedAt: null },
    });
    if (!leadUser) {
      throw new NotFoundException(`Lead user ${leadId} not found`);
    }

    if (dto.dmsFolderId) {
      const folder = await this.prisma.dmsFolder.findFirst({
        where: { id: dto.dmsFolderId, deletedAt: null },
      });
      if (!folder) {
        throw new NotFoundException(`DMS folder ${dto.dmsFolderId} not found`);
      }
    }

    const code = await this.generateProjectCode(dto.code);

    const project = await this.prisma.vulnProject.create({
      data: {
        code,
        name: dto.name.trim(),
        clientName: dto.clientName?.trim() || null,
        description: dto.description?.trim() || null,
        scopeAssets: dto.scopeAssets ?? [],
        status: dto.status ?? VulnProjectStatus.ACTIVE,
        startDate: dto.startDate ? new Date(dto.startDate) : null,
        endDate: dto.endDate ? new Date(dto.endDate) : null,
        leadId,
        dmsFolderId: dto.dmsFolderId ?? null,
        createdById: user.id,
      },
    });

    // Create LEAD membership + PROJECT ADMIN ACL for leadId
    await this.prisma.vulnProjectMember.upsert({
      where: {
        projectId_userId: {
          projectId: project.id,
          userId: leadId,
        },
      },
      update: {
        projectRole: VulnProjectRole.LEAD,
        addedById: user.id,
        deletedAt: null,
      },
      create: {
        projectId: project.id,
        userId: leadId,
        projectRole: VulnProjectRole.LEAD,
        addedById: user.id,
      },
    });

    await this.rbacService.grantResourceAcl(
      {
        resourceType: 'PROJECT',
        resourceId: project.id,
        userId: leadId,
        accessLevel: AccessLevel.ADMIN,
      },
      user.id,
    );

    // If creator differs from leadId, also grant creator membership & ADMIN ACL
    if (user.id !== leadId) {
      await this.prisma.vulnProjectMember.upsert({
        where: {
          projectId_userId: {
            projectId: project.id,
            userId: user.id,
          },
        },
        update: {
          projectRole: VulnProjectRole.LEAD,
          addedById: user.id,
          deletedAt: null,
        },
        create: {
          projectId: project.id,
          userId: user.id,
          projectRole: VulnProjectRole.LEAD,
          addedById: user.id,
        },
      });

      await this.rbacService.grantResourceAcl(
        {
          resourceType: 'PROJECT',
          resourceId: project.id,
          userId: user.id,
          accessLevel: AccessLevel.ADMIN,
        },
        user.id,
      );
    }

    return this.getProjectById(project.id, user);
  }

  async getProjectById(projectId: string, user?: AuthenticatedUser) {
    const project = await this.prisma.vulnProject.findFirst({
      where: { id: projectId, deletedAt: null },
      include: {
        lead: {
          select: {
            id: true,
            email: true,
            fullName: true,
            department: true,
            jobTitle: true,
          },
        },
        createdBy: {
          select: { id: true, email: true, fullName: true },
        },
        dmsFolder: {
          select: { id: true, name: true, slug: true, path: true },
        },
        exportedReports: {
          where: { deletedAt: null },
          orderBy: { updatedAt: 'desc' },
          include: {
            versions: {
              where: { deletedAt: null },
              orderBy: { versionNumber: 'desc' },
              select: {
                id: true,
                versionNumber: true,
                versionLabel: true,
                status: true,
                isOfficial: true,
                publishedAt: true,
                createdAt: true,
              },
            },
          },
        },
        members: {
          where: { deletedAt: null },
          include: {
            user: {
              select: {
                id: true,
                email: true,
                fullName: true,
                department: true,
                jobTitle: true,
              },
            },
          },
          orderBy: { createdAt: 'asc' },
        },
        vulnerabilities: {
          where: { deletedAt: null },
          include: {
            reportedBy: {
              select: { id: true, email: true, fullName: true },
            },
            assignedTo: {
              select: { id: true, email: true, fullName: true },
            },
            verifiedBy: {
              select: { id: true, email: true, fullName: true },
            },
            approvalRequest: {
              select: {
                id: true,
                status: true,
                currentStep: true,
                totalSteps: true,
                summary: true,
                decidedAt: true,
              },
            },
            pocFiles: {
              where: { deletedAt: null },
              select: { id: true },
            },
            comments: {
              where: { deletedAt: null },
              select: { id: true },
            },
          },
          orderBy: [{ cvssScore: 'desc' }, { createdAt: 'desc' }],
        },
      },
    });

    if (!project) {
      throw new NotFoundException(`Vulnerability project ${projectId} not found`);
    }

    const stats = this.computeVulnStats(project.vulnerabilities);
    const formattedVulns = project.vulnerabilities.map((v) => {
      const { pocFiles, comments, ...rest } = v;
      return {
        ...rest,
        pocCount: pocFiles.length,
        commentCount: comments.length,
      };
    });

    let myAccessLevel: AccessLevel = AccessLevel.READ;
    if (user) {
      if (user.roles.includes('ADMIN')) {
        myAccessLevel = AccessLevel.ADMIN;
      } else {
        const canAdmin = await this.rbacService.checkResourceAccess(
          user.id,
          user.roles,
          'PROJECT',
          project.id,
          AccessLevel.ADMIN,
        );
        const canWrite =
          canAdmin ||
          (await this.rbacService.checkResourceAccess(
            user.id,
            user.roles,
            'PROJECT',
            project.id,
            AccessLevel.WRITE,
          ));
        myAccessLevel = canAdmin
          ? AccessLevel.ADMIN
          : canWrite
            ? AccessLevel.WRITE
            : AccessLevel.READ;
      }
    }

    const myMembership = user
      ? project.members.find((m) => m.userId === user.id)
      : undefined;

    return {
      ...project,
      vulnerabilities: formattedVulns,
      stats,
      myAccessLevel,
      myProjectRole:
        myMembership?.projectRole ??
        (user?.roles.includes('ADMIN') ? VulnProjectRole.LEAD : null),
    };
  }

  async updateProject(
    projectId: string,
    dto: UpdateVulnProjectDto,
    actor: AuthenticatedUser,
  ) {
    const existing = await this.prisma.vulnProject.findFirst({
      where: { id: projectId, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException(`Vulnerability project ${projectId} not found`);
    }

    if (dto.leadId && dto.leadId !== existing.leadId) {
      const newLead = await this.prisma.user.findFirst({
        where: { id: dto.leadId, deletedAt: null },
      });
      if (!newLead) {
        throw new NotFoundException(`Lead user ${dto.leadId} not found`);
      }

      await this.prisma.vulnProjectMember.upsert({
        where: {
          projectId_userId: {
            projectId,
            userId: dto.leadId,
          },
        },
        update: {
          projectRole: VulnProjectRole.LEAD,
          addedById: actor.id,
          deletedAt: null,
        },
        create: {
          projectId,
          userId: dto.leadId,
          projectRole: VulnProjectRole.LEAD,
          addedById: actor.id,
        },
      });

      await this.rbacService.grantResourceAcl(
        {
          resourceType: 'PROJECT',
          resourceId: projectId,
          userId: dto.leadId,
          accessLevel: AccessLevel.ADMIN,
        },
        actor.id,
      );
    }

    await this.prisma.vulnProject.update({
      where: { id: projectId },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.clientName !== undefined
          ? { clientName: dto.clientName?.trim() || null }
          : {}),
        ...(dto.description !== undefined
          ? { description: dto.description?.trim() || null }
          : {}),
        ...(dto.scopeAssets !== undefined ? { scopeAssets: dto.scopeAssets } : {}),
        ...(dto.status !== undefined ? { status: dto.status } : {}),
        ...(dto.startDate !== undefined
          ? { startDate: dto.startDate ? new Date(dto.startDate) : null }
          : {}),
        ...(dto.endDate !== undefined
          ? { endDate: dto.endDate ? new Date(dto.endDate) : null }
          : {}),
        ...(dto.leadId !== undefined ? { leadId: dto.leadId } : {}),
        ...(dto.dmsFolderId !== undefined ? { dmsFolderId: dto.dmsFolderId } : {}),
      },
    });

    return this.getProjectById(projectId, actor);
  }

  async deleteProject(projectId: string) {
    const existing = await this.prisma.vulnProject.findFirst({
      where: { id: projectId, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException(`Vulnerability project ${projectId} not found`);
    }

    const now = new Date();
    await this.prisma.$transaction([
      this.prisma.vulnProject.update({
        where: { id: projectId },
        data: { deletedAt: now },
      }),
      this.prisma.vulnProjectMember.updateMany({
        where: { projectId, deletedAt: null },
        data: { deletedAt: now },
      }),
      this.prisma.resourceAcl.updateMany({
        where: { resourceType: 'PROJECT', resourceId: projectId, deletedAt: null },
        data: { deletedAt: now },
      }),
    ]);

    return { deleted: true, id: projectId };
  }

  async upsertProjectMember(
    projectId: string,
    dto: UpsertProjectMemberDto,
    actor: AuthenticatedUser,
  ) {
    const project = await this.prisma.vulnProject.findFirst({
      where: { id: projectId, deletedAt: null },
    });
    if (!project) {
      throw new NotFoundException(`Vulnerability project ${projectId} not found`);
    }

    const targetUser = await this.prisma.user.findFirst({
      where: { id: dto.userId, deletedAt: null },
    });
    if (!targetUser) {
      throw new NotFoundException(`User ${dto.userId} not found`);
    }

    const member = await this.prisma.vulnProjectMember.upsert({
      where: {
        projectId_userId: {
          projectId,
          userId: dto.userId,
        },
      },
      update: {
        projectRole: dto.projectRole,
        addedById: actor.id,
        deletedAt: null,
      },
      create: {
        projectId,
        userId: dto.userId,
        projectRole: dto.projectRole,
        addedById: actor.id,
      },
      include: {
        user: {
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

    const accessLevel = this.mapProjectRoleToAccessLevel(dto.projectRole);
    await this.rbacService.grantResourceAcl(
      {
        resourceType: 'PROJECT',
        resourceId: projectId,
        userId: dto.userId,
        accessLevel,
      },
      actor.id,
    );

    return {
      ...member,
      accessLevel,
    };
  }

  async removeProjectMember(projectId: string, memberUserId: string) {
    const project = await this.prisma.vulnProject.findFirst({
      where: { id: projectId, deletedAt: null },
    });
    if (!project) {
      throw new NotFoundException(`Vulnerability project ${projectId} not found`);
    }

    if (project.leadId === memberUserId) {
      throw new BadRequestException(
        'Cannot remove the designated Project Lead; reassign project lead first.',
      );
    }

    const member = await this.prisma.vulnProjectMember.findUnique({
      where: {
        projectId_userId: {
          projectId,
          userId: memberUserId,
        },
      },
    });

    if (!member || member.deletedAt) {
      throw new NotFoundException(`Member ${memberUserId} not found in project`);
    }

    await this.prisma.vulnProjectMember.update({
      where: { id: member.id },
      data: { deletedAt: new Date() },
    });

    try {
      await this.rbacService.revokeResourceAcl('PROJECT', projectId, memberUserId);
    } catch {
      // Ignore if ACL was already absent
    }

    return {
      removed: true,
      projectId,
      userId: memberUserId,
    };
  }

  // ==========================================================================
  // VULNERABILITY LIFECYCLE, CVSS, SLA & IDOR PROTECTION
  // ==========================================================================

  async listProjectVulnerabilities(
    projectId: string,
    filters?: {
      severity?: VulnSeverity;
      status?: VulnStatus;
      search?: string;
      assignedToId?: string;
    },
  ) {
    const project = await this.prisma.vulnProject.findFirst({
      where: { id: projectId, deletedAt: null },
    });
    if (!project) {
      throw new NotFoundException(`Vulnerability project ${projectId} not found`);
    }

    const vulns = await this.prisma.vulnerability.findMany({
      where: {
        projectId,
        deletedAt: null,
        ...(filters?.severity ? { severity: filters.severity } : {}),
        ...(filters?.status ? { status: filters.status } : {}),
        ...(filters?.assignedToId ? { assignedToId: filters.assignedToId } : {}),
        ...(filters?.search
          ? {
              OR: [
                { title: { contains: filters.search, mode: 'insensitive' } },
                { code: { contains: filters.search, mode: 'insensitive' } },
                { affectedAsset: { contains: filters.search, mode: 'insensitive' } },
                { cweId: { contains: filters.search, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      include: {
        reportedBy: { select: { id: true, email: true, fullName: true } },
        assignedTo: { select: { id: true, email: true, fullName: true } },
        verifiedBy: { select: { id: true, email: true, fullName: true } },
        approvalRequest: {
          select: {
            id: true,
            status: true,
            currentStep: true,
            totalSteps: true,
            summary: true,
            decidedAt: true,
          },
        },
        pocFiles: { where: { deletedAt: null }, select: { id: true } },
        comments: { where: { deletedAt: null }, select: { id: true } },
      },
      orderBy: [{ cvssScore: 'desc' }, { createdAt: 'desc' }],
    });

    return vulns.map((v) => {
      const { pocFiles, comments, ...rest } = v;
      return {
        ...rest,
        pocCount: pocFiles.length,
        commentCount: comments.length,
      };
    });
  }

  async createVulnerability(
    projectId: string,
    dto: CreateVulnerabilityDto,
    user: AuthenticatedUser,
  ) {
    const project = await this.prisma.vulnProject.findFirst({
      where: { id: projectId, deletedAt: null },
    });
    if (!project) {
      throw new NotFoundException(`Vulnerability project ${projectId} not found`);
    }

    if (dto.status === VulnStatus.RISK_ACCEPTED) {
      throw new BadRequestException(
        'Cannot create a vulnerability directly as RISK_ACCEPTED; submit a VULN_EXCEPTION approval request after logging the finding.',
      );
    }

    if (dto.assignedToId) {
      const assignee = await this.prisma.user.findFirst({
        where: { id: dto.assignedToId, deletedAt: null },
      });
      if (!assignee) {
        throw new NotFoundException(`Assigned user ${dto.assignedToId} not found`);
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

    const code = await this.generateVulnerabilityCode(dto.code);
    const initialStatus = dto.status ?? VulnStatus.OPEN;

    const created = await this.prisma.vulnerability.create({
      data: {
        projectId,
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
      include: {
        project: { select: { id: true, code: true, name: true } },
        reportedBy: { select: { id: true, email: true, fullName: true } },
        assignedTo: { select: { id: true, email: true, fullName: true } },
        verifiedBy: { select: { id: true, email: true, fullName: true } },
      },
    });

    return created;
  }

  private async assertVulnProjectReadAccess(
    projectId: string,
    user: AuthenticatedUser,
  ): Promise<void> {
    const hasAccess = await this.rbacService.checkResourceAccess(
      user.id,
      user.roles ?? [],
      'PROJECT',
      projectId,
      AccessLevel.READ,
    );

    if (!hasAccess) {
      throw new ForbiddenException(
        `Access denied to PROJECT resource (${projectId}) — requires READ ACL`,
      );
    }
  }

  async getVulnerabilityById(vulnId: string, user: AuthenticatedUser) {
    const vuln = await this.prisma.vulnerability.findFirst({
      where: { id: vulnId, deletedAt: null },
      include: {
        project: {
          select: {
            id: true,
            code: true,
            name: true,
            clientName: true,
            status: true,
            leadId: true,
            dmsFolderId: true,
          },
        },
        reportedBy: {
          select: { id: true, email: true, fullName: true, department: true },
        },
        assignedTo: {
          select: { id: true, email: true, fullName: true, department: true },
        },
        verifiedBy: {
          select: { id: true, email: true, fullName: true, department: true },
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
        pocFiles: {
          where: { deletedAt: null },
          orderBy: { createdAt: 'desc' },
          include: {
            file: true,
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
    });

    if (!vuln) {
      throw new NotFoundException(`Vulnerability ${vulnId} not found`);
    }

    await this.assertVulnProjectReadAccess(vuln.projectId, user);

    const enrichedPocs = await Promise.all(
      vuln.pocFiles.map(async (poc) => {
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

    return {
      ...vuln,
      pocFiles: enrichedPocs,
    };
  }

  async updateVulnerability(
    vulnId: string,
    dto: UpdateVulnerabilityDto,
    user: AuthenticatedUser,
  ) {
    const vuln = await this.prisma.vulnerability.findFirst({
      where: { id: vulnId, deletedAt: null },
      include: {
        project: {
          include: {
            members: { where: { deletedAt: null } },
          },
        },
      },
    });

    if (!vuln) {
      throw new NotFoundException(`Vulnerability ${vulnId} not found`);
    }

    const hasWriteAcl = await this.rbacService.checkResourceAccess(
      user.id,
      user.roles ?? [],
      'PROJECT',
      vuln.projectId,
      AccessLevel.WRITE,
    );

    if (!hasWriteAcl) {
      // Must at least have READ ACL on project (IDOR protection)
      await this.assertVulnProjectReadAccess(vuln.projectId, user);

      const memberRecord = vuln.project.members.find((m) => m.userId === user.id);
      const isDeveloperMember =
        vuln.assignedToId === user.id ||
        memberRecord?.projectRole === VulnProjectRole.DEVELOPER;

      if (!isDeveloperMember) {
        throw new ForbiddenException(
          'Project WRITE access or assigned developer membership is required to update this vulnerability',
        );
      }

      // Developer with READ ACL may only move status along OPEN -> IN_PROGRESS -> READY_FOR_RETEST and update remediation notes
      const forbiddenFieldsForDev: Array<keyof UpdateVulnerabilityDto> = [
        'title',
        'description',
        'impact',
        'affectedAsset',
        'cweId',
        'owaspCategory',
        'cvssVector',
        'cvssScore',
        'severity',
        'slaDeadline',
        'assignedToId',
      ];
      for (const field of forbiddenFieldsForDev) {
        if (dto[field] !== undefined) {
          throw new ForbiddenException(
            `Developers with READ project ACL cannot modify field "${field}"`,
          );
        }
      }

      if (
        dto.status !== undefined &&
        dto.status !== vuln.status &&
        !DEVELOPER_ALLOWED_TARGET_STATUSES.has(dto.status)
      ) {
        throw new ForbiddenException(
          `Developers can only transition status between OPEN, IN_PROGRESS, and READY_FOR_RETEST (attempted: ${dto.status})`,
        );
      }
    }

    // Lifecycle & Trigger 1 (VULN_EXCEPTION) enforcement
    if (dto.status !== undefined && dto.status !== vuln.status) {
      const allowedNext = ALLOWED_STATUS_TRANSITIONS[vuln.status] ?? [];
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
            'Cannot mark vulnerability as RISK_ACCEPTED without an APPROVED VULN_EXCEPTION request from the Approval Engine.',
          );
        }
      }
    } else if (dto.status === VulnStatus.RISK_ACCEPTED && vuln.status !== VulnStatus.RISK_ACCEPTED) {
      const isApproved = await this.approvalService.isEntityApproved(
        ApprovalEntityType.VULN_EXCEPTION,
        vuln.id,
      );
      if (!isApproved) {
        throw new BadRequestException(
          'Cannot mark vulnerability as RISK_ACCEPTED without an APPROVED VULN_EXCEPTION request from the Approval Engine.',
        );
      }
    }

    if (dto.assignedToId) {
      const assignee = await this.prisma.user.findFirst({
        where: { id: dto.assignedToId, deletedAt: null },
      });
      if (!assignee) {
        throw new NotFoundException(`Assigned user ${dto.assignedToId} not found`);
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

    const updated = await this.prisma.vulnerability.update({
      where: { id: vuln.id },
      data: {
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
      include: {
        project: { select: { id: true, code: true, name: true } },
        reportedBy: { select: { id: true, email: true, fullName: true } },
        assignedTo: { select: { id: true, email: true, fullName: true } },
        verifiedBy: { select: { id: true, email: true, fullName: true } },
        approvalRequest: true,
      },
    });

    return updated;
  }

  // ==========================================================================
  // TRIGGER 1: VULN_EXCEPTION APPROVAL WORKFLOW
  // ==========================================================================

  async requestRiskException(
    vulnId: string,
    dto: RequestVulnExceptionDto,
    user: AuthenticatedUser,
  ) {
    const vuln = await this.prisma.vulnerability.findFirst({
      where: { id: vulnId, deletedAt: null },
      include: {
        project: { select: { id: true, code: true, name: true } },
      },
    });

    if (!vuln) {
      throw new NotFoundException(`Vulnerability ${vulnId} not found`);
    }

    await this.assertVulnProjectReadAccess(vuln.projectId, user);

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
        `A pending VULN_EXCEPTION approval request (${existingPending.id}) already exists for this vulnerability`,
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
          projectId: vuln.projectId,
          projectCode: vuln.project.code,
          projectName: vuln.project.name,
          justification: dto.justification.trim(),
          compensatingControls: dto.compensatingControls?.trim() || null,
        },
      },
      user.id,
    );

    const updatedVuln = await this.prisma.vulnerability.update({
      where: { id: vuln.id },
      data: {
        riskJustification: dto.justification.trim(),
        approvalRequestId: approvalRequest.id,
      },
      include: {
        project: { select: { id: true, code: true, name: true } },
        approvalRequest: true,
      },
    });

    return {
      vulnerability: updatedVuln,
      approvalRequest,
    };
  }

  @OnEvent(ApprovalEvents.VULN_EXCEPTION_APPROVED)
  async handleVulnExceptionApproved(payload: ApprovalDecisionEventPayload): Promise<void> {
    if (payload.entityType !== ApprovalEntityType.VULN_EXCEPTION) {
      return;
    }

    try {
      const vuln = await this.prisma.vulnerability.update({
        where: { id: payload.entityId },
        data: {
          status: VulnStatus.RISK_ACCEPTED,
          resolvedAt: payload.decidedAt ?? new Date(),
          approvalRequestId: payload.requestId,
        },
      });

      this.logger.log(
        `Vulnerability ${vuln.code} (${vuln.id}) automatically transitioned to RISK_ACCEPTED via approval ${payload.requestId}`,
      );
    } catch {
      this.logger.warn(
        `Received VULN_EXCEPTION_APPROVED for unknown vulnerability ${payload.entityId}`,
      );
    }
  }

  @OnEvent(ApprovalEvents.VULN_EXCEPTION_REJECTED)
  async handleVulnExceptionRejected(payload: ApprovalDecisionEventPayload): Promise<void> {
    if (payload.entityType !== ApprovalEntityType.VULN_EXCEPTION) {
      return;
    }

    this.logger.log(
      `VULN_EXCEPTION approval ${payload.requestId} rejected for entity ${payload.entityId}`,
    );
  }

  // ==========================================================================
  // POC ATTACHMENTS & COMMENTS
  // ==========================================================================

  async addPoc(vulnId: string, dto: CreateVulnPocDto, user: AuthenticatedUser) {
    const vuln = await this.prisma.vulnerability.findFirst({
      where: { id: vulnId, deletedAt: null },
    });
    if (!vuln) {
      throw new NotFoundException(`Vulnerability ${vulnId} not found`);
    }

    await this.assertVulnProjectReadAccess(vuln.projectId, user);

    let targetFileId: string;

    if (dto.base64Content && dto.fileName && dto.mimeType) {
      const cleanedBase64 = dto.base64Content.replace(/^data:[^;]+;base64,/, '');
      const buffer = Buffer.from(cleanedBase64, 'base64');
      if (buffer.length === 0) {
        throw new BadRequestException('PoC file buffer cannot be empty');
      }

      const uploaded = await this.storageService.uploadBuffer(
        {
          fileName: dto.fileName,
          mimeType: dto.mimeType,
          buffer,
          module: 'VULN',
          entityType: 'VULNERABILITY',
          entityId: vuln.id,
          changeNote: dto.caption || `PoC attachment for ${vuln.code}`,
        },
        user.id,
      );
      targetFileId = uploaded.file.id;
    } else if (dto.fileId) {
      const existingFile = await this.prisma.storedFile.findFirst({
        where: { id: dto.fileId, deletedAt: null },
      });
      if (!existingFile) {
        throw new NotFoundException(`StoredFile ${dto.fileId} not found`);
      }
      await this.storageService.confirmVersionUploaded(existingFile.id).catch(() => null);
      targetFileId = existingFile.id;
    } else {
      throw new BadRequestException(
        'Provide either inline upload fields (fileName, mimeType, base64Content) or fileId from presigned upload',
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
        file: true,
        uploadedBy: { select: { id: true, email: true, fullName: true } },
      },
    });

    let downloadUrl: string | null = null;
    try {
      const presigned = await this.storageService.getPresignedDownloadUrl(targetFileId);
      downloadUrl = presigned.downloadUrl;
    } catch {
      downloadUrl = null;
    }

    return {
      ...poc,
      downloadUrl,
    };
  }

  async listPocs(vulnId: string, user: AuthenticatedUser) {
    const vuln = await this.prisma.vulnerability.findFirst({
      where: { id: vulnId, deletedAt: null },
    });
    if (!vuln) {
      throw new NotFoundException(`Vulnerability ${vulnId} not found`);
    }

    await this.assertVulnProjectReadAccess(vuln.projectId, user);

    const pocs = await this.prisma.vulnerabilityPoc.findMany({
      where: { vulnerabilityId: vuln.id, deletedAt: null },
      include: {
        file: true,
        uploadedBy: { select: { id: true, email: true, fullName: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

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

  async addComment(
    vulnId: string,
    dto: CreateVulnCommentDto,
    user: AuthenticatedUser,
  ) {
    const vuln = await this.prisma.vulnerability.findFirst({
      where: { id: vulnId, deletedAt: null },
    });
    if (!vuln) {
      throw new NotFoundException(`Vulnerability ${vulnId} not found`);
    }

    await this.assertVulnProjectReadAccess(vuln.projectId, user);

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

  async listComments(vulnId: string, user: AuthenticatedUser) {
    const vuln = await this.prisma.vulnerability.findFirst({
      where: { id: vulnId, deletedAt: null },
    });
    if (!vuln) {
      throw new NotFoundException(`Vulnerability ${vulnId} not found`);
    }

    await this.assertVulnProjectReadAccess(vuln.projectId, user);

    return this.prisma.vulnerabilityComment.findMany({
      where: { vulnerabilityId: vuln.id, deletedAt: null },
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
      orderBy: { createdAt: 'asc' },
    });
  }

  // ==========================================================================
  // TRIGGER 2: PUSH EXECUTIVE REPORT TO DMS (v1.0, v2.0...)
  // ==========================================================================

  private buildExecutiveMarkdownReport(
    project: {
      code: string;
      name: string;
      clientName: string | null;
      description: string | null;
      scopeAssets: unknown;
      status: VulnProjectStatus;
      startDate: Date | null;
      endDate: Date | null;
      lead: { fullName: string; email: string };
      members: Array<{
        projectRole: VulnProjectRole;
        user: { fullName: string; email: string };
      }>;
      vulnerabilities: Array<{
        code: string;
        title: string;
        description: string;
        impact: string | null;
        remediation: string | null;
        references: string | null;
        affectedAsset: string | null;
        cweId: string | null;
        owaspCategory: string | null;
        cvssVector: string | null;
        cvssScore: number;
        severity: VulnSeverity;
        status: VulnStatus;
        slaDeadline: Date | null;
        riskJustification: string | null;
        reportedBy: { fullName: string };
        assignedTo: { fullName: string } | null;
        pocFiles: Array<{ caption: string | null; file: { originalName: string } }>;
      }>;
    },
    versionLabel: string,
    exportedBy: AuthenticatedUser,
  ): string {
    const stats = this.computeVulnStats(project.vulnerabilities);
    const now = new Date();
    const scopeList = Array.isArray(project.scopeAssets)
      ? (project.scopeAssets as string[])
      : [];

    const overallRisk =
      stats.bySeverity.CRITICAL > 0
        ? 'CRITICAL'
        : stats.bySeverity.HIGH > 0
          ? 'HIGH'
          : stats.bySeverity.MEDIUM > 0
            ? 'MODERATE'
            : stats.bySeverity.LOW > 0
              ? 'LOW'
              : 'INFORMATIONAL';

    const lines: string[] = [
      `# Executive & Technical Penetration Test Report`,
      ``,
      `| Attribute | Value |`,
      `| --- | --- |`,
      `| **Project Name** | ${project.name} |`,
      `| **Project Code** | \`${project.code}\` |`,
      `| **Client / Business Unit** | ${project.clientName || 'Internal Enterprise Platform'} |`,
      `| **Assessment Status** | \`${project.status}\` |`,
      `| **Assessment Lead** | ${project.lead.fullName} (${project.lead.email}) |`,
      `| **Report Version** | \`${versionLabel}\` (OFFICIAL PUBLISHED) |`,
      `| **Exported By** | ${exportedBy.fullName} (${exportedBy.email}) |`,
      `| **Generated At (UTC)** | ${now.toISOString()} |`,
      ``,
      `---`,
      ``,
      `## 1. Executive Summary`,
      ``,
      project.description ||
        `This security assessment evaluated the confidentiality, integrity, and availability posture of ${project.name}.`,
      ``,
      `- **Overall Risk Rating:** **${overallRisk}**`,
      `- **Total Logged Findings:** **${stats.total}**`,
      `- **SLA Overdue Findings:** **${stats.overdueCount}**`,
      `- **Resolved / Closed Findings:** **${stats.byStatus.CLOSED}**`,
      `- **Approved Risk Exceptions:** **${stats.byStatus.RISK_ACCEPTED}**`,
      ``,
      `## 2. Assessment Scope & Team`,
      ``,
      `### Target Assets in Scope`,
      ...(scopeList.length > 0
        ? scopeList.map((asset) => `- \`${asset}\``)
        : [`- Primary application & API endpoints under \`${project.code}\``]),
      ``,
      `### Engagement Team`,
      ...project.members.map(
        (m) => `- **${m.user.fullName}** (${m.user.email}) — \`${m.projectRole}\``,
      ),
      ``,
      `## 3. Vulnerability Breakdown`,
      ``,
      `### By Severity`,
      `| Severity | Count | Default SLA Target |`,
      `| --- | :---: | --- |`,
      `| **CRITICAL** | ${stats.bySeverity.CRITICAL} | 3 Days |`,
      `| **HIGH** | ${stats.bySeverity.HIGH} | 7 Days |`,
      `| **MEDIUM** | ${stats.bySeverity.MEDIUM} | 30 Days |`,
      `| **LOW** | ${stats.bySeverity.LOW} | 90 Days |`,
      `| **INFO** | ${stats.bySeverity.INFO} | Advisory |`,
      ``,
      `### By Lifecycle Status`,
      `| Status | Count |`,
      `| --- | :---: |`,
      `| \`DRAFT\` | ${stats.byStatus.DRAFT} |`,
      `| \`OPEN\` | ${stats.byStatus.OPEN} |`,
      `| \`IN_PROGRESS\` | ${stats.byStatus.IN_PROGRESS} |`,
      `| \`READY_FOR_RETEST\` | ${stats.byStatus.READY_FOR_RETEST} |`,
      `| \`CLOSED\` | ${stats.byStatus.CLOSED} |`,
      `| \`RISK_ACCEPTED\` | ${stats.byStatus.RISK_ACCEPTED} |`,
      ``,
      `---`,
      ``,
      `## 4. Detailed Technical Findings & Remediations`,
      ``,
    ];

    if (project.vulnerabilities.length === 0) {
      lines.push(`_No vulnerabilities were recorded for this assessment scope._`, ``);
    } else {
      project.vulnerabilities.forEach((v, idx) => {
        const isResolved =
          v.status === VulnStatus.CLOSED || v.status === VulnStatus.RISK_ACCEPTED;
        const slaState = !v.slaDeadline
          ? 'No SLA Deadline'
          : isResolved
            ? `Resolved (Target: ${new Date(v.slaDeadline).toISOString().slice(0, 10)})`
            : new Date(v.slaDeadline) < now
              ? `OVERDUE (Due: ${new Date(v.slaDeadline).toISOString().slice(0, 10)})`
              : `On Track (Due: ${new Date(v.slaDeadline).toISOString().slice(0, 10)})`;

        lines.push(
          `### 4.${idx + 1} [${v.code}] ${v.title}`,
          ``,
          `- **Severity:** \`${v.severity}\` (CVSS v3.1 Score: **${v.cvssScore.toFixed(1)}**${v.cvssVector ? ` — \`${v.cvssVector}\`` : ''})`,
          `- **Lifecycle Status:** \`${v.status}\``,
          `- **SLA Status:** ${slaState}`,
          `- **Affected Asset:** \`${v.affectedAsset || 'N/A'}\``,
          `- **Classification:** ${[v.cweId, v.owaspCategory].filter(Boolean).join(' | ') || 'N/A'}`,
          `- **Reported By:** ${v.reportedBy.fullName}${v.assignedTo ? ` | **Assigned To:** ${v.assignedTo.fullName}` : ''}`,
          ``,
          `#### Technical Description`,
          v.description,
          ``,
        );

        if (v.impact) {
          lines.push(`#### Business & Security Impact`, v.impact, ``);
        }

        lines.push(
          `#### Recommended Remediation`,
          v.remediation || 'Apply vendor security patches and enforce defense-in-depth input/access validation.',
          ``,
        );

        if (v.riskJustification) {
          lines.push(
            `#### Approved Risk Acceptance Justification`,
            `> ${v.riskJustification}`,
            ``,
          );
        }

        if (v.pocFiles.length > 0) {
          lines.push(
            `#### Proof-of-Concept (PoC) Evidence`,
            ...v.pocFiles.map(
              (p) =>
                `- \`${p.file.originalName}\`${p.caption ? ` — ${p.caption}` : ''}`,
            ),
            ``,
          );
        }

        lines.push(`---`, ``);
      });
    }

    return lines.join('\n');
  }

  private async resolveOrCreateSecurityAssessmentsFolder(
    existingFolderId: string | null,
    userId: string,
    projectId: string,
  ) {
    if (existingFolderId) {
      const folder = await this.prisma.dmsFolder.findFirst({
        where: { id: existingFolderId, deletedAt: null },
      });
      if (folder) {
        return folder;
      }
    }

    let secFolder = await this.prisma.dmsFolder.findFirst({
      where: {
        OR: [{ slug: 'security-assessments' }, { path: '/security-assessments' }],
        deletedAt: null,
      },
    });

    if (!secFolder) {
      secFolder = await this.prisma.dmsFolder.create({
        data: {
          name: 'Security Assessments',
          slug: 'security-assessments',
          path: '/security-assessments',
          department: 'Application Security',
          isSystem: true,
          createdById: userId,
        },
      });
    }

    await this.prisma.vulnProject.update({
      where: { id: projectId },
      data: { dmsFolderId: secFolder.id },
    });

    return secFolder;
  }

  private async generateUniqueReportDocCode(projectCode: string): Promise<string> {
    const baseCode = `RPT-${projectCode}`.toUpperCase();
    const existing = await this.prisma.dmsDocument.findUnique({
      where: { code: baseCode },
    });
    if (!existing) {
      return baseCode;
    }

    let idx = 2;
    while (true) {
      const candidate = `${baseCode}-${idx}`;
      const conflict = await this.prisma.dmsDocument.findUnique({
        where: { code: candidate },
      });
      if (!conflict) return candidate;
      idx += 1;
    }
  }

  async exportExecutiveReportToDms(
    projectId: string,
    dto: ExportVulnReportDto,
    user: AuthenticatedUser,
  ) {
    const project = await this.prisma.vulnProject.findFirst({
      where: { id: projectId, deletedAt: null },
      include: {
        lead: { select: { id: true, fullName: true, email: true } },
        members: {
          where: { deletedAt: null },
          include: {
            user: { select: { id: true, fullName: true, email: true } },
          },
        },
        vulnerabilities: {
          where: { deletedAt: null },
          orderBy: [{ cvssScore: 'desc' }, { createdAt: 'asc' }],
          include: {
            reportedBy: { select: { id: true, fullName: true, email: true } },
            assignedTo: { select: { id: true, fullName: true, email: true } },
            pocFiles: {
              where: { deletedAt: null },
              include: { file: true },
            },
          },
        },
        exportedReports: {
          where: { deletedAt: null, category: DocumentCategory.REPORT },
          orderBy: { createdAt: 'desc' },
          include: {
            versions: {
              where: { deletedAt: null },
              orderBy: { versionNumber: 'desc' },
            },
          },
        },
      },
    });

    if (!project) {
      throw new NotFoundException(`Vulnerability project ${projectId} not found`);
    }

    const folder = await this.resolveOrCreateSecurityAssessmentsFolder(
      project.dmsFolderId,
      user.id,
      project.id,
    );

    const existingReportDoc = project.exportedReports[0] ?? null;
    const nextVersionNumber = existingReportDoc
      ? (existingReportDoc.versions[0]?.versionNumber ?? 1) + 1
      : 1;
    const versionLabel = `v${nextVersionNumber}.0`;
    const fileName = `${project.code.toLowerCase()}-pentest-report-${versionLabel}.md`;

    const markdownContent = this.buildExecutiveMarkdownReport(
      project,
      versionLabel,
      user,
    );
    const buffer = Buffer.from(markdownContent, 'utf-8');

    const storageResult =
      existingReportDoc && existingReportDoc.currentFileId
        ? await this.storageService.uploadNewVersionBuffer(
            existingReportDoc.currentFileId,
            {
              fileName,
              mimeType: 'text/markdown',
              buffer,
              module: 'DMS',
              entityType: 'VULN_PROJECT',
              entityId: project.id,
              versionLabel,
              changeNote:
                dto?.changeNote ||
                `Re-exported Executive Penetration Test Report (${versionLabel})`,
            },
            user.id,
          )
        : await this.storageService.uploadBuffer(
            {
              fileName,
              mimeType: 'text/markdown',
              buffer,
              module: 'DMS',
              entityType: 'VULN_PROJECT',
              entityId: project.id,
              versionLabel,
              changeNote:
                dto?.changeNote ||
                `Initial Executive Penetration Test Report (${versionLabel})`,
            },
            user.id,
          );

    const now = new Date();
    let document;

    if (!existingReportDoc) {
      const docCode = await this.generateUniqueReportDocCode(project.code);
      document = await this.prisma.dmsDocument.create({
        data: {
          folderId: folder.id,
          code: docCode,
          title:
            dto?.title?.trim() ||
            `${project.name} — Executive Penetration Test Report`,
          description: `Automated Executive & Technical Penetration Test Report exported from Vulnerability Tracker project ${project.code}.`,
          category: DocumentCategory.REPORT,
          mimeType: 'text/markdown',
          status: DocumentStatus.PUBLISHED,
          currentVersionLabel: versionLabel,
          currentFileId: storageResult.file.id,
          tags: ['pentest-report', 'security-assessment', project.code.toLowerCase()],
          ownerId: user.id,
          vulnProjectId: project.id,
          publishedAt: now,
        },
      });
    } else {
      document = await this.prisma.dmsDocument.update({
        where: { id: existingReportDoc.id },
        data: {
          folderId: folder.id,
          ...(dto?.title?.trim() ? { title: dto.title.trim() } : {}),
          mimeType: 'text/markdown',
          status: DocumentStatus.PUBLISHED,
          currentVersionLabel: versionLabel,
          currentFileId: storageResult.file.id,
          publishedAt: now,
        },
      });
    }

    const version = await this.prisma.dmsDocumentVersion.create({
      data: {
        documentId: document.id,
        fileId: storageResult.file.id,
        fileVersionId: storageResult.version.id,
        versionNumber: nextVersionNumber,
        versionLabel,
        changeLog:
          dto?.changeNote?.trim() ||
          `Exported Executive Penetration Test Report (${versionLabel}) from Vuln Tracker`,
        contentMarkdown: markdownContent,
        status: DocumentStatus.PUBLISHED,
        isOfficial: true,
        uploadedById: user.id,
        publishedAt: now,
      },
    });

    // Grant DOCUMENT ResourceAcl to all active project members (LEAD -> ADMIN, others -> READ)
    const grantedMemberIds = new Set<string>();
    for (const member of project.members) {
      grantedMemberIds.add(member.userId);
      const docAccess =
        member.projectRole === VulnProjectRole.LEAD
          ? AccessLevel.ADMIN
          : AccessLevel.READ;
      await this.rbacService.grantResourceAcl(
        {
          resourceType: 'DOCUMENT',
          resourceId: document.id,
          userId: member.userId,
          accessLevel: docAccess,
        },
        user.id,
      );
    }

    // Ensure the exporting actor also has explicit DOCUMENT ACL if not already a project member
    if (!grantedMemberIds.has(user.id)) {
      await this.rbacService.grantResourceAcl(
        {
          resourceType: 'DOCUMENT',
          resourceId: document.id,
          userId: user.id,
          accessLevel: AccessLevel.ADMIN,
        },
        user.id,
      );
    }

    const fullDocument = await this.prisma.dmsDocument.findUnique({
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
      document: fullDocument ?? document,
      version,
      file: storageResult.file,
      folder,
    };
  }
}
