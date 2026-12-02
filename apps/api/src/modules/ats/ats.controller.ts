import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  AuditAction,
  AuditEntity,
  CurrentUser,
  RequirePermissions,
} from '../../core/common/decorators';
import { AuthenticatedUser } from '../../core/common/types/authenticated-user.interface';
import { AtsService } from './ats.service';
import {
  CreateCandidateDto,
  CreateInterviewDto,
  CreateJobDto,
  CreateOfferDto,
  CreateScorecardDto,
  ListCandidatesQueryDto,
  ListJobsQueryDto,
  ListOffersQueryDto,
  OnboardCandidateDto,
  UpdateCandidateDto,
  UpdateCandidateStageDto,
  UpdateJobDto,
} from './dto/ats.dto';

@ApiTags('ATS & Candidate Onboarding')
@ApiBearerAuth()
@Controller('ats')
export class AtsController {
  constructor(private readonly atsService: AtsService) {}

  // ============================================================================
  // JOB OPENINGS
  // ============================================================================

  @Get('jobs')
  @RequirePermissions('ats:read')
  @ApiOperation({ summary: 'List job openings with candidate counts grouped by pipeline stage' })
  listJobs(@Query() query: ListJobsQueryDto) {
    return this.atsService.listJobs(query);
  }

  @Post('jobs')
  @RequirePermissions('ats:manage')
  @AuditEntity('JOB')
  @ApiOperation({ summary: 'Create a new job opening (auto-generates requisition code if omitted)' })
  createJob(@Body() dto: CreateJobDto, @CurrentUser() user: AuthenticatedUser) {
    return this.atsService.createJob(dto, user);
  }

  @Get('jobs/:id')
  @RequirePermissions('ats:read')
  @ApiOperation({ summary: 'Retrieve job opening details with candidates and stage breakdown' })
  getJob(@Param('id') id: string) {
    return this.atsService.getJobById(id);
  }

  @Patch('jobs/:id')
  @RequirePermissions('ats:manage')
  @AuditEntity('JOB')
  @ApiOperation({ summary: 'Update a job opening' })
  updateJob(@Param('id') id: string, @Body() dto: UpdateJobDto) {
    return this.atsService.updateJob(id, dto);
  }

  @Delete('jobs/:id')
  @RequirePermissions('ats:manage')
  @AuditEntity('JOB')
  @ApiOperation({ summary: 'Soft-delete and close a job opening' })
  deleteJob(@Param('id') id: string) {
    return this.atsService.deleteJob(id);
  }

  // ============================================================================
  // CANDIDATES & KANBAN PIPELINE
  // ============================================================================

  @Get('candidates')
  @RequirePermissions('ats:read')
  @ApiOperation({ summary: 'List candidates with optional jobId, Kanban stage, and search filters' })
  listCandidates(@Query() query: ListCandidatesQueryDto) {
    return this.atsService.listCandidates(query);
  }

  @Post('candidates')
  @RequirePermissions('ats:write')
  @AuditEntity('CANDIDATE')
  @ApiOperation({
    summary: 'Create a candidate profile with optional inline CV/NDA upload via StorageService',
  })
  createCandidate(@Body() dto: CreateCandidateDto, @CurrentUser() user: AuthenticatedUser) {
    return this.atsService.createCandidate(dto, user);
  }

  @Get('candidates/:id')
  @RequirePermissions('ats:read')
  @ApiOperation({
    summary: 'Retrieve full candidate profile including interviews, scorecards, offers, and files',
  })
  getCandidate(@Param('id') id: string) {
    return this.atsService.getCandidateById(id);
  }

  @Patch('candidates/:id')
  @RequirePermissions('ats:write')
  @AuditEntity('CANDIDATE')
  @ApiOperation({ summary: 'Update candidate profile details, files, or Kanban stage' })
  updateCandidate(
    @Param('id') id: string,
    @Body() dto: UpdateCandidateDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.atsService.updateCandidate(id, dto, user);
  }

  @Patch('candidates/:id/stage')
  @RequirePermissions('ats:write')
  @AuditEntity('CANDIDATE')
  @AuditAction('ATS_CANDIDATE_STAGE_MOVE')
  @ApiOperation({ summary: 'Move candidate across Kanban pipeline stages and update stageOrder' })
  updateCandidateStage(@Param('id') id: string, @Body() dto: UpdateCandidateStageDto) {
    return this.atsService.updateCandidateStage(id, dto);
  }

  // ============================================================================
  // INTERVIEWS, GOOGLE CALENDAR SYNC & SCORECARDS
  // ============================================================================

  @Post('candidates/:id/interviews')
  @RequirePermissions('ats:write')
  @AuditEntity('INTERVIEW')
  @ApiOperation({
    summary: 'Schedule an interview with Google Calendar sync (or deterministic mock fallback)',
  })
  scheduleInterview(
    @Param('id') candidateId: string,
    @Body() dto: CreateInterviewDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.atsService.scheduleInterview(candidateId, dto, user);
  }

  @Get('candidates/:id/interviews')
  @RequirePermissions('ats:read')
  @ApiOperation({ summary: 'List scheduled and completed interviews for a candidate' })
  listCandidateInterviews(@Param('id') candidateId: string) {
    return this.atsService.listCandidateInterviews(candidateId);
  }

  @Post('interviews/:interviewId/scorecards')
  @RequirePermissions('ats:write')
  @AuditEntity('SCORECARD')
  @ApiOperation({
    summary: 'Submit or update a 1-5 interview evaluation scorecard and hire recommendation',
  })
  submitScorecard(
    @Param('interviewId') interviewId: string,
    @Body() dto: CreateScorecardDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.atsService.submitScorecard(interviewId, dto, user);
  }

  @Get('candidates/:id/scorecards')
  @RequirePermissions('ats:read')
  @ApiOperation({ summary: 'List evaluation scorecards submitted for a candidate' })
  listCandidateScorecards(@Param('id') candidateId: string) {
    return this.atsService.listCandidateScorecards(candidateId);
  }

  // ============================================================================
  // OFFERS & ONBOARDING CROSS-MODULE TRIGGERS
  // ============================================================================

  @Post('candidates/:id/offers')
  @RequirePermissions('ats:write')
  @AuditEntity('OFFER')
  @AuditAction('ATS_OFFER_CREATE')
  @ApiOperation({
    summary: 'Create a candidate offer and submit OFFER workflow to Polymorphic Approval Engine',
  })
  createOffer(
    @Param('id') candidateId: string,
    @Body() dto: CreateOfferDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.atsService.createOffer(candidateId, dto, user);
  }

  @Get('offers')
  @RequirePermissions('ats:read')
  @ApiOperation({ summary: 'List candidate offers with approval status' })
  listOffers(@Query() query: ListOffersQueryDto) {
    return this.atsService.listOffers(query);
  }

  @Post('candidates/:id/onboard')
  @RequirePermissions('ats:onboard')
  @AuditEntity('CANDIDATE')
  @AuditAction('ATS_CANDIDATE_ONBOARD')
  @ApiOperation({
    summary:
      'Onboard an approved candidate: create internal IAM User, assign RBAC Role, and archive CV + NDA in DMS',
  })
  onboardCandidate(
    @Param('id') candidateId: string,
    @Body() dto: OnboardCandidateDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.atsService.onboardCandidate(candidateId, dto, user);
  }
}
