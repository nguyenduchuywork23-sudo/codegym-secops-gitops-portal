import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import {
  AuditEntity,
  AuthenticatedUser,
  CurrentUser,
  DepartmentGuard,
  RequireDepartment,
  RequirePermissions,
} from '../../core';
import {
  CreateEngCommitDto,
  CreateEngPullRequestDto,
  CreateEngRepoDto,
  CreatePrReviewDto,
  EngListReposQueryDto,
  EngRepoBlobQueryDto,
  EngRepoCommitsQueryDto,
  EngRepoOverviewQueryDto,
  ListPipelinesQueryDto,
  ListPullRequestsQueryDto,
  MergePullRequestDto,
  TriggerPipelineDto,
} from './dto/eng-qa.dto';
import { EngQaService } from './eng-qa.service';

@ApiTags('Product Engineering (ENG-PROD)')
@ApiBearerAuth()
@UseGuards(DepartmentGuard)
@RequireDepartment('ENG-PROD')
@Controller('eng')
export class EngController {
  constructor(private readonly engQaService: EngQaService) {}

  // ==========================================================================
  // GIT REPOSITORIES, FILE TREE, BLOB CONTENT & COMMITS
  // ==========================================================================

  @Get('repos')
  @RequirePermissions('git:read')
  @ApiOperation({
    summary:
      'List ENG-PROD (or department-filtered) Git repositories with language stats, PR/pipeline/vuln counts, and build status',
  })
  listRepositories(@Query() query: EngListReposQueryDto) {
    return this.engQaService.listEngRepositories(query);
  }

  @Post('repos')
  @RequireDepartment('ENG-PROD')
  @RequirePermissions('git:write')
  @AuditEntity('GIT_REPOSITORY')
  @ApiOperation({
    summary: 'Create and sync a real Gitea repository in eng-prod organization',
  })
  createRepository(
    @Body() dto: CreateEngRepoDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.engQaService.createEngRepository(dto, user);
  }

  @Get('repos/:repo/overview')
  @RequirePermissions('git:read')
  @ApiOperation({
    summary:
      'Get repository metadata, live Gitea branches, recursive file tree, recent commits, and Security Gate telemetry',
  })
  getRepoOverview(
    @Param('repo') repo: string,
    @Query() query: EngRepoOverviewQueryDto,
  ) {
    return this.engQaService.getRepoOverview(repo, query.ref);
  }

  @Get('repos/:repo/blob')
  @RequirePermissions('git:read')
  @ApiOperation({
    summary: 'Fetch live decoded file content at ref from Gitea',
  })
  getRepoBlob(
    @Param('repo') repo: string,
    @Query() query: EngRepoBlobQueryDto,
  ) {
    return this.engQaService.getRepoBlob(repo, query.path, query.ref);
  }

  @Get('repos/:repo/commits')
  @RequirePermissions('git:read')
  @ApiOperation({
    summary: 'Fetch live commit history for a repository branch or SHA',
  })
  getRepoCommits(
    @Param('repo') repo: string,
    @Query() query: EngRepoCommitsQueryDto,
  ) {
    return this.engQaService.getRepoCommits(repo, query.sha, query.limit ?? 25);
  }

  @Get('repos/:repo/commits/:sha/diff')
  @RequirePermissions('git:read')
  @ApiOperation({
    summary: 'Fetch live commit metadata, unified diff, and parsed per-file diff lines',
  })
  getCommitDiff(
    @Param('repo') repo: string,
    @Param('sha') sha: string,
  ) {
    return this.engQaService.getCommitDiff(repo, sha);
  }

  @Post('repos/:repo/commits')
  @RequireDepartment('ENG-PROD')
  @RequirePermissions('git:write')
  @AuditEntity('GIT_COMMIT')
  @ApiOperation({
    summary: 'Commit file edits/additions to a branch or new branch in live Gitea and run CI',
  })
  commitFiles(
    @Param('repo') repo: string,
    @Body() dto: CreateEngCommitDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.engQaService.commitRepoFiles(repo, dto, user);
  }

  // ==========================================================================
  // PULL REQUESTS, UNIFIED/SPLIT DIFFS, REVIEWS & SECURITY-GATED MERGE
  // ==========================================================================

  @Get('repos/:repo/pulls')
  @RequirePermissions('git:read')
  @ApiOperation({
    summary:
      'List Pull Requests for repository with author, reviews, CI pipelines, and Security Gate evaluation',
  })
  listPullRequests(
    @Param('repo') repo: string,
    @Query() query: ListPullRequestsQueryDto,
  ) {
    return this.engQaService.listPullRequests(repo, query);
  }

  @Post('repos/:repo/pulls')
  @RequireDepartment('ENG-PROD')
  @RequirePermissions('git:write')
  @AuditEntity('GIT_PULL_REQUEST')
  @ApiOperation({
    summary: 'Create a real Gitea Pull Request and trigger PR CI + Security Gate evaluation',
  })
  createPullRequest(
    @Param('repo') repo: string,
    @Body() dto: CreateEngPullRequestDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.engQaService.createPullRequest(repo, dto, user);
  }

  @Get('repos/:repo/pulls/:prNumber/diff')
  @RequirePermissions('git:read')
  @ApiOperation({
    summary:
      'Fetch live PR unified & side-by-side parsed diff, review comments, and Security Gate check',
  })
  getPullRequestDiff(
    @Param('repo') repo: string,
    @Param('prNumber', ParseIntPipe) prNumber: number,
  ) {
    return this.engQaService.getPullRequestDiff(repo, prNumber);
  }

  @Post('repos/:repo/pulls/:prNumber/reviews')
  @RequirePermissions('git:write')
  @AuditEntity('GIT_PR_REVIEW')
  @ApiOperation({
    summary:
      'Submit Pull Request review (APPROVED, CHANGES_REQUESTED, COMMENTED) with optional file/line comment',
  })
  submitPullRequestReview(
    @Param('repo') repo: string,
    @Param('prNumber', ParseIntPipe) prNumber: number,
    @Body() dto: CreatePrReviewDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.engQaService.submitPullRequestReview(repo, prNumber, dto, user);
  }

  @Post('repos/:repo/pulls/:prNumber/merge')
  @RequireDepartment('ENG-PROD')
  @RequirePermissions('git:write')
  @AuditEntity('GIT_PULL_REQUEST')
  @ApiOperation({
    summary:
      'Enforce SecurityGatePolicy checks, merge PR in live Gitea, and trigger post-merge CI pipeline',
  })
  mergePullRequest(
    @Param('repo') repo: string,
    @Param('prNumber', ParseIntPipe) prNumber: number,
    @Body() dto: MergePullRequestDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.engQaService.mergePullRequest(repo, prNumber, dto, user);
  }

  // ==========================================================================
  // CI/CD PIPELINE STAGE RUNS & LOGS
  // ==========================================================================

  @Get('pipelines')
  @RequirePermissions('cicd:read')
  @ApiOperation({
    summary:
      'List CI/CD pipeline runs (LINT_BUILD -> UNIT_TEST -> SECURITY_SCAN) with stage graph and terminal logs',
  })
  listPipelines(@Query() query: ListPipelinesQueryDto) {
    return this.engQaService.listPipelines(query);
  }

  @Post('pipelines/trigger')
  @RequireDepartment('ENG-PROD')
  @RequirePermissions('cicd:manage')
  @AuditEntity('CICD_PIPELINE')
  @ApiOperation({
    summary:
      'Trigger a CI/CD pipeline run evaluating active SecurityGatePolicy rules',
  })
  triggerPipeline(
    @Body() dto: TriggerPipelineDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.engQaService.triggerPipeline(dto, user);
  }
}
