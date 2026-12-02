import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import {
  AuditAction,
  AuditEntity,
  AuthenticatedUser,
  CurrentUser,
  DepartmentGuard,
  RequireDepartment,
  RequirePermissions,
} from '../../core';
import {
  CreateManagedSystemDto,
  RequestDeploymentDto,
  RollbackDeploymentDto,
  UpdateManagedSystemDto,
} from './dto/sec-infra.dto';
import { SecInfraService } from './sec-infra.service';

@ApiTags('INFRA-SRE Workspace')
@ApiBearerAuth()
@UseGuards(DepartmentGuard)
@RequireDepartment('INFRA-SRE')
@Controller('infra')
export class InfraController {
  constructor(private readonly secInfraService: SecInfraService) {}

  @Get('catalog')
  @RequirePermissions('infra:read')
  @ApiOperation({
    summary: 'Get repositories, release trains, QA sign-offs, and security gates for INFRA-SRE workflows',
  })
  getCatalog() {
    return this.secInfraService.getInfraCatalog();
  }

  // ==========================================================================
  // MANAGED PRODUCTION SYSTEMS CATALOG
  // ==========================================================================

  @Get('systems')
  @RequirePermissions('infra:read')
  @ApiOperation({
    summary:
      'List ManagedSystem catalog with governingRepo, gitopsRepo, live vs desired SHA, sync/health status, and latest deployments',
  })
  listSystems() {
    return this.secInfraService.listManagedSystems();
  }

  @Post('systems')
  @RequirePermissions('infra:manage')
  @AuditEntity('MANAGED_SYSTEM')
  @ApiOperation({ summary: 'Register a new ManagedSystem bound to governing & GitOps repositories' })
  createSystem(
    @Body() dto: CreateManagedSystemDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.secInfraService.createManagedSystem(dto, user);
  }

  @Patch('systems/:id')
  @RequirePermissions('infra:manage')
  @AuditEntity('MANAGED_SYSTEM')
  @ApiOperation({ summary: 'Update ManagedSystem desired/live SHA, sync status, health, or metrics' })
  updateSystem(
    @Param('id') id: string,
    @Body() dto: UpdateManagedSystemDto,
  ) {
    return this.secInfraService.updateManagedSystem(id, dto);
  }

  // ==========================================================================
  // GITOPS DECLARATIVE REPOSITORIES & MANIFEST EXPLORER
  // ==========================================================================

  @Get('gitops-repos')
  @RequirePermissions('infra:read')
  @ApiOperation({
    summary: 'List INFRA_GITOPS repositories (infra-sre/k8s-gitops-manifests) with branches and recent commits',
  })
  listGitopsRepos() {
    return this.secInfraService.listGitopsRepos();
  }

  @Get('gitops-repos/:repo/manifests')
  @RequirePermissions('infra:read')
  @ApiQuery({ name: 'ref', required: false, description: 'Branch or commit SHA (default: main)' })
  @ApiQuery({ name: 'path', required: false, description: 'Optional specific manifest file path' })
  @ApiOperation({
    summary:
      'Fetch live GitOps file tree, decoded Kubernetes/Docker/Firewall YAML manifests, and commit log from Gitea',
  })
  getGitopsRepoManifests(
    @Param('repo') repo: string,
    @Query('ref') ref?: string,
    @Query('path') path?: string,
  ) {
    return this.secInfraService.getGitopsRepoManifests(repo, ref, path);
  }

  // ==========================================================================
  // STRICTLY GATED PRODUCTION CD SYNC & 1-CLICK ROLLBACK
  // ==========================================================================

  @Get('deployments')
  @RequirePermissions('infra:read')
  @ApiOperation({
    summary:
      'List SystemDeployment history with linked DEPLOYMENT approval, QA Sign-off, Release Train, and 3-gate evaluation',
  })
  listDeployments() {
    return this.secInfraService.listDeployments();
  }

  @Post('deployments/request')
  @RequirePermissions('infra:deploy')
  @AuditEntity('SYSTEM_DEPLOYMENT')
  @AuditAction('INFRA_DEPLOYMENT_REQUEST')
  @ApiOperation({
    summary:
      'Create a PENDING_APPROVAL SystemDeployment and submit polymorphic DEPLOYMENT approval request',
  })
  requestDeployment(
    @Body() dto: RequestDeploymentDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.secInfraService.requestDeployment(dto, user);
  }

  @Post('deployments/:id/sync')
  @RequirePermissions('infra:deploy')
  @AuditEntity('SYSTEM_DEPLOYMENT')
  @AuditAction('INFRA_DEPLOYMENT_CD_SYNC')
  @ApiOperation({
    summary:
      'Execute strictly gated Production CD Sync (verifies APPROVED DEPLOYMENT request + APPROVED QA Sign-off + Zero Open CRITICAL Vulns)',
  })
  syncDeployment(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.secInfraService.syncDeployment(id, user);
  }

  @Post('deployments/:id/rollback')
  @RequirePermissions('infra:deploy')
  @AuditEntity('SYSTEM_DEPLOYMENT')
  @AuditAction('INFRA_DEPLOYMENT_ROLLBACK')
  @ApiOperation({
    summary:
      'Execute 1-Click Rollback reverting ManagedSystem.liveCommitSha to previousCommitSha (SYNCED)',
  })
  rollbackDeployment(
    @Param('id') id: string,
    @Body() dto: RollbackDeploymentDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.secInfraService.rollbackDeployment(id, dto ?? {}, user);
  }

  // ==========================================================================
  // LIVE INFRASTRUCTURE RESOURCE MONITOR (MINIO + REDIS + GITEA + CI RUNNERS)
  // ==========================================================================

  @Get('resources')
  @RequirePermissions('infra:read')
  @ApiOperation({
    summary:
      'Query live MinIO S3 bucket usage, Redis memory/keyspace INFO, Gitea engine health, and CI/CD runner throughput',
  })
  getResources() {
    return this.secInfraService.getInfraResources();
  }
}
