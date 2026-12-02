import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import {
  ApprovalEntityType,
  ApprovalStatus,
  CandidateStage,
  NotificationType,
  PipelineStatus,
  Prisma,
  SystemHealthStatus,
  SystemSyncStatus,
  VulnSeverity,
  VulnStatus,
} from '@prisma/client';
import { AuthenticatedUser, PrismaService } from '../../core';
import { QueryExecAuditLogsDto, QueryNotificationsDto } from './dto/exec.dto';

const CORPORATE_DEPT_ORDER = [
  'EXEC-GRC',
  'ENG-PROD',
  'CYBER-SEC',
  'INFRA-SRE',
  'QA-REL',
  'PEOPLE-OPS',
];

@Injectable()
export class ExecService {
  constructor(private readonly prisma: PrismaService) {}

  private isExecutiveOrAdmin(user: AuthenticatedUser): boolean {
    return Boolean(
      user.roles?.includes('ADMIN') ||
        user.roles?.includes('SUPER_ADMIN') ||
        user.roles?.includes('EXEC_AUDITOR'),
    );
  }

  private async resolveUserDepartmentIds(user: AuthenticatedUser): Promise<string[]> {
    const codes = new Set<string>(
      (user.departmentCodes ?? []).map((c) => c.toUpperCase()),
    );
    if (user.primaryDepartmentCode) {
      codes.add(user.primaryDepartmentCode.toUpperCase());
    }
    if (codes.size === 0) {
      return user.primaryDepartmentId ? [user.primaryDepartmentId] : [];
    }

    const depts = await this.prisma.department.findMany({
      where: {
        code: { in: Array.from(codes) },
        deletedAt: null,
      },
      select: { id: true },
    });
    const ids = new Set(depts.map((d) => d.id));
    if (user.primaryDepartmentId) {
      ids.add(user.primaryDepartmentId);
    }
    return Array.from(ids);
  }

  // ==========================================================================
  // GLOBAL ENDPOINTS (Accessible to ALL authenticated Corporate Departments)
  // ==========================================================================

  async listNotifications(user: AuthenticatedUser, query: QueryNotificationsDto) {
    const parsedLimit = Number(query.limit);
    const take = Math.min(
      Math.max(Number.isFinite(parsedLimit) && parsedLimit > 0 ? Math.trunc(parsedLimit) : 50, 1),
      200,
    );
    const unreadOnly = query.unreadOnly === 'true' || query.unreadOnly === '1';

    const isExec = this.isExecutiveOrAdmin(user);
    const deptIds = isExec ? [] : await this.resolveUserDepartmentIds(user);

    const scopeFilter: Prisma.NotificationWhereInput = isExec
      ? { deletedAt: null }
      : {
          deletedAt: null,
          OR: [
            { userId: user.id },
            ...(deptIds.length > 0 ? [{ departmentId: { in: deptIds } }] : []),
          ],
        };

    const filteredWhere: Prisma.NotificationWhereInput = {
      ...scopeFilter,
      ...(query.type ? { type: query.type } : {}),
      ...(unreadOnly ? { isRead: false } : {}),
    };

    const [items, total, unreadCount, allScoped] = await Promise.all([
      this.prisma.notification.findMany({
        where: filteredWhere,
        include: {
          department: {
            select: { id: true, code: true, name: true, slug: true, workspacePath: true },
          },
          user: {
            select: { id: true, email: true, fullName: true },
          },
        },
        orderBy: [{ isRead: 'asc' }, { createdAt: 'desc' }],
        take,
      }),
      this.prisma.notification.count({ where: filteredWhere }),
      this.prisma.notification.count({
        where: { ...scopeFilter, isRead: false },
      }),
      this.prisma.notification.groupBy({
        by: ['type'],
        where: scopeFilter,
        _count: { _all: true },
      }),
    ]);

    const countsByType: Record<string, number> = {
      SLA_BREACH: 0,
      PR_MENTION: 0,
      APPROVAL_PENDING: 0,
      APPROVAL_DECIDED: 0,
      PIPELINE_FAILED: 0,
      DEPLOYMENT_STATUS: 0,
      ONBOARDING: 0,
      SYSTEM: 0,
    };
    for (const row of allScoped) {
      countsByType[row.type] = row._count._all;
    }

    return {
      items,
      total,
      unreadCount,
      countsByType,
    };
  }

  async markNotificationRead(user: AuthenticatedUser, notificationId: string) {
    const existing = await this.prisma.notification.findFirst({
      where: { id: notificationId, deletedAt: null },
    });

    if (!existing) {
      throw new NotFoundException(`Notification ${notificationId} not found`);
    }

    if (!this.isExecutiveOrAdmin(user) && existing.userId !== user.id) {
      const deptIds = await this.resolveUserDepartmentIds(user);
      if (!existing.departmentId || !deptIds.includes(existing.departmentId)) {
        throw new ForbiddenException('You do not have permission to modify this notification');
      }
    }

    return this.prisma.notification.update({
      where: { id: existing.id },
      data: {
        isRead: true,
        readAt: existing.readAt ?? new Date(),
      },
      include: {
        department: {
          select: { id: true, code: true, name: true, slug: true, workspacePath: true },
        },
      },
    });
  }

  async markAllNotificationsRead(user: AuthenticatedUser) {
    const isExec = this.isExecutiveOrAdmin(user);
    const deptIds = isExec ? [] : await this.resolveUserDepartmentIds(user);

    const where: Prisma.NotificationWhereInput = isExec
      ? { deletedAt: null, isRead: false }
      : {
          deletedAt: null,
          isRead: false,
          OR: [
            { userId: user.id },
            ...(deptIds.length > 0 ? [{ departmentId: { in: deptIds } }] : []),
          ],
        };

    const res = await this.prisma.notification.updateMany({
      where,
      data: {
        isRead: true,
        readAt: new Date(),
      },
    });

    return {
      updatedCount: res.count,
      readAt: new Date().toISOString(),
    };
  }

  async getCorporateDirectory() {
    const [rawDepartments, allUsers] = await Promise.all([
      this.prisma.department.findMany({
        where: { deletedAt: null, isActive: true },
        include: {
          headUser: {
            select: {
              id: true,
              employeeCode: true,
              email: true,
              fullName: true,
              jobTitle: true,
              giteaUsername: true,
              avatarUrl: true,
            },
          },
          members: {
            where: { deletedAt: null, user: { deletedAt: null } },
            include: {
              user: {
                select: {
                  id: true,
                  employeeCode: true,
                  email: true,
                  fullName: true,
                  jobTitle: true,
                  department: true,
                  giteaUsername: true,
                  isActive: true,
                  totpEnabled: true,
                  lastLoginAt: true,
                  userRoles: {
                    where: { deletedAt: null, role: { deletedAt: null } },
                    include: {
                      role: {
                        select: { id: true, name: true, displayName: true, isPrivileged: true },
                      },
                    },
                  },
                },
              },
            },
            orderBy: [{ isPrimary: 'desc' }, { joinedAt: 'asc' }],
          },
          gitRepositories: {
            where: { deletedAt: null },
            select: {
              id: true,
              name: true,
              fullName: true,
              slug: true,
              orgName: true,
              description: true,
              repoKind: true,
              primaryLanguage: true,
              defaultBranch: true,
              visibility: true,
              webUrl: true,
              cloneHttpUrl: true,
              latestCommitSha: true,
              latestCommitMsg: true,
              latestBuildStatus: true,
              updatedAt: true,
            },
            orderBy: { name: 'asc' },
          },
          managedSystems: {
            where: { deletedAt: null },
            include: {
              owner: {
                select: { id: true, email: true, fullName: true, jobTitle: true },
              },
              governingRepo: {
                select: { id: true, name: true, fullName: true, slug: true },
              },
              gitopsRepo: {
                select: { id: true, name: true, fullName: true, slug: true },
              },
            },
            orderBy: { code: 'asc' },
          },
        },
      }),
      this.prisma.user.findMany({
        where: { deletedAt: null },
        select: {
          id: true,
          employeeCode: true,
          email: true,
          fullName: true,
          jobTitle: true,
          department: true,
          giteaUsername: true,
          isActive: true,
          totpEnabled: true,
          lastLoginAt: true,
          primaryDepartment: {
            select: { id: true, code: true, name: true, slug: true, workspacePath: true },
          },
          departmentMembers: {
            where: { deletedAt: null, department: { deletedAt: null } },
            select: {
              memberRole: true,
              isPrimary: true,
              title: true,
              department: {
                select: { id: true, code: true, name: true, slug: true, workspacePath: true },
              },
            },
          },
          userRoles: {
            where: { deletedAt: null, role: { deletedAt: null } },
            select: {
              role: { select: { name: true, displayName: true, isPrivileged: true } },
            },
          },
        },
        orderBy: { fullName: 'asc' },
      }),
    ]);

    const departments = [...rawDepartments]
      .sort((a, b) => {
        const ia = CORPORATE_DEPT_ORDER.indexOf(a.code);
        const ib = CORPORATE_DEPT_ORDER.indexOf(b.code);
        if (ia !== -1 && ib !== -1) return ia - ib;
        if (ia !== -1) return -1;
        if (ib !== -1) return 1;
        return a.code.localeCompare(b.code);
      })
      .map((dept) => ({
        ...dept,
        members: dept.members.map((m) => ({
          id: m.id,
          memberRole: m.memberRole,
          isPrimary: m.isPrimary,
          title: m.title,
          joinedAt: m.joinedAt,
          user: {
            id: m.user.id,
            employeeCode: m.user.employeeCode,
            email: m.user.email,
            fullName: m.user.fullName,
            jobTitle: m.user.jobTitle,
            department: m.user.department,
            giteaUsername: m.user.giteaUsername,
            isActive: m.user.isActive,
            totpEnabled: m.user.totpEnabled,
            lastLoginAt: m.user.lastLoginAt,
            roles: m.user.userRoles.map((ur) => ur.role.name),
          },
        })),
      }));

    const employees = allUsers.map((u) => {
      const primaryMembership =
        u.departmentMembers.find((m) => m.isPrimary) ?? u.departmentMembers[0];
      const resolvedDept = u.primaryDepartment ?? primaryMembership?.department ?? null;
      return {
        id: u.id,
        employeeCode: u.employeeCode,
        email: u.email,
        fullName: u.fullName,
        jobTitle: u.jobTitle,
        departmentLabel: u.department,
        primaryDepartment: resolvedDept,
        departmentCodes: u.departmentMembers.map((m) => m.department.code),
        memberRole: primaryMembership?.memberRole ?? 'MEMBER',
        giteaUsername: u.giteaUsername,
        isActive: u.isActive,
        totpEnabled: u.totpEnabled,
        lastLoginAt: u.lastLoginAt,
        roles: u.userRoles.map((ur) => ur.role.name),
      };
    });

    const managedSystems = departments.flatMap((d) =>
      d.managedSystems.map((sys) => ({
        ...sys,
        department: {
          id: d.id,
          code: d.code,
          name: d.name,
          slug: d.slug,
          workspacePath: d.workspacePath,
          giteaOrgName: d.giteaOrgName,
        },
      })),
    );

    const gitRepositories = departments.flatMap((d) =>
      d.gitRepositories.map((repo) => ({
        ...repo,
        department: {
          id: d.id,
          code: d.code,
          name: d.name,
          slug: d.slug,
          workspacePath: d.workspacePath,
          giteaOrgName: d.giteaOrgName,
        },
      })),
    );

    return {
      generatedAt: new Date().toISOString(),
      totals: {
        departmentsCount: departments.length,
        employeesCount: employees.length,
        repositoriesCount: gitRepositories.length,
        managedSystemsCount: managedSystems.length,
        healthySystemsCount: managedSystems.filter(
          (s) => s.healthStatus === SystemHealthStatus.HEALTHY,
        ).length,
        syncedSystemsCount: managedSystems.filter(
          (s) => s.syncStatus === SystemSyncStatus.SYNCED,
        ).length,
      },
      departments,
      employees,
      managedSystems,
      gitRepositories,
    };
  }

  // ==========================================================================
  // EXEC-GRC GOVERNANCE ENDPOINTS (@RequireDepartment('EXEC-GRC'))
  // ==========================================================================

  async getExecutiveCockpit() {
    const now = new Date();
    const soonThreshold = new Date(now.getTime() + 72 * 3600_000);
    const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 3600_000);
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 3600_000);

    const [
      departments,
      vulnerabilities,
      pipelines,
      deployments,
      requisitions,
      candidates,
      openJobsCount,
      managedSystems,
      approvalRequests,
      dmsDocs,
      recentAuditLogs,
    ] = await Promise.all([
      this.prisma.department.findMany({
        where: { deletedAt: null, isActive: true },
        include: {
          headUser: {
            select: { id: true, email: true, fullName: true, jobTitle: true },
          },
          _count: {
            select: {
              members: { where: { deletedAt: null } },
              gitRepositories: { where: { deletedAt: null } },
              cicdPipelines: { where: { deletedAt: null } },
              managedSystems: { where: { deletedAt: null } },
              jobRequisitions: { where: { deletedAt: null } },
              approvalRequests: { where: { deletedAt: null, status: ApprovalStatus.PENDING } },
            },
          },
        },
      }),
      this.prisma.vulnerability.findMany({
        where: { deletedAt: null },
        include: {
          project: { select: { id: true, code: true, name: true, departmentId: true } },
          repo: { select: { id: true, name: true, fullName: true } },
        },
        orderBy: [{ cvssScore: 'desc' }, { createdAt: 'desc' }],
      }),
      this.prisma.ciCdPipeline.findMany({
        where: { deletedAt: null },
        include: {
          repo: { select: { id: true, name: true, fullName: true } },
          department: { select: { id: true, code: true, name: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.systemDeployment.findMany({
        where: { deletedAt: null },
        include: {
          system: { select: { id: true, code: true, name: true, environment: true } },
          deployedBy: { select: { id: true, email: true, fullName: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.jobRequisition.findMany({
        where: { deletedAt: null },
        include: {
          department: { select: { id: true, code: true, name: true } },
        },
      }),
      this.prisma.atsCandidate.findMany({
        where: { deletedAt: null },
        select: { id: true, stage: true, targetDepartmentId: true, onboardedUserId: true },
      }),
      this.prisma.atsJob.count({
        where: { deletedAt: null, status: 'OPEN' },
      }),
      this.prisma.managedSystem.findMany({
        where: { deletedAt: null },
        include: {
          department: { select: { id: true, code: true, name: true } },
          governingRepo: { select: { id: true, name: true, fullName: true } },
          owner: { select: { id: true, email: true, fullName: true } },
        },
        orderBy: { code: 'asc' },
      }),
      this.prisma.approvalRequest.findMany({
        where: { deletedAt: null },
        include: {
          workflow: { select: { id: true, code: true, name: true, steps: true } },
          requester: { select: { id: true, email: true, fullName: true } },
          department: { select: { id: true, code: true, name: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.dmsDocument.groupBy({
        by: ['status'],
        where: { deletedAt: null },
        _count: { _all: true },
      }),
      this.prisma.auditLog.findMany({
        where: { deletedAt: null },
        include: {
          actor: { select: { id: true, email: true, fullName: true } },
          department: { select: { id: true, code: true, name: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 10,
      }),
    ]);

    // 1. Vulnerability & SLA Telemetry
    const activeStatuses = new Set<VulnStatus>([
      VulnStatus.DRAFT,
      VulnStatus.OPEN,
      VulnStatus.IN_PROGRESS,
      VulnStatus.READY_FOR_RETEST,
    ]);
    const bySeverity: Record<VulnSeverity, number> = {
      CRITICAL: 0,
      HIGH: 0,
      MEDIUM: 0,
      LOW: 0,
      INFO: 0,
    };
    const openBySeverity: Record<VulnSeverity, number> = {
      CRITICAL: 0,
      HIGH: 0,
      MEDIUM: 0,
      LOW: 0,
      INFO: 0,
    };
    const byStatus: Record<string, number> = {};

    let overdueCount = 0;
    let dueSoonCount = 0;
    let withinSlaCount = 0;
    let closedCount = 0;
    let riskAcceptedCount = 0;
    const overdueItems: Array<any> = [];

    for (const v of vulnerabilities) {
      bySeverity[v.severity] = (bySeverity[v.severity] ?? 0) + 1;
      byStatus[v.status] = (byStatus[v.status] ?? 0) + 1;

      if (v.status === VulnStatus.CLOSED) {
        closedCount += 1;
        withinSlaCount += 1;
        continue;
      }
      if (v.status === VulnStatus.RISK_ACCEPTED) {
        riskAcceptedCount += 1;
        withinSlaCount += 1;
        continue;
      }

      if (activeStatuses.has(v.status)) {
        openBySeverity[v.severity] = (openBySeverity[v.severity] ?? 0) + 1;
        if (v.slaDeadline && v.slaDeadline < now) {
          overdueCount += 1;
          overdueItems.push({
            id: v.id,
            code: v.code,
            title: v.title,
            severity: v.severity,
            cvssScore: v.cvssScore,
            status: v.status,
            slaDeadline: v.slaDeadline,
            repoFullName: v.repo?.fullName ?? null,
            projectName: v.project?.name ?? null,
          });
        } else if (v.slaDeadline && v.slaDeadline <= soonThreshold) {
          dueSoonCount += 1;
          withinSlaCount += 1;
        } else {
          withinSlaCount += 1;
        }
      }
    }

    const totalVulns = vulnerabilities.length;
    const openVulnsCount = totalVulns - closedCount - riskAcceptedCount;
    const slaCompliancePercent =
      totalVulns === 0
        ? 100
        : Math.round(((totalVulns - overdueCount) / totalVulns) * 1000) / 10;

    // 2. CI/CD Pipeline & Deployment Frequency
    const passedPipelines = pipelines.filter((p) => p.status === PipelineStatus.SUCCESS).length;
    const failedPipelines = pipelines.filter(
      (p) => p.status === PipelineStatus.FAILED || p.status === PipelineStatus.BLOCKED_GATE,
    ).length;
    const passRatePercent =
      pipelines.length === 0
        ? 100
        : Math.round((passedPipelines / pipelines.length) * 1000) / 10;
    const durations = pipelines
      .map((p) => p.durationSeconds)
      .filter((d): d is number => typeof d === 'number' && d > 0);
    const avgDurationSeconds =
      durations.length > 0
        ? Math.round(durations.reduce((acc, v) => acc + v, 0) / durations.length)
        : 0;

    const succeededDeployments = deployments.filter((d) => d.status === 'SUCCEEDED').length;
    const pendingDeployments = deployments.filter(
      (d) => d.status === 'PENDING_APPROVAL' || d.status === 'READY',
    ).length;
    const rolledBackDeployments = deployments.filter(
      (d) => d.status === 'ROLLED_BACK' || d.isRollback,
    ).length;
    const deploymentsLast7Days = deployments.filter((d) => d.createdAt >= sevenDaysAgo).length;
    const deploymentsLast30Days = deployments.filter((d) => d.createdAt >= thirtyDaysAgo).length;

    // 3. Hiring Funnel & Requisitions
    const stageCounts: Record<CandidateStage, number> = {
      APPLIED: 0,
      SCREENING: 0,
      INTERVIEW: 0,
      OFFER_PENDING: 0,
      OFFERED: 0,
      OFFER: 0,
      HIRED: 0,
      REJECTED: 0,
    };
    for (const c of candidates) {
      stageCounts[c.stage] = (stageCounts[c.stage] ?? 0) + 1;
    }
    const totalHeadcountRequested = requisitions.reduce((sum, r) => sum + r.headcount, 0);
    const totalHeadcountFilled = requisitions.reduce((sum, r) => sum + r.filledCount, 0);
    const activeRequisitionsCount = requisitions.filter(
      (r) => r.status === 'OPEN' || r.status === 'APPROVED',
    ).length;

    // 4. Managed Systems Sync & Health
    const syncedSystemsCount = managedSystems.filter(
      (s) => s.syncStatus === SystemSyncStatus.SYNCED,
    ).length;
    const outOfSyncSystemsCount = managedSystems.filter(
      (s) => s.syncStatus === SystemSyncStatus.OUT_OF_SYNC,
    ).length;
    const healthySystemsCount = managedSystems.filter(
      (s) => s.healthStatus === SystemHealthStatus.HEALTHY,
    ).length;
    const degradedSystemsCount = managedSystems.length - healthySystemsCount;

    // 5. Polymorphic Approvals Breakdown
    const pendingByEntityType: Record<ApprovalEntityType, number> = {
      OFFER: 0,
      DOCUMENT: 0,
      VULN_EXCEPTION: 0,
      DEPLOYMENT: 0,
    };
    const totalByEntityType: Record<ApprovalEntityType, number> = {
      OFFER: 0,
      DOCUMENT: 0,
      VULN_EXCEPTION: 0,
      DEPLOYMENT: 0,
    };
    let pendingApprovalsCount = 0;
    let approvedApprovalsCount = 0;
    let rejectedApprovalsCount = 0;

    for (const req of approvalRequests) {
      totalByEntityType[req.entityType] = (totalByEntityType[req.entityType] ?? 0) + 1;
      if (req.status === ApprovalStatus.PENDING) {
        pendingApprovalsCount += 1;
        pendingByEntityType[req.entityType] = (pendingByEntityType[req.entityType] ?? 0) + 1;
      } else if (req.status === ApprovalStatus.APPROVED) {
        approvedApprovalsCount += 1;
      } else if (req.status === ApprovalStatus.REJECTED) {
        rejectedApprovalsCount += 1;
      }
    }

    // 6. DMS Summary
    const dmsCounts: Record<string, number> = {};
    let totalDocumentsCount = 0;
    for (const row of dmsDocs) {
      dmsCounts[row.status] = row._count._all;
      totalDocumentsCount += row._count._all;
    }

    // 7. 6-Department Health Matrix
    const openVulnsByDeptId = new Map<string, number>();
    for (const v of vulnerabilities) {
      if (activeStatuses.has(v.status) && v.project?.departmentId) {
        openVulnsByDeptId.set(
          v.project.departmentId,
          (openVulnsByDeptId.get(v.project.departmentId) ?? 0) + 1,
        );
      }
    }

    const departmentMatrix = [...departments]
      .sort((a, b) => {
        const ia = CORPORATE_DEPT_ORDER.indexOf(a.code);
        const ib = CORPORATE_DEPT_ORDER.indexOf(b.code);
        return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
      })
      .map((d) => {
        const deptSystems = managedSystems.filter((s) => s.departmentId === d.id);
        const deptOutOfSync = deptSystems.filter(
          (s) => s.syncStatus !== SystemSyncStatus.SYNCED,
        ).length;
        const deptOpenVulns = openVulnsByDeptId.get(d.id) ?? 0;

        let posture: 'HEALTHY' | 'ATTENTION' | 'AT_RISK' = 'HEALTHY';
        if (d.code === 'CYBER-SEC' && overdueCount > 0) {
          posture = 'AT_RISK';
        } else if (deptOutOfSync > 0 || d._count.approvalRequests > 0 || deptOpenVulns > 0) {
          posture = 'ATTENTION';
        }

        return {
          id: d.id,
          code: d.code,
          name: d.name,
          slug: d.slug,
          workspacePath: d.workspacePath,
          giteaOrgName: d.giteaOrgName,
          headUser: d.headUser,
          membersCount: d._count.members,
          repositoriesCount: d._count.gitRepositories,
          pipelinesCount: d._count.cicdPipelines,
          managedSystemsCount: d._count.managedSystems,
          requisitionsCount: d._count.jobRequisitions,
          pendingApprovalsCount: d._count.approvalRequests,
          openVulnsCount: deptOpenVulns,
          posture,
        };
      });

    return {
      generatedAt: now.toISOString(),
      kpis: {
        slaCompliancePercent,
        openVulnsCount,
        overdueVulnsCount: overdueCount,
        pipelinePassRatePercent: passRatePercent,
        deploymentsLast30Days,
        pendingApprovalsCount,
        managedSystemsCount: managedSystems.length,
        syncedSystemsCount,
        candidatesCount: candidates.length,
        activeRequisitionsCount,
        totalDocumentsCount,
      },
      slaAndRisk: {
        slaCompliancePercent,
        totalVulns,
        openVulnsCount,
        overdueCount,
        dueSoonCount,
        withinSlaCount,
        closedCount,
        riskAcceptedCount,
        bySeverity,
        openBySeverity,
        byStatus,
        overdueItems: overdueItems.slice(0, 8),
      },
      cicdAndDeployments: {
        totalPipelines: pipelines.length,
        passedPipelines,
        failedPipelines,
        passRatePercent,
        avgDurationSeconds,
        totalDeployments: deployments.length,
        succeededDeployments,
        pendingDeployments,
        rolledBackDeployments,
        deploymentsLast7Days,
        deploymentsLast30Days,
        recentPipelines: pipelines.slice(0, 6),
        recentDeployments: deployments.slice(0, 6),
      },
      hiringFunnel: {
        totalRequisitions: requisitions.length,
        activeRequisitionsCount,
        totalHeadcountRequested,
        totalHeadcountFilled,
        openJobsCount,
        totalCandidates: candidates.length,
        onboardedCount: candidates.filter((c) => Boolean(c.onboardedUserId)).length,
        stages: stageCounts,
      },
      systemsHealth: {
        totalSystems: managedSystems.length,
        syncedCount: syncedSystemsCount,
        outOfSyncCount: outOfSyncSystemsCount,
        healthyCount: healthySystemsCount,
        degradedCount: degradedSystemsCount,
        systems: managedSystems,
      },
      approvalsSummary: {
        totalCount: approvalRequests.length,
        pendingCount: pendingApprovalsCount,
        approvedCount: approvedApprovalsCount,
        rejectedCount: rejectedApprovalsCount,
        pendingByEntityType,
        totalByEntityType,
        recentPending: approvalRequests
          .filter((r) => r.status === ApprovalStatus.PENDING)
          .slice(0, 8),
      },
      dmsSummary: {
        totalCount: totalDocumentsCount,
        publishedCount: dmsCounts.PUBLISHED ?? 0,
        pendingApprovalCount: dmsCounts.PENDING_APPROVAL ?? 0,
        draftCount: dmsCounts.DRAFT ?? 0,
      },
      departmentMatrix,
      recentAuditLogs,
    };
  }

  async getIamGovernanceMatrix() {
    const [roles, permissions, departments, users, resourceAcls, projects, documents, folders] =
      await Promise.all([
        this.prisma.role.findMany({
          where: { deletedAt: null },
          include: {
            rolePermissions: {
              where: { deletedAt: null, permission: { deletedAt: null } },
              include: { permission: true },
            },
            _count: {
              select: { userRoles: { where: { deletedAt: null } } },
            },
          },
          orderBy: { name: 'asc' },
        }),
        this.prisma.permission.findMany({
          where: { deletedAt: null },
          orderBy: [{ module: 'asc' }, { action: 'asc' }],
        }),
        this.prisma.department.findMany({
          where: { deletedAt: null, isActive: true },
          select: {
            id: true,
            code: true,
            name: true,
            slug: true,
            workspacePath: true,
            giteaOrgName: true,
          },
          orderBy: { code: 'asc' },
        }),
        this.prisma.user.findMany({
          where: { deletedAt: null },
          select: {
            id: true,
            email: true,
            fullName: true,
            jobTitle: true,
            department: true,
            totpEnabled: true,
            isActive: true,
            primaryDepartment: { select: { id: true, code: true, name: true } },
            departmentMembers: {
              where: { deletedAt: null, department: { deletedAt: null } },
              select: {
                memberRole: true,
                isPrimary: true,
                department: { select: { id: true, code: true, name: true } },
              },
            },
            userRoles: {
              where: { deletedAt: null, role: { deletedAt: null } },
              select: { role: { select: { id: true, name: true, displayName: true } } },
            },
          },
          orderBy: { fullName: 'asc' },
        }),
        this.prisma.resourceAcl.findMany({
          where: { deletedAt: null },
          include: {
            user: { select: { id: true, email: true, fullName: true, department: true } },
            department: { select: { id: true, code: true, name: true } },
            grantedBy: { select: { id: true, email: true, fullName: true } },
          },
          orderBy: [{ resourceType: 'asc' }, { createdAt: 'desc' }],
          take: 150,
        }),
        this.prisma.vulnProject.findMany({
          where: { deletedAt: null },
          select: { id: true, code: true, name: true },
          orderBy: { createdAt: 'desc' },
          take: 30,
        }),
        this.prisma.dmsDocument.findMany({
          where: { deletedAt: null },
          select: { id: true, code: true, title: true },
          orderBy: { createdAt: 'desc' },
          take: 30,
        }),
        this.prisma.dmsFolder.findMany({
          where: { deletedAt: null },
          select: { id: true, slug: true, name: true, path: true },
          orderBy: { path: 'asc' },
          take: 30,
        }),
      ]);

    const resourceNameMap = new Map<string, string>();
    for (const p of projects) {
      resourceNameMap.set(`PROJECT:${p.id}`, `${p.code} — ${p.name}`);
    }
    for (const d of documents) {
      resourceNameMap.set(`DOCUMENT:${d.id}`, `${d.code} — ${d.title}`);
    }
    for (const f of folders) {
      resourceNameMap.set(`FOLDER:${f.id}`, `${f.path} (${f.name})`);
    }

    return {
      roles: roles.map((r) => ({
        ...r,
        assignedUsersCount: r._count.userRoles,
      })),
      permissions,
      departments: [...departments].sort(
        (a, b) =>
          (CORPORATE_DEPT_ORDER.indexOf(a.code) === -1
            ? 99
            : CORPORATE_DEPT_ORDER.indexOf(a.code)) -
          (CORPORATE_DEPT_ORDER.indexOf(b.code) === -1
            ? 99
            : CORPORATE_DEPT_ORDER.indexOf(b.code)),
      ),
      users: users.map((u) => ({
        id: u.id,
        email: u.email,
        fullName: u.fullName,
        jobTitle: u.jobTitle,
        department: u.department,
        primaryDepartment: u.primaryDepartment,
        departmentCodes: u.departmentMembers.map((m) => m.department.code),
        totpEnabled: u.totpEnabled,
        isActive: u.isActive,
        roles: u.userRoles.map((ur) => ur.role.name),
      })),
      resourceAcls: resourceAcls.map((acl) => ({
        ...acl,
        resourceLabel:
          resourceNameMap.get(`${acl.resourceType}:${acl.resourceId}`) ??
          `${acl.resourceType} #${acl.resourceId.slice(0, 8)}`,
      })),
      knownResources: {
        PROJECT: projects.map((p) => ({ id: p.id, label: `${p.code} — ${p.name}` })),
        DOCUMENT: documents.map((d) => ({ id: d.id, label: `${d.code} — ${d.title}` })),
        FOLDER: folders.map((f) => ({ id: f.id, label: `${f.path} (${f.name})` })),
      },
    };
  }

  async listExecAuditLogs(query: QueryExecAuditLogsDto) {
    const parsedLimit = Number(query.limit);
    const parsedOffset = Number(query.offset);
    const take = Math.min(
      Math.max(Number.isFinite(parsedLimit) && parsedLimit > 0 ? Math.trunc(parsedLimit) : 30, 1),
      200,
    );
    const skip = Math.max(
      Number.isFinite(parsedOffset) && parsedOffset >= 0 ? Math.trunc(parsedOffset) : 0,
      0,
    );

    const andConditions: Prisma.AuditLogWhereInput[] = [{ deletedAt: null }];

    if (query.departmentId) {
      andConditions.push({ departmentId: query.departmentId });
    }
    if (query.departmentCode) {
      andConditions.push({
        department: { code: query.departmentCode.trim().toUpperCase() },
      });
    }
    if (query.entityType && query.entityType !== 'ALL') {
      andConditions.push({ entityType: query.entityType.trim().toUpperCase() });
    }
    if (query.method && query.method !== 'ALL') {
      andConditions.push({ method: query.method.trim().toUpperCase() });
    }
    if (query.action) {
      andConditions.push({
        action: { contains: query.action.trim(), mode: 'insensitive' },
      });
    }
    if (query.search && query.search.trim()) {
      const q = query.search.trim();
      andConditions.push({
        OR: [
          { action: { contains: q, mode: 'insensitive' } },
          { path: { contains: q, mode: 'insensitive' } },
          { entityType: { contains: q, mode: 'insensitive' } },
          { entityId: { contains: q, mode: 'insensitive' } },
          { actor: { email: { contains: q, mode: 'insensitive' } } },
          { actor: { fullName: { contains: q, mode: 'insensitive' } } },
        ],
      });
    }

    const where: Prisma.AuditLogWhereInput =
      andConditions.length === 1 ? andConditions[0] : { AND: andConditions };

    const [items, total] = await Promise.all([
      this.prisma.auditLog.findMany({
        where,
        include: {
          actor: { select: { id: true, email: true, fullName: true } },
          department: { select: { id: true, code: true, name: true, slug: true } },
        },
        orderBy: { createdAt: 'desc' },
        take,
        skip,
      }),
      this.prisma.auditLog.count({ where }),
    ]);

    return {
      items,
      total,
      limit: take,
      offset: skip,
    };
  }
}
