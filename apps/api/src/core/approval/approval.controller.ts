import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { ApprovalEntityType, ApprovalStatus } from '@prisma/client';
import { AuditAction, AuditEntity } from '../common/decorators/audit-entity.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequirePermissions } from '../common/decorators/require-permissions.decorator';
import { AuthenticatedUser } from '../common/types/authenticated-user.interface';
import { ApprovalEngineService } from './approval.service';
import {
  ApprovalStepDecisionDto,
  CreateApprovalRequestDto,
  RejectApprovalStepDto,
  UpsertApprovalWorkflowDto,
} from './dto/approval.dto';

@ApiTags('Core Polymorphic Approval Engine')
@ApiBearerAuth()
@Controller('approvals')
@AuditEntity('APPROVAL_REQUEST')
export class ApprovalController {
  constructor(private readonly approvalService: ApprovalEngineService) {}

  @Get('workflows')
  @RequirePermissions('approvals:read')
  @ApiOperation({ summary: 'List configured polymorphic approval workflows' })
  listWorkflows() {
    return this.approvalService.listWorkflows();
  }

  @Post('workflows')
  @RequirePermissions('approvals:manage')
  @AuditEntity('APPROVAL_WORKFLOW')
  @ApiOperation({ summary: 'Create or update an approval workflow definition' })
  upsertWorkflow(@Body() dto: UpsertApprovalWorkflowDto) {
    return this.approvalService.upsertWorkflow(dto);
  }

  @Post('requests')
  @RequirePermissions('approvals:create')
  @AuditAction('APPROVAL_SUBMIT')
  @ApiOperation({
    summary: 'Submit an OFFER, DOCUMENT, or VULN_EXCEPTION entity for multi-step approval',
  })
  createRequest(
    @Body() dto: CreateApprovalRequestDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.approvalService.createRequest(dto, user.id);
  }

  @Get('requests')
  @RequirePermissions('approvals:read')
  @ApiQuery({ name: 'status', required: false, enum: ApprovalStatus })
  @ApiQuery({ name: 'entityType', required: false, enum: ApprovalEntityType })
  @ApiQuery({ name: 'entityId', required: false })
  @ApiOperation({ summary: 'List approval requests with optional status/entity filters' })
  listRequests(
    @Query('status') status?: ApprovalStatus,
    @Query('entityType') entityType?: ApprovalEntityType,
    @Query('entityId') entityId?: string,
  ) {
    return this.approvalService.listRequests({ status, entityType, entityId });
  }

  @Get('requests/:id')
  @RequirePermissions('approvals:read')
  @ApiOperation({ summary: 'Retrieve an approval request and its full step decision log' })
  getRequest(@Param('id') id: string) {
    return this.approvalService.getRequestById(id);
  }

  @Post('requests/:id/approve')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions('approvals:decide')
  @AuditAction('APPROVAL_STEP_APPROVE')
  @ApiOperation({
    summary: 'Approve the active step of an approval request (emits internal events on final approval)',
  })
  approveStep(
    @Param('id') id: string,
    @Body() dto: ApprovalStepDecisionDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.approvalService.approveStep(id, user, dto.comment);
  }

  @Post('requests/:id/reject')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions('approvals:decide')
  @AuditAction('APPROVAL_STEP_REJECT')
  @ApiOperation({ summary: 'Reject an approval request at the current step' })
  rejectStep(
    @Param('id') id: string,
    @Body() dto: RejectApprovalStepDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.approvalService.rejectStep(id, user, dto.comment);
  }
}
