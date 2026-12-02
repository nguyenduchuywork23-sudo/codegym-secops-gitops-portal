import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { AuditAction, AuditEntity } from '../common/decorators/audit-entity.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Public } from '../common/decorators/public.decorator';
import { RequirePermissions } from '../common/decorators/require-permissions.decorator';
import { AuthenticatedUser } from '../common/types/authenticated-user.interface';
import {
  CommitFilesDto,
  CreateGiteaPullRequestDto,
  CreateGiteaRepoDto,
  GiteaBlobQueryDto,
  GiteaCommitsQueryDto,
  GiteaRefQueryDto,
} from './dto/gitea.dto';
import { GiteaBridgeService } from './gitea-bridge.service';

@ApiTags('Core Gitea GitOps Bridge')
@Controller('gitea')
@AuditEntity('GIT_REPOSITORY')
export class GiteaController {
  constructor(private readonly giteaBridge: GiteaBridgeService) {}

  @ApiBearerAuth()
  @Get('status')
  @ApiOperation({ summary: 'Check live Gitea Git engine connectivity and version' })
  getStatus() {
    return this.giteaBridge.checkHealth();
  }

  @ApiBearerAuth()
  @Post('sync-orgs')
  @RequirePermissions('iam:manage')
  @AuditAction('GITEA_SYNC_DEPARTMENTS_ORGS')
  @ApiOperation({
    summary: 'Synchronize all 6 Corporate Departments 1-to-1 with 6 Gitea Organizations',
  })
  syncDepartmentsToOrgs() {
    return this.giteaBridge.syncDepartmentsToOrgs();
  }

  @ApiBearerAuth()
  @Get('repos')
  @ApiQuery({ name: 'departmentCode', required: false })
  @ApiOperation({ summary: 'List synchronized Git repositories across 6 Corporate Departments' })
  listRepositories(@Query('departmentCode') departmentCode?: string) {
    return this.giteaBridge.listRepositories(departmentCode);
  }

  @ApiBearerAuth()
  @Post('repos')
  @RequirePermissions('git:write')
  @AuditAction('GITEA_REPO_CREATE')
  @ApiOperation({
    summary: 'Create a real Gitea repository under a Department Org and register CI/CD webhooks',
  })
  createRepository(
    @Body() dto: CreateGiteaRepoDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.giteaBridge.createOrSyncRepository(dto, user.id);
  }

  @ApiBearerAuth()
  @Get('repos/:org/:repo/branches')
  @ApiOperation({ summary: 'List live Git branches and HEAD commits from Gitea' })
  getBranches(@Param('org') org: string, @Param('repo') repo: string) {
    return this.giteaBridge.getRepoBranches(org, repo);
  }

  @ApiBearerAuth()
  @Get('repos/:org/:repo/tree')
  @ApiOperation({ summary: 'Fetch recursive Git file tree at a branch or commit SHA' })
  getFileTree(
    @Param('org') org: string,
    @Param('repo') repo: string,
    @Query() query: GiteaRefQueryDto,
  ) {
    return this.giteaBridge.getRepoFileTree(org, repo, query.ref || 'main');
  }

  @ApiBearerAuth()
  @Get('repos/:org/:repo/blob')
  @ApiOperation({ summary: 'Fetch decoded UTF-8 file content at a branch or commit SHA' })
  getFileBlob(
    @Param('org') org: string,
    @Param('repo') repo: string,
    @Query() query: GiteaBlobQueryDto,
  ) {
    return this.giteaBridge.getRepoFileContent(org, repo, query.path, query.ref || 'main');
  }

  @ApiBearerAuth()
  @Get('repos/:org/:repo/commits')
  @ApiOperation({ summary: 'Fetch commit history for a Gitea repository branch or ref' })
  getCommits(
    @Param('org') org: string,
    @Param('repo') repo: string,
    @Query() query: GiteaCommitsQueryDto,
  ) {
    return this.giteaBridge.getRepoCommits(
      org,
      repo,
      query.sha || 'main',
      query.limit ?? 20,
    );
  }

  @ApiBearerAuth()
  @Get('repos/:org/:repo/commits/:sha/diff')
  @ApiOperation({ summary: 'Fetch unified diff patch and file stats for a specific Git commit' })
  getCommitDiff(
    @Param('org') org: string,
    @Param('repo') repo: string,
    @Param('sha') sha: string,
  ) {
    return this.giteaBridge.getCommitDiff(org, repo, sha);
  }

  @ApiBearerAuth()
  @Post('repos/:org/:repo/commits')
  @RequirePermissions('git:write')
  @AuditAction('GITEA_COMMIT_FILES')
  @ApiOperation({ summary: 'Commit new or updated files directly to a Gitea branch' })
  commitFiles(
    @Param('org') org: string,
    @Param('repo') repo: string,
    @Body() dto: CommitFilesDto,
  ) {
    return this.giteaBridge.commitFiles(org, repo, dto);
  }

  @ApiBearerAuth()
  @Post('repos/:org/:repo/pulls')
  @RequirePermissions('git:write')
  @AuditEntity('GIT_PULL_REQUEST')
  @AuditAction('GITEA_PR_CREATE')
  @ApiOperation({ summary: 'Create a real Pull Request in Gitea and register PR check state' })
  createPullRequest(
    @Param('org') org: string,
    @Param('repo') repo: string,
    @Body() dto: CreateGiteaPullRequestDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.giteaBridge.createPullRequest(org, repo, dto, user.id);
  }

  @ApiBearerAuth()
  @Get('repos/:org/:repo/pulls/:prNumber/diff')
  @ApiOperation({ summary: 'Fetch unified diff patch and changed files for a Pull Request' })
  getPullRequestDiff(
    @Param('org') org: string,
    @Param('repo') repo: string,
    @Param('prNumber', ParseIntPipe) prNumber: number,
  ) {
    return this.giteaBridge.getPullRequestDiff(org, repo, prNumber);
  }

  @Public()
  @Post('webhooks')
  @HttpCode(HttpStatus.OK)
  @AuditAction('GITEA_WEBHOOK_EVENT')
  @ApiOperation({
    summary:
      'Receive Gitea push & pull_request webhooks, trigger CI/CD pipelines, and update GitOps sync state',
  })
  handleWebhook(
    @Headers('x-gitea-event') giteaEvent: string,
    @Headers('x-gitea-signature') giteaSignature: string | undefined,
    @Body() payload: Record<string, any>,
  ) {
    return this.giteaBridge.handleWebhook(
      giteaEvent || 'push',
      payload,
      giteaSignature,
      JSON.stringify(payload),
    );
  }
}
