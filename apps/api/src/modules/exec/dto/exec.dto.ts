import { ApiPropertyOptional } from '@nestjs/swagger';
import { NotificationType } from '@prisma/client';
import { IsEnum, IsOptional, IsString } from 'class-validator';

export class QueryNotificationsDto {
  @ApiPropertyOptional({ enum: NotificationType, description: 'Filter by notification category' })
  @IsOptional()
  @IsEnum(NotificationType)
  type?: NotificationType;

  @ApiPropertyOptional({ description: 'When "true", return only unread notifications', example: 'false' })
  @IsOptional()
  @IsString()
  unreadOnly?: string;

  @ApiPropertyOptional({ description: 'Maximum records to return (default 50, max 200)', example: '50' })
  @IsOptional()
  @IsString()
  limit?: string;
}

export class QueryExecAuditLogsDto {
  @ApiPropertyOptional({ description: 'Filter by Corporate Department UUID' })
  @IsOptional()
  @IsString()
  departmentId?: string;

  @ApiPropertyOptional({ description: 'Filter by Corporate Department code (e.g. EXEC-GRC, ENG-PROD)' })
  @IsOptional()
  @IsString()
  departmentCode?: string;

  @ApiPropertyOptional({ description: 'Filter by entityType (e.g. ROLE, APPROVAL_REQUEST, VULNERABILITY)' })
  @IsOptional()
  @IsString()
  entityType?: string;

  @ApiPropertyOptional({ description: 'Filter by HTTP method (POST, PUT, PATCH, DELETE)' })
  @IsOptional()
  @IsString()
  method?: string;

  @ApiPropertyOptional({ description: 'Filter by action substring' })
  @IsOptional()
  @IsString()
  action?: string;

  @ApiPropertyOptional({ description: 'Free-text search across action, path, entity, and actor' })
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ description: 'Page size (default 30, max 200)', example: '30' })
  @IsOptional()
  @IsString()
  limit?: string;

  @ApiPropertyOptional({ description: 'Pagination offset', example: '0' })
  @IsOptional()
  @IsString()
  offset?: string;
}
