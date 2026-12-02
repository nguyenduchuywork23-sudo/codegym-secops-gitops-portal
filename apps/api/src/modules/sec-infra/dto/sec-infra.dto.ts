import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  DeployEnvironment,
  DocumentStatus,
  SystemHealthStatus,
  SystemSyncStatus,
  VulnSeverity,
  VulnStatus,
} from '@prisma/client';
import {
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

// ============================================================================
// CYBER-SEC DTOs
// ============================================================================

export class CreateSecVulnerabilityDto {
  @ApiPropertyOptional({ description: 'Pentest Project UUID (auto-resolved if omitted)' })
  @IsOptional()
  @IsUUID()
  projectId?: string;

  @ApiPropertyOptional({ description: 'Linked GitRepository UUID' })
  @IsOptional()
  @IsUUID()
  repoId?: string;

  @ApiPropertyOptional({ description: 'Linked GitPullRequest UUID' })
  @IsOptional()
  @IsUUID()
  pullRequestId?: string;

  @ApiPropertyOptional({ description: 'Linked CiCdPipeline UUID' })
  @IsOptional()
  @IsUUID()
  pipelineId?: string;

  @ApiPropertyOptional({ example: 'a1b2c3d4e5f6' })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  commitSha?: string;

  @ApiPropertyOptional({ example: 'src/invoices/invoices.controller.ts' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  filePath?: string;

  @ApiPropertyOptional({ example: 'VULN-2026-003' })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  code?: string;

  @ApiProperty({ example: 'SQL Injection in Settlement Batch Export' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(300)
  title!: string;

  @ApiProperty({
    example: 'Unsanitized filter expression allows arbitrary SQL execution against ledger.',
  })
  @IsString()
  @IsNotEmpty()
  description!: string;

  @ApiPropertyOptional({ example: 'Cross-tenant financial ledger disclosure.' })
  @IsOptional()
  @IsString()
  impact?: string;

  @ApiPropertyOptional({ example: 'Parameterize query inputs and enforce Prisma typed filters.' })
  @IsOptional()
  @IsString()
  remediation?: string;

  @ApiPropertyOptional({ example: 'https://owasp.org/Top10/A03_2021-Injection/' })
  @IsOptional()
  @IsString()
  references?: string;

  @ApiPropertyOptional({ example: 'GET /v1/invoices/export' })
  @IsOptional()
  @IsString()
  affectedAsset?: string;

  @ApiPropertyOptional({ example: 'CWE-89' })
  @IsOptional()
  @IsString()
  cweId?: string;

  @ApiPropertyOptional({ example: 'A03:2021 - Injection' })
  @IsOptional()
  @IsString()
  owaspCategory?: string;

  @ApiPropertyOptional({ example: 'CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:U/C:H/I:H/A:N' })
  @IsOptional()
  @IsString()
  cvssVector?: string;

  @ApiPropertyOptional({ example: 8.1, minimum: 0, maximum: 10 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(10)
  cvssScore?: number;

  @ApiPropertyOptional({ enum: VulnSeverity })
  @IsOptional()
  @IsEnum(VulnSeverity)
  severity?: VulnSeverity;

  @ApiPropertyOptional({ enum: VulnStatus, default: VulnStatus.OPEN })
  @IsOptional()
  @IsEnum(VulnStatus)
  status?: VulnStatus;

  @ApiPropertyOptional({ example: '2026-12-15T00:00:00.000Z' })
  @IsOptional()
  @IsDateString()
  slaDeadline?: string;

  @ApiPropertyOptional({ description: 'Assigned Developer User UUID' })
  @IsOptional()
  @IsUUID()
  assignedToId?: string;
}

export class UpdateSecVulnerabilityDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  projectId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  repoId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(64)
  commitSha?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  filePath?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(300)
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  impact?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  remediation?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  references?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  affectedAsset?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  cweId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  owaspCategory?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  cvssVector?: string | null;

  @ApiPropertyOptional({ minimum: 0, maximum: 10 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(10)
  cvssScore?: number;

  @ApiPropertyOptional({ enum: VulnSeverity })
  @IsOptional()
  @IsEnum(VulnSeverity)
  severity?: VulnSeverity;

  @ApiPropertyOptional({ enum: VulnStatus })
  @IsOptional()
  @IsEnum(VulnStatus)
  status?: VulnStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  slaDeadline?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  assignedToId?: string | null;
}

export class UploadSecPocDto {
  @ApiPropertyOptional({ example: 'poc-idor-invoice.txt' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  fileName?: string;

  @ApiPropertyOptional({ example: 'text/plain' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  mimeType?: string;

  @ApiPropertyOptional({ description: 'Base64-encoded PoC evidence content' })
  @IsOptional()
  @IsString()
  base64Content?: string;

  @ApiPropertyOptional({ description: 'Plain-text PoC HTTP request/response or script' })
  @IsOptional()
  @IsString()
  content?: string;

  @ApiPropertyOptional({ description: 'Existing StoredFile UUID' })
  @IsOptional()
  @IsUUID()
  fileId?: string;

  @ApiPropertyOptional({ example: 'Captured HTTP 200 cross-tenant invoice payload' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  caption?: string;
}

export class RequestSecVulnExceptionDto {
  @ApiProperty({
    example:
      'Protected behind internal mTLS mesh and WAF virtual patch rule #9042 until v2.5 schema migration.',
  })
  @IsString()
  @IsNotEmpty()
  justification!: string;

  @ApiPropertyOptional({
    example: 'Envoy mTLS policy + rate-limit + WAF virtual patch active.',
  })
  @IsOptional()
  @IsString()
  compensatingControls?: string;
}

export class CreateSecCommentDto {
  @ApiProperty({ example: 'Verified patch on branch fix/invoice-idor-acl.' })
  @IsString()
  @IsNotEmpty()
  content!: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  isInternal?: boolean;
}

export class CreateSecurityGatePolicyDto {
  @ApiPropertyOptional({ example: 'GATE-SEC-HIGH-02' })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  code?: string;

  @ApiProperty({ example: 'Strict Zero-Critical & SAST Gate' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  name!: string;

  @ApiPropertyOptional({
    example: 'Blocks PR merges and production CD deployments when Critical vulns exist.',
  })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ description: 'Linked SECURITY_RULES GitRepository UUID' })
  @IsOptional()
  @IsUUID()
  ruleRepoId?: string;

  @ApiPropertyOptional({ default: 0, minimum: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  maxCriticalVulns?: number;

  @ApiPropertyOptional({ default: 0, minimum: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  maxHighVulns?: number;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  blockPrMerge?: boolean;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  blockProdDeploy?: boolean;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  requireSastPass?: boolean;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateSecurityGatePolicyDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  ruleRepoId?: string | null;

  @ApiPropertyOptional({ minimum: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  maxCriticalVulns?: number;

  @ApiPropertyOptional({ minimum: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  maxHighVulns?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  blockPrMerge?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  blockProdDeploy?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  requireSastPass?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class GenerateSecReportDto {
  @ApiPropertyOptional({ description: 'Target VulnProject UUID' })
  @IsOptional()
  @IsUUID()
  projectId?: string;

  @ApiPropertyOptional({ description: 'Target GitRepository UUID' })
  @IsOptional()
  @IsUUID()
  repoId?: string;

  @ApiPropertyOptional({ example: 'Core Payment Gateway Q4 — Security Assessment Report' })
  @IsOptional()
  @IsString()
  @MaxLength(250)
  title?: string;

  @ApiPropertyOptional({ enum: ['markdown', 'html'], default: 'markdown' })
  @IsOptional()
  @IsString()
  format?: 'markdown' | 'html';

  @ApiPropertyOptional({ enum: DocumentStatus, default: DocumentStatus.PUBLISHED })
  @IsOptional()
  @IsEnum(DocumentStatus)
  status?: DocumentStatus;

  @ApiPropertyOptional({ example: 'Official Security Assessment Report pushed from CYBER-SEC' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  changeNote?: string;
}

// ============================================================================
// INFRA-SRE DTOs
// ============================================================================

export class CreateManagedSystemDto {
  @ApiPropertyOptional({ example: 'SYS-AUTH-PROD' })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  code?: string;

  @ApiProperty({ example: 'Enterprise Identity & SSO Cluster' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  name!: string;

  @ApiPropertyOptional({ example: 'Production OAuth2/JWT + TOTP verification cluster.' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ description: 'Governing application GitRepository UUID' })
  @IsUUID()
  governingRepoId!: string;

  @ApiPropertyOptional({ description: 'Declarative GitOps manifest GitRepository UUID' })
  @IsOptional()
  @IsUUID()
  gitopsRepoId?: string;

  @ApiPropertyOptional({ enum: DeployEnvironment, default: DeployEnvironment.PRODUCTION })
  @IsOptional()
  @IsEnum(DeployEnvironment)
  environment?: DeployEnvironment;

  @ApiPropertyOptional({ default: 'main' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  targetBranch?: string;

  @ApiPropertyOptional({ description: 'Desired Git commit SHA (defaults to governingRepo HEAD)' })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  desiredCommitSha?: string;

  @ApiPropertyOptional({ description: 'Live Git commit SHA currently running' })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  liveCommitSha?: string;

  @ApiPropertyOptional({ enum: SystemHealthStatus, default: SystemHealthStatus.HEALTHY })
  @IsOptional()
  @IsEnum(SystemHealthStatus)
  healthStatus?: SystemHealthStatus;

  @ApiPropertyOptional({ example: 'https://sso.secops.local' })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  endpointUrl?: string;

  @ApiPropertyOptional({
    example: { cpuPercent: 18.5, memoryPercent: 42.0, replicasReady: '2/2' },
  })
  @IsOptional()
  @IsObject()
  resourceMetrics?: Record<string, any>;
}

export class UpdateManagedSystemDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  governingRepoId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  gitopsRepoId?: string | null;

  @ApiPropertyOptional({ enum: DeployEnvironment })
  @IsOptional()
  @IsEnum(DeployEnvironment)
  environment?: DeployEnvironment;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  targetBranch?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(64)
  desiredCommitSha?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(64)
  liveCommitSha?: string;

  @ApiPropertyOptional({ enum: SystemSyncStatus })
  @IsOptional()
  @IsEnum(SystemSyncStatus)
  syncStatus?: SystemSyncStatus;

  @ApiPropertyOptional({ enum: SystemHealthStatus })
  @IsOptional()
  @IsEnum(SystemHealthStatus)
  healthStatus?: SystemHealthStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(300)
  endpointUrl?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  resourceMetrics?: Record<string, any>;
}

export class RequestDeploymentDto {
  @ApiProperty({ description: 'Target ManagedSystem UUID' })
  @IsUUID()
  systemId!: string;

  @ApiPropertyOptional({ description: 'Linked ReleaseTrain UUID' })
  @IsOptional()
  @IsUUID()
  releaseTrainId?: string;

  @ApiPropertyOptional({ description: 'Linked QaSignOff UUID' })
  @IsOptional()
  @IsUUID()
  qaSignOffId?: string;

  @ApiPropertyOptional({ description: 'Linked CiCdPipeline UUID' })
  @IsOptional()
  @IsUUID()
  pipelineId?: string;

  @ApiPropertyOptional({ enum: DeployEnvironment, default: DeployEnvironment.PRODUCTION })
  @IsOptional()
  @IsEnum(DeployEnvironment)
  environment?: DeployEnvironment;

  @ApiPropertyOptional({ example: 'v2.4.2' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  versionTag?: string;

  @ApiPropertyOptional({ description: 'Target Git commit SHA (defaults to system.desiredCommitSha)' })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  commitSha?: string;

  @ApiPropertyOptional({ example: 'Promote patched release candidate to production cluster.' })
  @IsOptional()
  @IsString()
  notes?: string;
}

export class RollbackDeploymentDto {
  @ApiPropertyOptional({ example: 'Elevated p99 latency after rollout; reverting to previous SHA.' })
  @IsOptional()
  @IsString()
  reason?: string;
}
