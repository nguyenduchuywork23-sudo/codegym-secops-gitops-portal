import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { GitRepoKind } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

export class CommitFileItemDto {
  @ApiProperty({ example: 'src/index.ts' })
  @IsString()
  @IsNotEmpty()
  path!: string;

  @ApiProperty({ example: 'export const version = "1.0.0";\n' })
  @IsString()
  content!: string;
}

export class CreateGiteaRepoDto {
  @ApiProperty({
    example: 'ENG-PROD',
    description: 'Department code owning this repository (maps 1:1 to Gitea Org)',
  })
  @IsString()
  @IsNotEmpty()
  departmentCode!: string;

  @ApiProperty({ example: 'core-payment-gateway' })
  @IsString()
  @IsNotEmpty()
  name!: string;

  @ApiPropertyOptional({ example: 'Core PCI-DSS Payment Gateway microservice' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ enum: GitRepoKind, default: GitRepoKind.APPLICATION })
  @IsOptional()
  @IsEnum(GitRepoKind)
  repoKind?: GitRepoKind;

  @ApiPropertyOptional({ example: 'TypeScript' })
  @IsOptional()
  @IsString()
  primaryLanguage?: string;

  @ApiPropertyOptional({ default: 'main' })
  @IsOptional()
  @IsString()
  defaultBranch?: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isPrivate?: boolean;

  @ApiPropertyOptional({ type: [CommitFileItemDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CommitFileItemDto)
  initialFiles?: CommitFileItemDto[];

  @ApiPropertyOptional({ example: 'chore: bootstrap repository scaffold' })
  @IsOptional()
  @IsString()
  initialCommitMessage?: string;
}

export class CommitFilesDto {
  @ApiProperty({ example: 'main' })
  @IsString()
  @IsNotEmpty()
  branch!: string;

  @ApiPropertyOptional({ example: 'feat/hardening-headers' })
  @IsOptional()
  @IsString()
  newBranch?: string;

  @ApiProperty({ example: 'feat(security): enforce strict CSP and HSTS headers' })
  @IsString()
  @IsNotEmpty()
  message!: string;

  @ApiProperty({ type: [CommitFileItemDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CommitFileItemDto)
  files!: CommitFileItemDto[];
}

export class CreateGiteaPullRequestDto {
  @ApiProperty({ example: 'feat: harden webhook signature verification' })
  @IsString()
  @IsNotEmpty()
  title!: string;

  @ApiPropertyOptional({ example: 'Enforces constant-time HMAC-SHA256 verification on incoming webhooks.' })
  @IsOptional()
  @IsString()
  body?: string;

  @ApiProperty({ example: 'feat/webhook-hmac' })
  @IsString()
  @IsNotEmpty()
  head!: string;

  @ApiPropertyOptional({ default: 'main' })
  @IsOptional()
  @IsString()
  base?: string;
}

export class GiteaRefQueryDto {
  @ApiPropertyOptional({ default: 'main' })
  @IsOptional()
  @IsString()
  ref?: string;
}

export class GiteaBlobQueryDto {
  @ApiProperty({ example: 'README.md' })
  @IsString()
  @IsNotEmpty()
  path!: string;

  @ApiPropertyOptional({ default: 'main' })
  @IsOptional()
  @IsString()
  ref?: string;
}

export class GiteaCommitsQueryDto {
  @ApiPropertyOptional({ default: 'main' })
  @IsOptional()
  @IsString()
  sha?: string;

  @ApiPropertyOptional({ default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}
