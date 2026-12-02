import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  DeployEnvironment,
  GitRepoKind,
  PipelineStatus,
  PrReviewState,
  PullRequestStatus,
  QaDefectStatus,
  ReleaseTrainStatus,
  TestRunStatus,
  TestSuiteType,
  VulnSeverity,
} from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { CommitFileItemDto } from '../../../core/gitea/dto/gitea.dto';

// ============================================================================
// DEPT 2: ENG-PROD DTOs
// ============================================================================

export class EngListReposQueryDto {
  @ApiPropertyOptional({
    example: 'ENG-PROD',
    description: 'Department code filter (default ENG-PROD, pass ALL for cross-org engineering lookup)',
  })
  @IsOptional()
  @IsString()
  departmentCode?: string;

  @ApiPropertyOptional({ enum: GitRepoKind })
  @IsOptional()
  @IsEnum(GitRepoKind)
  repoKind?: GitRepoKind;

  @ApiPropertyOptional({ example: 'payment' })
  @IsOptional()
  @IsString()
  search?: string;
}

export class CreateEngRepoDto {
  @ApiProperty({ example: 'checkout-ledger-service' })
  @IsString()
  @IsNotEmpty()
  name!: string;

  @ApiPropertyOptional({ example: 'Idempotent double-entry checkout settlement microservice' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ example: 'ENG-PROD', default: 'ENG-PROD' })
  @IsOptional()
  @IsString()
  departmentCode?: string;

  @ApiPropertyOptional({ enum: GitRepoKind, default: GitRepoKind.APPLICATION })
  @IsOptional()
  @IsEnum(GitRepoKind)
  repoKind?: GitRepoKind;

  @ApiPropertyOptional({ example: 'TypeScript', default: 'TypeScript' })
  @IsOptional()
  @IsString()
  primaryLanguage?: string;

  @ApiPropertyOptional({ example: 'main', default: 'main' })
  @IsOptional()
  @IsString()
  defaultBranch?: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  isPrivate?: boolean;

  @ApiPropertyOptional({ type: [CommitFileItemDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CommitFileItemDto)
  initialFiles?: CommitFileItemDto[];

  @ApiPropertyOptional({ example: 'feat: bootstrap enterprise service scaffold' })
  @IsOptional()
  @IsString()
  initialCommitMessage?: string;
}

export class EngRepoOverviewQueryDto {
  @ApiPropertyOptional({ example: 'main', default: 'main' })
  @IsOptional()
  @IsString()
  ref?: string;
}

export class EngRepoBlobQueryDto {
  @ApiProperty({ example: 'README.md' })
  @IsString()
  @IsNotEmpty()
  path!: string;

  @ApiPropertyOptional({ example: 'main', default: 'main' })
  @IsOptional()
  @IsString()
  ref?: string;
}

export class EngRepoCommitsQueryDto {
  @ApiPropertyOptional({ example: 'main', default: 'main' })
  @IsOptional()
  @IsString()
  sha?: string;

  @ApiPropertyOptional({ default: 25 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}

export class CreateEngCommitDto {
  @ApiProperty({ example: 'main' })
  @IsString()
  @IsNotEmpty()
  branch!: string;

  @ApiPropertyOptional({ example: 'feat/rate-limit-guard' })
  @IsOptional()
  @IsString()
  newBranch?: string;

  @ApiProperty({ example: 'feat(api): add sliding-window rate limiter on settlement route' })
  @IsString()
  @IsNotEmpty()
  message!: string;

  @ApiProperty({ type: [CommitFileItemDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CommitFileItemDto)
  files!: CommitFileItemDto[];
}

export class ListPullRequestsQueryDto {
  @ApiPropertyOptional({ enum: PullRequestStatus })
  @IsOptional()
  @IsEnum(PullRequestStatus)
  status?: PullRequestStatus;
}

export class CreateEngPullRequestDto {
  @ApiProperty({ example: 'feat(security): add rate limiter and strict DTO validation' })
  @IsString()
  @IsNotEmpty()
  title!: string;

  @ApiPropertyOptional({ example: 'Implements Redis token bucket rate limiter and unit tests.' })
  @IsOptional()
  @IsString()
  body?: string;

  @ApiProperty({ example: 'fix/invoice-idor-acl' })
  @IsString()
  @IsNotEmpty()
  head!: string;

  @ApiPropertyOptional({ example: 'main', default: 'main' })
  @IsOptional()
  @IsString()
  base?: string;
}

export class CreatePrReviewDto {
  @ApiProperty({ enum: PrReviewState, example: PrReviewState.APPROVED })
  @IsEnum(PrReviewState)
  state!: PrReviewState;

  @ApiProperty({ example: 'Verified @CheckResourceAcl enforcement and regression tests pass.' })
  @IsString()
  @IsNotEmpty()
  body!: string;

  @ApiPropertyOptional({ example: 'a1b2c3d4' })
  @IsOptional()
  @IsString()
  commitSha?: string;

  @ApiPropertyOptional({ example: 'src/invoices/invoices.controller.ts' })
  @IsOptional()
  @IsString()
  filePath?: string;

  @ApiPropertyOptional({ example: 24 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  lineNumber?: number;
}

export class MergePullRequestDto {
  @ApiPropertyOptional({ example: 'Merge pull request with verified CI & Security Gate' })
  @IsOptional()
  @IsString()
  mergeMessage?: string;

  @ApiPropertyOptional({ example: 'merge', default: 'merge' })
  @IsOptional()
  @IsString()
  mergeStyle?: 'merge' | 'squash' | 'rebase';
}

export class ListPipelinesQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  repoId?: string;

  @ApiPropertyOptional({ enum: PipelineStatus })
  @IsOptional()
  @IsEnum(PipelineStatus)
  status?: PipelineStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  branch?: string;
}

export class TriggerPipelineDto {
  @ApiProperty({ example: 'core-payment-gateway', description: 'Repository ID, slug, or fullName' })
  @IsString()
  @IsNotEmpty()
  repoId!: string;

  @ApiPropertyOptional({ example: 'main', default: 'main' })
  @IsOptional()
  @IsString()
  branch?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  commitSha?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  pullRequestId?: string;

  @ApiPropertyOptional({ example: 'Manual CI pipeline verification run' })
  @IsOptional()
  @IsString()
  commitMessage?: string;
}

// ============================================================================
// DEPT 5: QA-REL DTOs
// ============================================================================

export class CreateReleaseTrainDto {
  @ApiPropertyOptional({ example: 'REL-2026.13' })
  @IsOptional()
  @IsString()
  code?: string;

  @ApiProperty({ example: 'January 2027 PCI-DSS Hardening Release Train' })
  @IsString()
  @IsNotEmpty()
  name!: string;

  @ApiProperty({ example: 'v2.5.0' })
  @IsString()
  @IsNotEmpty()
  versionTag!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  targetSystemId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  repoId?: string;

  @ApiPropertyOptional({ example: 'release/v2.5.0', default: 'release/main' })
  @IsOptional()
  @IsString()
  releaseBranch?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  candidateCommitSha?: string;

  @ApiPropertyOptional({ example: '2026-12-10T18:00:00.000Z' })
  @IsOptional()
  @IsString()
  freezeAt?: string;

  @ApiProperty({ example: '2026-12-15T02:00:00.000Z' })
  @IsString()
  @IsNotEmpty()
  plannedReleaseAt!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;
}

export class UpdateReleaseTrainDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  versionTag?: string;

  @ApiPropertyOptional({ enum: ReleaseTrainStatus })
  @IsOptional()
  @IsEnum(ReleaseTrainStatus)
  status?: ReleaseTrainStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  targetSystemId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  repoId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  releaseBranch?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  candidateCommitSha?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  freezeAt?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  plannedReleaseAt?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;

  @ApiPropertyOptional({ description: 'Toggle branch freeze status on/off' })
  @IsOptional()
  @IsBoolean()
  toggleFreeze?: boolean;
}

export class ListTestRunsQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  releaseTrainId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  repoId?: string;

  @ApiPropertyOptional({ enum: TestRunStatus })
  @IsOptional()
  @IsEnum(TestRunStatus)
  status?: TestRunStatus;
}

export class TriggerTestRunDto {
  @ApiPropertyOptional({ example: 'Playwright E2E Regression & RBAC Boundary Suite' })
  @IsOptional()
  @IsString()
  suiteName?: string;

  @ApiPropertyOptional({ enum: TestSuiteType, default: TestSuiteType.E2E_PLAYWRIGHT })
  @IsOptional()
  @IsEnum(TestSuiteType)
  suiteType?: TestSuiteType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  releaseTrainId?: string;

  @ApiPropertyOptional({ description: 'Defaults to qa-rel/playwright-e2e-suite if omitted' })
  @IsOptional()
  @IsString()
  repoId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  commitSha?: string;

  @ApiPropertyOptional({ enum: DeployEnvironment, default: DeployEnvironment.STAGING })
  @IsOptional()
  @IsEnum(DeployEnvironment)
  environment?: DeployEnvironment;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  totalTests?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  passedTests?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  failedTests?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  skippedTests?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100)
  coveragePercent?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  durationMs?: number;
}

export class ListDefectsQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  releaseTrainId?: string;

  @ApiPropertyOptional({ enum: QaDefectStatus })
  @IsOptional()
  @IsEnum(QaDefectStatus)
  status?: QaDefectStatus;

  @ApiPropertyOptional({ enum: VulnSeverity })
  @IsOptional()
  @IsEnum(VulnSeverity)
  severity?: VulnSeverity;
}

export class CreateQaDefectDto {
  @ApiProperty({ example: 'Settlement webhook retry duplicates audit entry on HTTP 502' })
  @IsString()
  @IsNotEmpty()
  title!: string;

  @ApiProperty({ example: 'Observed during staging load test when upstream gateway returns 502.' })
  @IsString()
  @IsNotEmpty()
  description!: string;

  @ApiPropertyOptional({ example: '1. Trigger settlement webhook\n2. Inject 502 response\n3. Inspect audit table' })
  @IsOptional()
  @IsString()
  stepsToReproduce?: string;

  @ApiPropertyOptional({ enum: VulnSeverity, default: VulnSeverity.MEDIUM })
  @IsOptional()
  @IsEnum(VulnSeverity)
  severity?: VulnSeverity;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  isBlocker?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  releaseTrainId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  testSuiteRunId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  repoId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  pullRequestId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  commitSha?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  assigneeId?: string;
}

export class UpdateQaDefectDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  stepsToReproduce?: string;

  @ApiPropertyOptional({ enum: VulnSeverity })
  @IsOptional()
  @IsEnum(VulnSeverity)
  severity?: VulnSeverity;

  @ApiPropertyOptional({ enum: QaDefectStatus })
  @IsOptional()
  @IsEnum(QaDefectStatus)
  status?: QaDefectStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isBlocker?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  assigneeId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  pullRequestId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  commitSha?: string;
}

export class QaChecklistItemDto {
  @ApiProperty({ example: 'e2e_green' })
  @IsString()
  @IsNotEmpty()
  key!: string;

  @ApiProperty({ example: '100% Playwright E2E regression suite passing' })
  @IsString()
  @IsNotEmpty()
  label!: string;

  @ApiProperty({ example: true })
  @IsBoolean()
  checked!: boolean;
}

export class CreateQaSignOffDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  releaseTrainId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  targetSystemId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  commitSha?: string;

  @ApiPropertyOptional({ type: [QaChecklistItemDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => QaChecklistItemDto)
  checklistItems?: QaChecklistItemDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  decisionNotes?: string;
}

export class UpdateQaSignOffChecklistDto {
  @ApiProperty({ type: [QaChecklistItemDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => QaChecklistItemDto)
  checklistItems!: QaChecklistItemDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  decisionNotes?: string;
}

export class ApproveQaSignOffDto {
  @ApiPropertyOptional({ type: [QaChecklistItemDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => QaChecklistItemDto)
  checklistItems?: QaChecklistItemDto[];

  @ApiPropertyOptional({ example: 'All mandatory QA gates verified for production CD sync.' })
  @IsOptional()
  @IsString()
  decisionNotes?: string;
}
