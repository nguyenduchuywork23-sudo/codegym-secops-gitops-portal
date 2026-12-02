import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { AccessLevel } from '@prisma/client';
import { IsArray, IsBoolean, IsDateString, IsEnum, IsNotEmpty, IsOptional, IsString, IsUUID } from 'class-validator';

export class GrantResourceAclDto {
  @ApiProperty({ example: 'PROJECT', description: 'Resource type (e.g. PROJECT, DOCUMENT, FOLDER)' })
  @IsString()
  @IsNotEmpty()
  resourceType!: string;

  @ApiProperty({ example: '550e8400-e29b-41d4-a716-446655440000' })
  @IsString()
  @IsNotEmpty()
  resourceId!: string;

  @ApiProperty({ example: '550e8400-e29b-41d4-a716-446655440001' })
  @IsUUID()
  userId!: string;

  @ApiProperty({ enum: AccessLevel, example: AccessLevel.WRITE })
  @IsEnum(AccessLevel)
  accessLevel!: AccessLevel;

  @ApiPropertyOptional({ example: '2027-01-01T00:00:00.000Z' })
  @IsOptional()
  @IsDateString()
  expiresAt?: string;
}

export class RevokeResourceAclDto {
  @ApiProperty({ example: 'PROJECT' })
  @IsString()
  @IsNotEmpty()
  resourceType!: string;

  @ApiProperty({ example: '550e8400-e29b-41d4-a716-446655440000' })
  @IsString()
  @IsNotEmpty()
  resourceId!: string;

  @ApiProperty({ example: '550e8400-e29b-41d4-a716-446655440001' })
  @IsUUID()
  userId!: string;
}

export class AssignUserRolesDto {
  @ApiProperty({ type: [String], example: ['PENTESTER'] })
  @IsArray()
  @IsString({ each: true })
  roleNames!: string[];
}

export class CreateRoleDto {
  @ApiProperty({ example: 'AUDITOR' })
  @IsString()
  @IsNotEmpty()
  name!: string;

  @ApiProperty({ example: 'External Compliance Auditor' })
  @IsString()
  @IsNotEmpty()
  displayName!: string;

  @ApiPropertyOptional({ example: 'Read-only access to DMS and Audit Logs' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  isPrivileged?: boolean;

  @ApiProperty({ type: [String], example: ['dms:read', 'audit:read'] })
  @IsArray()
  @IsString({ each: true })
  permissionCodes!: string[];
}

export class UpdateRolePermissionsDto {
  @ApiProperty({ type: [String], example: ['vuln:read', 'vuln:write', 'dms:read'] })
  @IsArray()
  @IsString({ each: true })
  permissionCodes!: string[];

  @ApiPropertyOptional({ example: 'Updated role display name' })
  @IsOptional()
  @IsString()
  displayName?: string;

  @ApiPropertyOptional({ example: 'Updated role description' })
  @IsOptional()
  @IsString()
  description?: string;
}
