import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { AccessLevel, DocumentCategory, DocumentStatus } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';

// ============================================================================
// FOLDER DTOs
// ============================================================================

export class CreateFolderDto {
  @ApiProperty({ example: 'Compliance Policies', description: 'Display name of the folder' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name!: string;

  @ApiPropertyOptional({ example: 'ISO 27001 and SOC2 Type II official policies' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @ApiPropertyOptional({
    example: '550e8400-e29b-41d4-a716-446655440000',
    description: 'Parent folder UUID (null/omitted for root folder)',
  })
  @IsOptional()
  @IsString()
  parentId?: string | null;

  @ApiPropertyOptional({ example: 'Security & Governance' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  department?: string;
}

export class UpdateFolderDto {
  @ApiPropertyOptional({ example: 'Updated Compliance Policies' })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name?: string;

  @ApiPropertyOptional({ example: 'Updated description for compliance policies' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string | null;

  @ApiPropertyOptional({
    example: '550e8400-e29b-41d4-a716-446655440000',
    description: 'Move folder under a new parent folder (or null for root)',
  })
  @IsOptional()
  @IsString()
  parentId?: string | null;

  @ApiPropertyOptional({ example: 'Application Security' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  department?: string | null;
}

// ============================================================================
// DOCUMENT & VERSION DTOs
// ============================================================================

export class ListDocumentsQueryDto {
  @ApiPropertyOptional({ description: 'Filter by folder UUID (or "root" for unfiled documents)' })
  @IsOptional()
  @IsString()
  folderId?: string;

  @ApiPropertyOptional({ enum: DocumentCategory })
  @IsOptional()
  @IsEnum(DocumentCategory)
  category?: DocumentCategory;

  @ApiPropertyOptional({ enum: DocumentStatus })
  @IsOptional()
  @IsEnum(DocumentStatus)
  status?: DocumentStatus;

  @ApiPropertyOptional({ description: 'Search by document title, code, description, or tag' })
  @IsOptional()
  @IsString()
  search?: string;
}

export class CreateDocumentDto {
  @ApiProperty({ example: 'Information Security Policy 2026' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  title!: string;

  @ApiPropertyOptional({
    example: 'DOC-2026-ISP-01',
    description: 'Optional unique document code (auto-generated if omitted)',
  })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  code?: string;

  @ApiPropertyOptional({ example: 'Corporate-wide information security governance baseline.' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ example: '550e8400-e29b-41d4-a716-446655440000' })
  @IsOptional()
  @IsString()
  folderId?: string | null;

  @ApiPropertyOptional({ enum: DocumentCategory, default: DocumentCategory.OTHER })
  @IsOptional()
  @IsEnum(DocumentCategory)
  category?: DocumentCategory;

  @ApiPropertyOptional({ type: [String], example: ['iso27001', 'policy', 'security'] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @ApiPropertyOptional({ example: 'info-sec-policy-v1.md' })
  @IsOptional()
  @IsString()
  fileName?: string;

  @ApiPropertyOptional({ example: 'text/markdown' })
  @IsOptional()
  @IsString()
  mimeType?: string;

  @ApiPropertyOptional({
    description: 'Inline Markdown content. When provided, uploads directly via StorageService.uploadBuffer.',
    example: '# Information Security Policy\n\nAll production systems must enforce MFA.',
  })
  @IsOptional()
  @IsString()
  contentMarkdown?: string;

  @ApiPropertyOptional({
    description: 'Base64-encoded binary content for inline upload via StorageService.uploadBuffer.',
  })
  @IsOptional()
  @IsString()
  base64Content?: string;

  @ApiPropertyOptional({
    description: 'Expected byte size when initializing a presigned MinIO S3 upload.',
    example: 102400,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  sizeBytes?: number;

  @ApiPropertyOptional({ description: 'Optional SHA-256 checksum for presigned upload' })
  @IsOptional()
  @IsString()
  checksum?: string;

  @ApiPropertyOptional({ example: 'v1.0', default: 'v1.0' })
  @IsOptional()
  @IsString()
  versionLabel?: string;

  @ApiPropertyOptional({ example: 'Initial policy draft v1.0' })
  @IsOptional()
  @IsString()
  changeLog?: string;

  @ApiPropertyOptional({ example: 'Initial policy draft v1.0' })
  @IsOptional()
  @IsString()
  changeNote?: string;
}

export class UpdateDocumentDto {
  @ApiPropertyOptional({ example: 'Information Security Policy (Updated)' })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  folderId?: string | null;

  @ApiPropertyOptional({ enum: DocumentCategory })
  @IsOptional()
  @IsEnum(DocumentCategory)
  category?: DocumentCategory;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];
}

export class CreateDocumentVersionDto {
  @ApiPropertyOptional({ example: 'info-sec-policy-v2.md' })
  @IsOptional()
  @IsString()
  fileName?: string;

  @ApiPropertyOptional({ example: 'text/markdown' })
  @IsOptional()
  @IsString()
  mimeType?: string;

  @ApiPropertyOptional({
    example: 'v2.0',
    description: 'Explicit semantic version label (defaults to v{next}.0)',
  })
  @IsOptional()
  @IsString()
  versionLabel?: string;

  @ApiPropertyOptional({
    description: 'Inline Markdown content for the new version',
    example: '# Information Security Policy v2.0\n\nAdded zero-trust device posture requirements.',
  })
  @IsOptional()
  @IsString()
  contentMarkdown?: string;

  @ApiPropertyOptional({
    description: 'Base64-encoded binary content for inline upload of new version',
  })
  @IsOptional()
  @IsString()
  base64Content?: string;

  @ApiPropertyOptional({ example: 204800 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  sizeBytes?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  checksum?: string;

  @ApiPropertyOptional({ example: 'Added Section 4: Zero-Trust Network Access' })
  @IsOptional()
  @IsString()
  changeLog?: string;

  @ApiPropertyOptional({ example: 'Added Section 4: Zero-Trust Network Access' })
  @IsOptional()
  @IsString()
  changeNote?: string;
}

export class PublishDocumentDto {
  @ApiPropertyOptional({
    description: 'Specific DmsDocumentVersion ID to publish (defaults to latest version)',
  })
  @IsOptional()
  @IsString()
  versionId?: string;

  @ApiPropertyOptional({
    description: 'Specific versionNumber to publish (defaults to latest version)',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  versionNumber?: number;

  @ApiPropertyOptional({
    example: 'Ready for official Q4 compliance publication sign-off.',
  })
  @IsOptional()
  @IsString()
  summary?: string;

  @ApiPropertyOptional({
    example: 'DEFAULT_DOCUMENT_WORKFLOW',
  })
  @IsOptional()
  @IsString()
  workflowCode?: string;
}

// ============================================================================
// PER-DOCUMENT ACL SHARING DTOs
// ============================================================================

export class GrantDocumentAclDto {
  @ApiProperty({ example: '550e8400-e29b-41d4-a716-446655440000' })
  @IsString()
  @IsNotEmpty()
  userId!: string;

  @ApiProperty({ enum: AccessLevel, example: AccessLevel.READ })
  @IsEnum(AccessLevel)
  accessLevel!: AccessLevel;

  @ApiPropertyOptional({ example: '2027-12-31T23:59:59.000Z' })
  @IsOptional()
  @IsString()
  expiresAt?: string;
}
