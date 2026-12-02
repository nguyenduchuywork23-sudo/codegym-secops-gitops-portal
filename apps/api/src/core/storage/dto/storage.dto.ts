import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsInt, IsNotEmpty, IsOptional, IsString, Min } from 'class-validator';

export class CreatePresignedUploadDto {
  @ApiProperty({ example: 'q4-pentest-poc.pdf' })
  @IsString()
  @IsNotEmpty()
  fileName!: string;

  @ApiProperty({ example: 'application/pdf' })
  @IsString()
  @IsNotEmpty()
  mimeType!: string;

  @ApiPropertyOptional({ example: 245760 })
  @IsOptional()
  @IsInt()
  @Min(0)
  sizeBytes?: number;

  @ApiPropertyOptional({
    example: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
    description: 'SHA-256 checksum of file content',
  })
  @IsOptional()
  @IsString()
  checksum?: string;

  @ApiPropertyOptional({ example: 'VULN', description: 'Owning module (ATS, VULN, DMS, CORE)' })
  @IsOptional()
  @IsString()
  module?: string;

  @ApiPropertyOptional({ example: 'VULNERABILITY' })
  @IsOptional()
  @IsString()
  entityType?: string;

  @ApiPropertyOptional({ example: '550e8400-e29b-41d4-a716-446655440000' })
  @IsOptional()
  @IsString()
  entityId?: string;
}

export class CreatePresignedNewVersionDto {
  @ApiProperty({ example: 'q4-pentest-poc-v2.pdf' })
  @IsString()
  @IsNotEmpty()
  fileName!: string;

  @ApiProperty({ example: 'application/pdf' })
  @IsString()
  @IsNotEmpty()
  mimeType!: string;

  @ApiPropertyOptional({ example: 258048 })
  @IsOptional()
  @IsInt()
  @Min(0)
  sizeBytes?: number;

  @ApiPropertyOptional({
    example: '9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08',
  })
  @IsOptional()
  @IsString()
  checksum?: string;

  @ApiPropertyOptional({ example: 'v2.0', description: 'Explicit semantic version label' })
  @IsOptional()
  @IsString()
  versionLabel?: string;

  @ApiPropertyOptional({ example: 'Added remediation verification screenshots' })
  @IsOptional()
  @IsString()
  changeNote?: string;
}
