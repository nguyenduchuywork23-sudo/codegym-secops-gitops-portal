import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  AuditEntity,
  AuthenticatedUser,
  CurrentUser,
  DepartmentGuard,
  PermissionsGuard,
  RequireDepartment,
  RequirePermissions,
  ResourceAclGuard,
} from '../../core';
import { UpdateFolderDto, UpdateDocumentDto } from '../dms/dto/dms.dto';
import { DmsService } from '../dms/dms.service';
import {
  CreateRequisitionDto,
  ListPeopleOffersQueryDto,
  ListRequisitionsQueryDto,
  PeopleCreateCandidateDto,
  PeopleCreateDmsDocDto,
  PeopleCreateDmsFolderDto,
  PeopleCreateJobDto,
  PeopleCreateOfferDto,
  PeopleGrantDmsAclDto,
  PeopleListCandidatesQueryDto,
  PeopleListDmsDocsQueryDto,
  PeopleOnboardCandidateDto,
  PeoplePublishDmsDocDto,
  PeopleScheduleInterviewDto,
  PeopleSubmitScorecardDto,
  PeopleUpdateStageDto,
  PeopleUploadDmsVersionDto,
  PublishRequisitionJobDto,
  SyncHandbookDto,
  UpdateRequisitionDto,
} from './dto/people.dto';
import { PeopleService } from './people.service';

@ApiTags('People Operations (PEOPLE-OPS)')
@ApiBearerAuth()
@Controller('people')
@UseGuards(DepartmentGuard, PermissionsGuard, ResourceAclGuard)
@RequireDepartment('PEOPLE-OPS')
export class PeopleController {
  constructor(
    private readonly peopleService: PeopleService,
    private readonly dmsService: DmsService,
  ) {}

  // ==========================================================================
  // 0. DIRECTORY & REFERENCE LOOKUPS
  // ==========================================================================

  @Get('reference')
  @RequirePermissions('ats:read')
  @ApiOperation({ summary: 'List departments, RBAC roles, and active users for PEOPLE-OPS forms' })
  getReferenceData() {
    return this.peopleService.getReferenceData();
  }

  // ==========================================================================
  // 1. HEADCOUNT REQUISITIONS (/ws/people/requisitions)
  // ==========================================================================

  @Get('requisitions')
  @RequirePermissions('ats:read')
  @ApiOperation({ summary: 'List department headcount requisitions and budget KPIs' })
  listRequisitions(@Query() query: ListRequisitionsQueryDto) {
    return this.peopleService.listRequisitions(query);
  }

  @Post('requisitions')
  @RequirePermissions('ats:write')
  @AuditEntity('JOB_REQUISITION')
  @ApiOperation({ summary: 'Create a new department headcount requisition' })
  createRequisition(
    @Body() dto: CreateRequisitionDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.peopleService.createRequisition(dto, user);
  }

  @Patch('requisitions/:id')
  @RequirePermissions('ats:write')
  @AuditEntity('JOB_REQUISITION')
  @ApiOperation({ summary: 'Update headcount requisition or transition status' })
  updateRequisition(
    @Param('id') id: string,
    @Body() dto: UpdateRequisitionDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.peopleService.updateRequisition(id, dto, user);
  }

  @Post('requisitions/:id/approve')
  @RequirePermissions('ats:manage')
  @AuditEntity('JOB_REQUISITION')
  @ApiOperation({ summary: 'Approve an open headcount requisition' })
  approveRequisition(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.peopleService.approveRequisition(id, user);
  }

  @Post('requisitions/:id/publish-job')
  @RequirePermissions('ats:manage')
  @AuditEntity('ATS_JOB')
  @ApiOperation({ summary: '1-click publish an ATS Job Opening from an approved requisition' })
  publishJobFromRequisition(
    @Param('id') id: string,
    @Body() dto: PublishRequisitionJobDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.peopleService.publishJobFromRequisition(id, dto, user);
  }

  // ==========================================================================
  // 2. CANDIDATE KANBAN & ATS PIPELINE (/ws/people/ats)
  // ==========================================================================

  @Get('ats/jobs')
  @RequirePermissions('ats:read')
  @ApiOperation({ summary: 'List ATS Job Openings with candidate counts' })
  listAtsJobs() {
    return this.peopleService.listAtsJobs();
  }

  @Post('ats/jobs')
  @RequirePermissions('ats:manage')
  @AuditEntity('ATS_JOB')
  @ApiOperation({ summary: 'Create a new ATS Job Opening' })
  createAtsJob(
    @Body() dto: PeopleCreateJobDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.peopleService.createAtsJob(dto, user);
  }

  @Get('ats/candidates')
  @RequirePermissions('ats:read')
  @ApiOperation({ summary: 'List candidates across the 7-stage Kanban pipeline' })
  listCandidates(@Query() query: PeopleListCandidatesQueryDto) {
    return this.peopleService.listCandidates(query);
  }

  @Post('ats/candidates')
  @RequirePermissions('ats:write')
  @AuditEntity('CANDIDATE')
  @ApiOperation({ summary: 'Add a candidate to an ATS Job Opening' })
  createCandidate(
    @Body() dto: PeopleCreateCandidateDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.peopleService.createCandidate(dto, user);
  }

  @Get('ats/candidates/:id')
  @RequirePermissions('ats:read')
  @ApiOperation({ summary: 'Get candidate full profile, interviews, scorecards, and offers' })
  getCandidateById(@Param('id') id: string) {
    return this.peopleService.getCandidateById(id);
  }

  @Patch('ats/candidates/:id/stage')
  @RequirePermissions('ats:write')
  @AuditEntity('CANDIDATE')
  @ApiOperation({
    summary:
      'Move candidate stage (APPLIED -> SCREENING -> INTERVIEW -> OFFER_PENDING -> OFFERED -> HIRED | REJECTED)',
  })
  updateCandidateStage(
    @Param('id') id: string,
    @Body() dto: PeopleUpdateStageDto,
  ) {
    return this.peopleService.updateCandidateStage(id, dto);
  }

  @Get('ats/candidates/:id/interviews')
  @RequirePermissions('ats:read')
  @ApiOperation({ summary: 'List interviews for a candidate' })
  listCandidateInterviews(@Param('id') id: string) {
    return this.peopleService.listCandidateInterviews(id);
  }

  @Post('ats/candidates/:id/interviews')
  @RequirePermissions('ats:write')
  @AuditEntity('INTERVIEW')
  @ApiOperation({ summary: 'Schedule interview with Google Calendar sync' })
  scheduleInterview(
    @Param('id') id: string,
    @Body() dto: PeopleScheduleInterviewDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.peopleService.scheduleInterview(id, dto, user);
  }

  @Get('ats/candidates/:id/scorecards')
  @RequirePermissions('ats:read')
  @ApiOperation({ summary: 'List scorecards submitted for a candidate' })
  listCandidateScorecards(@Param('id') id: string) {
    return this.peopleService.listCandidateScorecards(id);
  }

  @Post('ats/interviews/:interviewId/scorecards')
  @RequirePermissions('ats:write')
  @AuditEntity('SCORECARD')
  @ApiOperation({ summary: 'Submit structured 1-5 interview scorecard' })
  submitScorecard(
    @Param('interviewId') interviewId: string,
    @Body() dto: PeopleSubmitScorecardDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.peopleService.submitScorecard(interviewId, dto, user);
  }

  @Get('ats/offers')
  @RequirePermissions('ats:read')
  @ApiOperation({ summary: 'List compensation offers and polymorphic approval states' })
  listOffers(@Query() query: ListPeopleOffersQueryDto) {
    return this.peopleService.listOffers(query);
  }

  @Post('ats/candidates/:id/offers')
  @RequirePermissions('ats:write')
  @AuditEntity('OFFER')
  @ApiOperation({
    summary: 'Create compensation offer and trigger polymorphic OFFER ApprovalRequest',
  })
  createOffer(
    @Param('id') id: string,
    @Body() dto: PeopleCreateOfferDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.peopleService.createOffer(id, dto, user);
  }

  // ==========================================================================
  // 3. ATOMIC EMPLOYEE ONBOARDING (/ws/people/onboarding)
  // ==========================================================================

  @Get('onboarding')
  @RequirePermissions('ats:read')
  @ApiOperation({
    summary: 'List candidates with approved offers ready for onboarding and onboarded employees',
  })
  getOnboardingOverview() {
    return this.peopleService.getOnboardingOverview();
  }

  @Post('onboarding/:candidateId')
  @RequirePermissions('ats:onboard')
  @AuditEntity('CANDIDATE_ONBOARDING')
  @ApiOperation({
    summary:
      'Execute atomic onboarding: User + Role + DepartmentMember + Gitea Org access + DMS CV/NDA archive',
  })
  onboardCandidate(
    @Param('candidateId') candidateId: string,
    @Body() dto: PeopleOnboardCandidateDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.peopleService.onboardCandidate(candidateId, dto, user);
  }

  // ==========================================================================
  // 4. CORPORATE DMS & EMPLOYEE HANDBOOK SYNC (/ws/people/dms)
  // ==========================================================================

  @Get('dms/folders')
  @RequirePermissions('dms:read')
  @ApiOperation({ summary: 'List hierarchical Corporate DMS folder tree' })
  listDmsFolders() {
    return this.peopleService.listDmsFolders();
  }

  @Post('dms/folders')
  @RequirePermissions('dms:write')
  @AuditEntity('FOLDER')
  @ApiOperation({ summary: 'Create a Corporate DMS folder' })
  createDmsFolder(
    @Body() dto: PeopleCreateDmsFolderDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.peopleService.createDmsFolder(dto, user);
  }

  @Patch('dms/folders/:id')
  @RequirePermissions('dms:write')
  @AuditEntity('FOLDER')
  @ApiOperation({ summary: 'Update a Corporate DMS folder' })
  updateDmsFolder(@Param('id') id: string, @Body() dto: UpdateFolderDto) {
    return this.dmsService.updateFolder(id, dto);
  }

  @Delete('dms/folders/:id')
  @RequirePermissions('dms:write')
  @AuditEntity('FOLDER')
  @ApiOperation({ summary: 'Soft-delete a non-system Corporate DMS folder' })
  deleteDmsFolder(@Param('id') id: string) {
    return this.dmsService.deleteFolder(id);
  }

  @Get('dms/documents')
  @RequirePermissions('dms:read')
  @ApiOperation({ summary: 'List Corporate DMS documents with version & Git sync metadata' })
  listDmsDocuments(
    @Query() query: PeopleListDmsDocsQueryDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.peopleService.listDmsDocuments(query, user);
  }

  @Post('dms/documents')
  @RequirePermissions('dms:write')
  @AuditEntity('DOCUMENT')
  @ApiOperation({ summary: 'Create a new Corporate DMS document (v1.0) stored in MinIO' })
  createDmsDocument(
    @Body() dto: PeopleCreateDmsDocDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.peopleService.createDmsDocument(dto, user);
  }

  @Get('dms/documents/:id')
  @RequirePermissions('dms:read')
  @ApiOperation({ summary: 'Get Corporate DMS document detail, version history, and ACLs' })
  getDmsDocumentById(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.peopleService.getDmsDocumentById(id, user);
  }

  @Patch('dms/documents/:id')
  @RequirePermissions('dms:write')
  @AuditEntity('DOCUMENT')
  @ApiOperation({ summary: 'Update Corporate DMS document metadata' })
  updateDmsDocument(@Param('id') id: string, @Body() dto: UpdateDocumentDto) {
    return this.dmsService.updateDocument(id, dto);
  }

  @Delete('dms/documents/:id')
  @RequirePermissions('dms:manage')
  @AuditEntity('DOCUMENT')
  @ApiOperation({ summary: 'Soft-delete a Corporate DMS document' })
  deleteDmsDocument(@Param('id') id: string) {
    return this.dmsService.deleteDocument(id);
  }

  @Post('dms/documents/:id/versions')
  @RequirePermissions('dms:write')
  @AuditEntity('DOCUMENT')
  @ApiOperation({ summary: 'Upload a new document version (v2.0, v3.0...) into MinIO' })
  uploadDmsVersion(
    @Param('id') id: string,
    @Body() dto: PeopleUploadDmsVersionDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.peopleService.uploadDmsVersion(id, dto, user);
  }

  @Get('dms/documents/:id/versions/:versionNumber/download')
  @RequirePermissions('dms:read')
  @ApiOperation({ summary: 'Get presigned MinIO download URL and Markdown preview for a version' })
  getDmsVersionDownload(
    @Param('id') id: string,
    @Param('versionNumber', ParseIntPipe) versionNumber: number,
  ) {
    return this.peopleService.getDmsVersionDownload(id, versionNumber);
  }

  @Post('dms/documents/:id/publish')
  @RequirePermissions('dms:publish')
  @AuditEntity('DOCUMENT')
  @ApiOperation({
    summary: 'Submit document version to Polymorphic Approval Engine (DOCUMENT workflow)',
  })
  publishDmsDocument(
    @Param('id') id: string,
    @Body() dto: PeoplePublishDmsDocDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.peopleService.publishDmsDocument(id, dto, user);
  }

  @Get('dms/documents/:id/acls')
  @RequirePermissions('dms:read')
  @ApiOperation({ summary: 'List per-document ResourceAcl entries' })
  listDmsDocumentAcls(@Param('id') id: string) {
    return this.peopleService.listDmsDocumentAcls(id);
  }

  @Post('dms/documents/:id/acls')
  @RequirePermissions('dms:write')
  @AuditEntity('DOCUMENT_ACL')
  @ApiOperation({ summary: 'Grant per-document ResourceAcl access to a user' })
  grantDmsDocumentAcl(
    @Param('id') id: string,
    @Body() dto: PeopleGrantDmsAclDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.peopleService.grantDmsDocumentAcl(id, dto, user);
  }

  @Delete('dms/documents/:id/acls/:targetUserId')
  @RequirePermissions('dms:write')
  @AuditEntity('DOCUMENT_ACL')
  @ApiOperation({ summary: 'Revoke per-document ResourceAcl access from a user' })
  revokeDmsDocumentAcl(
    @Param('id') id: string,
    @Param('targetUserId') targetUserId: string,
  ) {
    return this.peopleService.revokeDmsDocumentAcl(id, targetUserId);
  }

  @Post('dms/sync-handbook')
  @RequirePermissions('dms:write')
  @AuditEntity('DOCUMENT')
  @ApiOperation({
    summary:
      'Sync Employee Handbook (README.md + chapters/01-security-and-acceptable-use.md) from Gitea people-ops/employee-handbook into DOC-POL-2026-001',
  })
  syncEmployeeHandbook(
    @Body() dto: SyncHandbookDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.peopleService.syncEmployeeHandbookFromGitea(dto, user);
  }
}
