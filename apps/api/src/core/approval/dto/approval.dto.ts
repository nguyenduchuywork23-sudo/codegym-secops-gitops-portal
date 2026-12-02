import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ApprovalEntityType } from '@prisma/client';
import {
  IsArray,
  IsEnum,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

export class CreateApprovalRequestDto {
  @ApiProperty({ enum: ApprovalEntityType, example: ApprovalEntityType.OFFER })
  @IsEnum(ApprovalEntityType)
  entityType!: ApprovalEntityType;

  @ApiProperty({ example: '550e8400-e29b-41d4-a716-446655440000' })
  @IsString()
  @IsNotEmpty()
  entityId!: string;

  @ApiPropertyOptional({
    example: 'DEFAULT_OFFER_WORKFLOW',
    description: 'Optional workflow code; defaults to active workflow for entityType',
  })
  @IsOptional()
  @IsString()
  workflowCode?: string;

  @ApiPropertyOptional({ example: 'Senior AppSec Engineer Offer — Jordan Taylor' })
  @IsOptional()
  @IsString()
  title?: string;

  @ApiPropertyOptional({ example: 'Base salary $170,000 + $15,000 signing bonus' })
  @IsOptional()
  @IsString()
  summary?: string;

  @ApiPropertyOptional({ example: { baseSalary: 170000, candidateName: 'Jordan Taylor' } })
  @IsOptional()
  @IsObject()
  context?: Record<string, any>;
}

export class ApprovalStepDecisionDto {
  @ApiPropertyOptional({ example: 'Verified compensation band and budget headcount.' })
  @IsOptional()
  @IsString()
  comment?: string;
}

export class RejectApprovalStepDto {
  @ApiProperty({ example: 'Missing compensating controls for production risk acceptance.' })
  @IsString()
  @IsNotEmpty()
  comment!: string;
}

export class WorkflowStepItemDto {
  @ApiProperty({ example: 1 })
  step!: number;

  @ApiProperty({ example: 'Security Lead Review' })
  @IsString()
  @IsNotEmpty()
  name!: string;

  @ApiPropertyOptional({ example: 'SECURITY_LEAD' })
  @IsOptional()
  @IsString()
  requiredRole?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  approverUserId?: string;
}

export class UpsertApprovalWorkflowDto {
  @ApiProperty({ example: 'CUSTOM_OFFER_WORKFLOW' })
  @IsString()
  @IsNotEmpty()
  code!: string;

  @ApiProperty({ example: 'Executive Offer Workflow' })
  @IsString()
  @IsNotEmpty()
  name!: string;

  @ApiProperty({ enum: ApprovalEntityType })
  @IsEnum(ApprovalEntityType)
  entityType!: ApprovalEntityType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ type: [WorkflowStepItemDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => WorkflowStepItemDto)
  steps!: WorkflowStepItemDto[];
}
