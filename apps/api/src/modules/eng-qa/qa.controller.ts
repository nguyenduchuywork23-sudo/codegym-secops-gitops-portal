import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import {
  AuditEntity,
  AuthenticatedUser,
  CurrentUser,
  DepartmentGuard,
  RequireDepartment,
  RequirePermissions,
} from '../../core';
import {
  ApproveQaSignOffDto,
  CreateQaDefectDto,
  CreateQaSignOffDto,
  CreateReleaseTrainDto,
  ListDefectsQueryDto,
  ListTestRunsQueryDto,
  TriggerTestRunDto,
  UpdateQaDefectDto,
  UpdateQaSignOffChecklistDto,
  UpdateReleaseTrainDto,
} from './dto/eng-qa.dto';
import { EngQaService } from './eng-qa.service';

@ApiTags('Quality Assurance & Release Management (QA-REL)')
@ApiBearerAuth()
@UseGuards(DepartmentGuard)
@RequireDepartment('QA-REL')
@Controller('qa')
export class QaController {
  constructor(private readonly engQaService: EngQaService) {}

  @Get('catalog')
  @RequirePermissions('qa:read')
  @ApiOperation({
    summary:
      'Fetch QA relational reference catalog (ManagedSystems, GitRepositories, PullRequests, Users, ReleaseTrains)',
  })
  getCatalog() {
    return this.engQaService.getQaCatalog();
  }

  // ==========================================================================
  // RELEASE TRAINS
  // ==========================================================================

  @Get('releases')
  @RequirePermissions('qa:read')
  @ApiOperation({
    summary: 'List Release Trains with freeze tracker, target system, candidate SHA, and QA metrics',
  })
  listReleases() {
    return this.engQaService.listReleaseTrains();
  }

  @Post('releases')
  @RequirePermissions('qa:write')
  @AuditEntity('RELEASE_TRAIN')
  @ApiOperation({ summary: 'Create a new Release Train' })
  createRelease(
    @Body() dto: CreateReleaseTrainDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.engQaService.createReleaseTrain(dto, user);
  }

  @Patch('releases/:id')
  @RequirePermissions('qa:write')
  @AuditEntity('RELEASE_TRAIN')
  @ApiOperation({
    summary:
      'Update Release Train metadata, branch freeze toggle, or lifecycle status (PLANNED -> FROZEN -> TESTING -> READY_FOR_DEPLOY -> RELEASED)',
  })
  updateRelease(
    @Param('id') id: string,
    @Body() dto: UpdateReleaseTrainDto,
  ) {
    return this.engQaService.updateReleaseTrain(id, dto);
  }

  // ==========================================================================
  // AUTOMATED TEST SUITE RUNS
  // ==========================================================================

  @Get('test-runs')
  @RequirePermissions('qa:read')
  @ApiOperation({
    summary:
      'List automated E2E / integration test suite runs with pass/fail/skip/coverage telemetry',
  })
  listTestRuns(@Query() query: ListTestRunsQueryDto) {
    return this.engQaService.listTestRuns(query);
  }

  @Post('test-runs')
  @RequirePermissions('qa:write')
  @AuditEntity('TEST_SUITE_RUN')
  @ApiOperation({
    summary:
      'Trigger an automated test suite run against qa-rel/playwright-e2e-suite or target repository',
  })
  triggerTestRun(
    @Body() dto: TriggerTestRunDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.engQaService.triggerTestRun(dto, user);
  }

  // ==========================================================================
  // REGRESSION DEFECT TRIAGE
  // ==========================================================================

  @Get('defects')
  @RequirePermissions('qa:read')
  @ApiOperation({
    summary: 'List QA regression defects linked to Release Trains, PRs, and commit SHAs',
  })
  listDefects(@Query() query: ListDefectsQueryDto) {
    return this.engQaService.listDefects(query);
  }

  @Post('defects')
  @RequirePermissions('qa:write')
  @AuditEntity('QA_DEFECT')
  @ApiOperation({ summary: 'Log a new QA regression defect' })
  createDefect(
    @Body() dto: CreateQaDefectDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.engQaService.createDefect(dto, user);
  }

  @Patch('defects/:id')
  @RequirePermissions('qa:write')
  @AuditEntity('QA_DEFECT')
  @ApiOperation({
    summary: 'Update QA defect triage status, severity, blocker flag, PR link, or assignee',
  })
  updateDefect(
    @Param('id') id: string,
    @Body() dto: UpdateQaDefectDto,
  ) {
    return this.engQaService.updateDefect(id, dto);
  }

  // ==========================================================================
  // MANDATORY QA RELEASE SIGN-OFFS
  // ==========================================================================

  @Get('sign-offs')
  @RequirePermissions('qa:read')
  @ApiQuery({ name: 'releaseTrainId', required: false })
  @ApiOperation({
    summary: 'List mandatory QA Release Checklists & Sign-Off records',
  })
  listSignOffs(@Query('releaseTrainId') releaseTrainId?: string) {
    return this.engQaService.listSignOffs(releaseTrainId);
  }

  @Post('sign-offs')
  @RequirePermissions('qa:write')
  @AuditEntity('QA_SIGN_OFF')
  @ApiOperation({
    summary: 'Initialize a QA Release Sign-Off checklist for a Release Train',
  })
  createSignOff(@Body() dto: CreateQaSignOffDto) {
    return this.engQaService.createSignOff(dto);
  }

  @Patch('sign-offs/:id')
  @RequirePermissions('qa:write')
  @AuditEntity('QA_SIGN_OFF')
  @ApiOperation({
    summary: 'Save QA Release Sign-Off checklist items and decision notes',
  })
  updateSignOffChecklist(
    @Param('id') id: string,
    @Body() dto: UpdateQaSignOffChecklistDto,
  ) {
    return this.engQaService.updateSignOffChecklist(id, dto);
  }

  @Patch('sign-offs/:id/approve')
  @RequirePermissions('qa:signoff')
  @AuditEntity('QA_SIGN_OFF')
  @ApiOperation({
    summary:
      'Validate all mandatory checklist items checked === true, approve QaSignOff, and unlock ReleaseTrain READY_FOR_DEPLOY',
  })
  approveSignOff(
    @Param('id') id: string,
    @Body() dto: ApproveQaSignOffDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.engQaService.approveSignOff(id, dto, user);
  }
}
