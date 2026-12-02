import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  AuditAction,
  AuditEntity,
  CurrentUser,
  DepartmentGuard,
  RequireDepartment,
  RequirePermissions,
  AuthenticatedUser,
} from '../../core';
import { QueryExecAuditLogsDto, QueryNotificationsDto } from './dto/exec.dto';
import { ExecService } from './exec.service';

@ApiTags('Executive GRC & Global Enterprise Shell')
@ApiBearerAuth()
@Controller('exec')
export class ExecController {
  constructor(private readonly execService: ExecService) {}

  // ==========================================================================
  // GLOBAL ENTERPRISE ENDPOINTS (Authenticated for ALL 6 Departments)
  // ==========================================================================

  @Get('notifications')
  @ApiOperation({
    summary: 'List real-time enterprise notifications for the signed-in user (filterable by type & unreadOnly)',
  })
  listNotifications(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: QueryNotificationsDto,
  ) {
    return this.execService.listNotifications(user, query);
  }

  @Patch('notifications/:id/read')
  @AuditEntity('NOTIFICATION')
  @AuditAction('NOTIFICATION_MARK_READ')
  @ApiOperation({ summary: 'Mark a single notification as read' })
  markNotificationRead(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.execService.markNotificationRead(user, id);
  }

  @Post('notifications/read-all')
  @HttpCode(HttpStatus.OK)
  @AuditEntity('NOTIFICATION')
  @AuditAction('NOTIFICATION_MARK_ALL_READ')
  @ApiOperation({ summary: 'Mark all unread notifications for the current user as read' })
  markAllNotificationsRead(@CurrentUser() user: AuthenticatedUser) {
    return this.execService.markAllNotificationsRead(user);
  }

  @Get('directory')
  @ApiOperation({
    summary: 'Get 6-Department Corporate Org Chart, Employees, Git Repositories, and Owned Managed Systems',
  })
  getCorporateDirectory() {
    return this.execService.getCorporateDirectory();
  }

  // ==========================================================================
  // DEPT 1: EXEC-GRC GOVERNANCE ENDPOINTS (Strict Cross-Dept 403 IDOR Guard)
  // ==========================================================================

  @Get('cockpit')
  @UseGuards(DepartmentGuard)
  @RequireDepartment('EXEC-GRC')
  @ApiOperation({
    summary: 'Aggregate Executive GRC KPIs across all 6 Corporate Departments (EXEC-GRC & Admin only)',
  })
  getExecutiveCockpit() {
    return this.execService.getExecutiveCockpit();
  }

  @Get('iam-matrix')
  @UseGuards(DepartmentGuard)
  @RequireDepartment('EXEC-GRC')
  @RequirePermissions('roles:read')
  @ApiOperation({
    summary: 'Retrieve consolidated Role–Permission–Department matrix and active Resource ACL policies',
  })
  getIamGovernanceMatrix() {
    return this.execService.getIamGovernanceMatrix();
  }

  @Get('audit-logs')
  @UseGuards(DepartmentGuard)
  @RequireDepartment('EXEC-GRC')
  @RequirePermissions('audit:read')
  @ApiOperation({
    summary: 'Query immutable enterprise audit trail with department, entity, method, and search filters',
  })
  listExecAuditLogs(@Query() query: QueryExecAuditLogsDto) {
    return this.execService.listExecAuditLogs(query);
  }
}
