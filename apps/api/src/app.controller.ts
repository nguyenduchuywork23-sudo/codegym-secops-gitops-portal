import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  ApprovalEntityType,
  ApprovalStatus,
  CandidateStage,
  DocumentStatus,
  VulnSeverity,
  VulnStatus,
} from '@prisma/client';
import { CurrentUser } from './core/common/decorators/current-user.decorator';
import { Public } from './core/common/decorators/public.decorator';
import { AuthenticatedUser } from './core/common/types/authenticated-user.interface';
import { PrismaService } from './core/database/prisma.service';
import { GiteaBridgeService } from './core/gitea/gitea-bridge.service';
import { RedisService } from './core/redis/redis.service';

const ACTIVE_VULN_STATUSES: VulnStatus[] = [
  VulnStatus.DRAFT,
  VulnStatus.OPEN,
  VulnStatus.IN_PROGRESS,
  VulnStatus.READY_FOR_RETEST,
];

const SLA_DUE_SOON_WINDOW_MS = 72 * 60 * 60 * 1000; // 72 hours

@ApiTags('System Health & Overview')
@Controller()
export class AppController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly giteaBridge: GiteaBridgeService,
  ) {}

  @Public()
  @Get('health')
  @ApiOperation({ summary: 'Infrastructure healthcheck for API, PostgreSQL, Redis, and Gitea' })
  async health() {
    let dbStatus = 'up';
    try {
      await this.prisma.$queryRaw`SELECT 1`;
    } catch {
      dbStatus = 'down';
    }

    const [redisPing, giteaHealth] = await Promise.all([
      this.redis.ping().catch(() => 'down'),
      this.giteaBridge.checkHealth().catch(() => ({ status: 'down' as const, url: '' })),
    ]);

    return {
      status: dbStatus === 'up' ? 'ok' : 'degraded',
      service: 'secops-compliance-api',
      timestamp: new Date().toISOString(),
      dependencies: {
        database: dbStatus,
        redis: redisPing.startsWith('PONG') ? 'up' : 'degraded',
        gitea: giteaHealth.status,
      },
    };
  }

  @ApiBearerAuth()
  @Get('dashboard/summary')
  @ApiOperation({
    summary:
      'Role-aware executive telemetry across SLA/Vulns, Approvals, Hiring Funnel, DMS, and Audit Logs',
  })
  async getDashboardSummary(@CurrentUser() user: AuthenticatedUser) {
    const now = new Date();
    const dueSoonCutoff = new Date(now.getTime() + SLA_DUE_SOON_WINDOW_MS);

    const isAdmin = user.roles.includes('ADMIN');
    const hasPerm = (perm: string) => {
      if (isAdmin) return true;
      if (user.permissions.includes(perm)) return true;
      const [mod] = perm.split(':');
      return user.permissions.includes(`${mod}:*`);
    };

    const canReadAudit = isAdmin || hasPerm('audit:read');
    const canReadVulns = hasPerm('vuln:read');
    const canManageVulns = isAdmin || hasPerm('vuln:manage');
    const canReadApprovals = hasPerm('approvals:read');

    // Determine accessible project IDs for non-privileged vuln readers so detailed vuln lists never leak across project ACLs
    let accessibleProjectIds: string[] | null = null;
    if (canReadVulns && !canManageVulns) {
      const acls = await this.prisma.resourceAcl.findMany({
        where: {
          userId: user.id,
          resourceType: 'PROJECT',
          deletedAt: null,
          OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
        },
        select: { resourceId: true },
      });
      accessibleProjectIds = acls.map((a) => a.resourceId);
    }

    const detailedVulnWhere = !canReadVulns
      ? { id: '__none__' }
      : accessibleProjectIds !== null
        ? { deletedAt: null, projectId: { in: accessibleProjectIds } }
        : { deletedAt: null };

    const [
      openJobsCount,
      candidatesByStageRaw,
      activeProjectsCount,
      allVulnsGrouped,
      activeVulnsForSla,
      overdueVulnRecords,
      upcomingVulnRecords,
      dmsByStatusRaw,
      approvalsByStatusRaw,
      approvalsByEntityRaw,
      pendingApprovalsByEntityRaw,
      recentPendingApprovals,
      activeSessionsCount,
      recentAuditLogs,
    ] = await Promise.all([
      this.prisma.atsJob.count({ where: { deletedAt: null, status: 'OPEN' } }),
      this.prisma.atsCandidate.groupBy({
        by: ['stage'],
        where: { deletedAt: null },
        _count: { _all: true },
      }),
      this.prisma.vulnProject.count({ where: { deletedAt: null, status: 'ACTIVE' } }),
      this.prisma.vulnerability.groupBy({
        by: ['severity', 'status'],
        where: { deletedAt: null },
        _count: { _all: true },
      }),
      this.prisma.vulnerability.findMany({
        where: {
          deletedAt: null,
          status: { in: ACTIVE_VULN_STATUSES },
        },
        select: {
          id: true,
          severity: true,
          status: true,
          slaDeadline: true,
        },
      }),
      this.prisma.vulnerability.findMany({
        where: {
          ...detailedVulnWhere,
          status: { in: ACTIVE_VULN_STATUSES },
          slaDeadline: { lt: now },
        },
        include: {
          project: { select: { id: true, code: true, name: true } },
          assignedTo: { select: { id: true, fullName: true, email: true } },
        },
        orderBy: { slaDeadline: 'asc' },
        take: 10,
      }),
      this.prisma.vulnerability.findMany({
        where: {
          ...detailedVulnWhere,
          status: { in: ACTIVE_VULN_STATUSES },
          slaDeadline: { gte: now },
        },
        include: {
          project: { select: { id: true, code: true, name: true } },
          assignedTo: { select: { id: true, fullName: true, email: true } },
        },
        orderBy: { slaDeadline: 'asc' },
        take: 8,
      }),
      this.prisma.dmsDocument.groupBy({
        by: ['status'],
        where: { deletedAt: null },
        _count: { _all: true },
      }),
      this.prisma.approvalRequest.groupBy({
        by: ['status'],
        where: { deletedAt: null },
        _count: { _all: true },
      }),
      this.prisma.approvalRequest.groupBy({
        by: ['entityType'],
        where: { deletedAt: null },
        _count: { _all: true },
      }),
      this.prisma.approvalRequest.groupBy({
        by: ['entityType'],
        where: { deletedAt: null, status: ApprovalStatus.PENDING },
        _count: { _all: true },
      }),
      canReadApprovals
        ? this.prisma.approvalRequest.findMany({
            where: { deletedAt: null, status: ApprovalStatus.PENDING },
            include: {
              workflow: { select: { id: true, code: true, name: true, steps: true } },
              requester: { select: { id: true, fullName: true, email: true } },
            },
            orderBy: { createdAt: 'desc' },
            take: 10,
          })
        : Promise.resolve([]),
      this.prisma.session.count({
        where: {
          userId: user.id,
          revokedAt: null,
          deletedAt: null,
          expiresAt: { gt: now },
        },
      }),
      canReadAudit
        ? this.prisma.auditLog.findMany({
            where: { deletedAt: null },
            include: {
              actor: { select: { id: true, email: true, fullName: true } },
            },
            orderBy: { createdAt: 'desc' },
            take: 15,
          })
        : Promise.resolve([]),
    ]);

    // 1. Build SLA & Vulnerability Severity Summary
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

    for (const row of allVulnsGrouped) {
      byStatus[row.status] = (byStatus[row.status] ?? 0) + row._count._all;
      if (ACTIVE_VULN_STATUSES.includes(row.status)) {
        bySeverity[row.severity] = (bySeverity[row.severity] ?? 0) + row._count._all;
      }
    }

    let overdueCount = 0;
    let dueSoonCount = 0;
    let onTrackCount = 0;

    for (const v of activeVulnsForSla) {
      if (!v.slaDeadline) {
        onTrackCount += 1;
      } else if (v.slaDeadline.getTime() < now.getTime()) {
        overdueCount += 1;
      } else if (v.slaDeadline.getTime() <= dueSoonCutoff.getTime()) {
        dueSoonCount += 1;
      } else {
        onTrackCount += 1;
      }
    }

    const formatSlaItem = (item: (typeof overdueVulnRecords)[number]) => {
      const deadlineMs = item.slaDeadline ? item.slaDeadline.getTime() : now.getTime();
      const diffHours = Math.round(((now.getTime() - deadlineMs) / (1000 * 60 * 60)) * 10) / 10;
      return {
        id: item.id,
        code: item.code,
        title: item.title,
        severity: item.severity,
        status: item.status,
        cvssScore: item.cvssScore,
        slaDeadline: item.slaDeadline ? item.slaDeadline.toISOString() : null,
        hoursOverdue: diffHours > 0 ? diffHours : 0,
        hoursRemaining: diffHours < 0 ? Math.abs(diffHours) : 0,
        project: item.project,
        assignedTo: item.assignedTo,
      };
    };

    const overdueItems = overdueVulnRecords.map(formatSlaItem);
    const upcomingItems = upcomingVulnRecords.map(formatSlaItem);

    const openVulnsCount =
      byStatus.OPEN + byStatus.IN_PROGRESS + byStatus.READY_FOR_RETEST;

    // 2. Build Approvals Summary
    const approvalStatusCounts: Record<ApprovalStatus, number> = {
      PENDING: 0,
      APPROVED: 0,
      REJECTED: 0,
      CANCELLED: 0,
    };
    for (const row of approvalsByStatusRaw) {
      approvalStatusCounts[row.status] = row._count._all;
    }

    const byEntityType: Record<ApprovalEntityType, number> = {
      OFFER: 0,
      DOCUMENT: 0,
      VULN_EXCEPTION: 0,
      DEPLOYMENT: 0,
    };
    for (const row of approvalsByEntityRaw) {
      byEntityType[row.entityType] = row._count._all;
    }

    const pendingByEntityType: Record<ApprovalEntityType, number> = {
      OFFER: 0,
      DOCUMENT: 0,
      VULN_EXCEPTION: 0,
      DEPLOYMENT: 0,
    };
    for (const row of pendingApprovalsByEntityRaw) {
      pendingByEntityType[row.entityType] = row._count._all;
    }

    // 3. Build Hiring Funnel Summary
    const stageCounts: Record<CandidateStage, number> = {
      APPLIED: 0,
      SCREENING: 0,
      INTERVIEW: 0,
      OFFER_PENDING: 0,
      OFFER: 0,
      OFFERED: 0,
      HIRED: 0,
      REJECTED: 0,
    };
    let candidatesCount = 0;
    for (const row of candidatesByStageRaw) {
      stageCounts[row.stage] = row._count._all;
      candidatesCount += row._count._all;
    }

    // 4. Build DMS Summary
    const dmsStatusCounts: Record<DocumentStatus, number> = {
      DRAFT: 0,
      PENDING_APPROVAL: 0,
      PUBLISHED: 0,
      REJECTED: 0,
      ARCHIVED: 0,
    };
    let documentsCount = 0;
    for (const row of dmsByStatusRaw) {
      dmsStatusCounts[row.status] = row._count._all;
      documentsCount += row._count._all;
    }

    return {
      generatedAt: now.toISOString(),
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        roles: user.roles,
        totpEnabled: user.totpEnabled,
        isPrivileged: user.isPrivileged,
      },
      metrics: {
        openJobsCount,
        candidatesCount,
        activeProjectsCount,
        openVulnsCount,
        documentsCount,
        publishedDocsCount: dmsStatusCounts.PUBLISHED,
        pendingApprovalsCount: approvalStatusCounts.PENDING,
        activeSessionsCount,
      },
      slaSummary: {
        overdueCount,
        dueSoonCount,
        onTrackCount,
        totalActiveCount: activeVulnsForSla.length,
        resolvedCount: byStatus.CLOSED,
        riskAcceptedCount: byStatus.RISK_ACCEPTED,
        bySeverity,
        byStatus,
        overdueItems,
        upcomingItems,
      },
      approvalsSummary: {
        pendingCount: approvalStatusCounts.PENDING,
        approvedCount: approvalStatusCounts.APPROVED,
        rejectedCount: approvalStatusCounts.REJECTED,
        cancelledCount: approvalStatusCounts.CANCELLED,
        byEntityType,
        pendingByEntityType,
        recentPending: recentPendingApprovals,
      },
      hiringFunnel: {
        ...stageCounts,
        stages: stageCounts,
        openJobsCount,
        totalCandidates: candidatesCount,
      },
      dmsSummary: {
        totalCount: documentsCount,
        publishedCount: dmsStatusCounts.PUBLISHED,
        pendingApprovalCount: dmsStatusCounts.PENDING_APPROVAL,
        draftCount: dmsStatusCounts.DRAFT,
      },
      recentAuditLogs,
    };
  }
}
