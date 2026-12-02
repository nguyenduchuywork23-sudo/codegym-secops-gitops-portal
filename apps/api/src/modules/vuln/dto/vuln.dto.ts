import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  VulnProjectRole,
  VulnProjectStatus,
  VulnSeverity,
  VulnStatus,
} from '@prisma/client';
import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateVulnProjectDto {
  @ApiProperty({ example: 'Checkout Microservice Pentest Q1' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  name!: string;

  @ApiPropertyOptional({ example: 'PRJ-2026-002' })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  code?: string;

  @ApiPropertyOptional({ example: 'FinTech Payments Corp' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  clientName?: string;

  @ApiPropertyOptional({ example: 'Grey-box API and web assessment of checkout services.' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({
    type: [String],
    example: ['https://checkout.secops.local', 'https://api.secops.local/v2'],
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  scopeAssets?: string[];

  @ApiPropertyOptional({ enum: VulnProjectStatus, default: VulnProjectStatus.ACTIVE })
  @IsOptional()
  @IsEnum(VulnProjectStatus)
  status?: VulnProjectStatus;

  @ApiPropertyOptional({ example: '2026-01-15T00:00:00.000Z' })
  @IsOptional()
  @IsDateString()
  startDate?: string;

  @ApiPropertyOptional({ example: '2026-02-15T00:00:00.000Z' })
  @IsOptional()
  @IsDateString()
  endDate?: string;

  @ApiPropertyOptional({ description: 'Project Lead user ID (defaults to current user)' })
  @IsOptional()
  @IsUUID()
  leadId?: string;

  @ApiPropertyOptional({ description: 'Optional DMS folder ID for exported reports' })
  @IsOptional()
  @IsUUID()
  dmsFolderId?: string;
}

export class UpdateVulnProjectDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  clientName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  scopeAssets?: string[];

  @ApiPropertyOptional({ enum: VulnProjectStatus })
  @IsOptional()
  @IsEnum(VulnProjectStatus)
  status?: VulnProjectStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  startDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  endDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  leadId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  dmsFolderId?: string;
}

export class UpsertProjectMemberDto {
  @ApiProperty({ description: 'Target internal User UUID' })
  @IsUUID()
  userId!: string;

  @ApiProperty({ enum: VulnProjectRole, default: VulnProjectRole.PENTESTER })
  @IsEnum(VulnProjectRole)
  projectRole!: VulnProjectRole;
}

export class CreateVulnerabilityDto {
  @ApiPropertyOptional({ example: 'VULN-2026-002' })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  code?: string;

  @ApiProperty({ example: 'SQL Injection in Order Search Filter' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(300)
  title!: string;

  @ApiProperty({
    example: 'Unsanitized sortBy query parameter allows arbitrary SQL payload execution.',
  })
  @IsString()
  @IsNotEmpty()
  description!: string;

  @ApiPropertyOptional({ example: 'Full read/write access to tenant relational data.' })
  @IsOptional()
  @IsString()
  impact?: string;

  @ApiPropertyOptional({
    example: 'Use parameterized Prisma queries and strict allowlist validation on sort columns.',
  })
  @IsOptional()
  @IsString()
  remediation?: string;

  @ApiPropertyOptional({ example: 'https://owasp.org/Top10/A03_2021-Injection/' })
  @IsOptional()
  @IsString()
  references?: string;

  @ApiPropertyOptional({ example: 'GET /api/v2/orders?sortBy=' })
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

  @ApiPropertyOptional({ example: 'CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:U/C:H/I:H/A:H' })
  @IsOptional()
  @IsString()
  cvssVector?: string;

  @ApiPropertyOptional({ example: 8.8, minimum: 0, maximum: 10 })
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

  @ApiPropertyOptional({ example: '2026-02-01T00:00:00.000Z' })
  @IsOptional()
  @IsDateString()
  slaDeadline?: string;

  @ApiPropertyOptional({ description: 'Assigned developer User UUID' })
  @IsOptional()
  @IsUUID()
  assignedToId?: string;
}

export class UpdateVulnerabilityDto {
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
  impact?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  remediation?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  references?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  affectedAsset?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  cweId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  owaspCategory?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  cvssVector?: string;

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

export class RequestVulnExceptionDto {
  @ApiProperty({
    example:
      'Legacy internal billing service scheduled for decommission in Q2; WAF virtual patch active.',
  })
  @IsString()
  @IsNotEmpty()
  justification!: string;

  @ApiPropertyOptional({
    example: 'Strict mTLS + WAF rule #4412 blocking external payloads.',
  })
  @IsOptional()
  @IsString()
  compensatingControls?: string;
}

export class CreateVulnPocDto {
  @ApiPropertyOptional({ example: 'poc-sqli-request.txt' })
  @IsOptional()
  @IsString()
  fileName?: string;

  @ApiPropertyOptional({ example: 'text/plain' })
  @IsOptional()
  @IsString()
  mimeType?: string;

  @ApiPropertyOptional({ description: 'Base64-encoded file content for inline PoC upload' })
  @IsOptional()
  @IsString()
  base64Content?: string;

  @ApiPropertyOptional({ description: 'Existing StoredFile UUID from presigned upload' })
  @IsOptional()
  @IsUUID()
  fileId?: string;

  @ApiPropertyOptional({ example: 'HTTP request/response demonstrating time-based SQLi' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  caption?: string;
}

export class CreateVulnCommentDto {
  @ApiProperty({ example: 'Patched in PR #418; deployed to staging for retest.' })
  @IsString()
  @IsNotEmpty()
  content!: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  isInternal?: boolean;
}

export class ExportVulnReportDto {
  @ApiPropertyOptional({ example: 'Core Payment Gateway Q4 — Executive Pentest Report' })
  @IsOptional()
  @IsString()
  @MaxLength(250)
  title?: string;

  @ApiPropertyOptional({ example: 'Updated post-retest findings summary' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  changeNote?: string;
}

export class CalculateCvssDto {
  @ApiProperty({ example: 'CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:U/C:H/I:L/A:N' })
  @IsString()
  @IsNotEmpty()
  vector!: string;
}
