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
import {
  ApiBearerAuth,
  ApiOperation,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import { AccessLevel, VulnSeverity, VulnStatus } from '@prisma/client';
import {
  AuditAction,
  AuditEntity,
  AuthenticatedUser,
  CheckResourceAcl,
  CurrentUser,
  RequirePermissions,
} from '../../core';
import {
  CalculateCvssDto,
  CreateVulnCommentDto,
  CreateVulnerabilityDto,
  CreateVulnPocDto,
  CreateVulnProjectDto,
  ExportVulnReportDto,
  RequestVulnExceptionDto,
  UpdateVulnerabilityDto,
  UpdateVulnProjectDto,
  UpsertProjectMemberDto,
} from './dto/vuln.dto';
import { VulnService } from './vuln.service';

@ApiTags('Vulnerability Tracker')
@ApiBearerAuth()
@Controller('vulns')
export class VulnController {
  constructor(private readonly vulnService: VulnService) {}

  // ==========================================================================
  // CVSS v3.1 CALCULATOR HELPER
  // ==========================================================================

  @Post('cvss/calculate')
  @RequirePermissions('vuln:read')
  @ApiOperation({ summary: 'Calculate CVSS v3.1 base score and severity from vector string' })
  calculateCvss(@Body() dto: CalculateCvssDto) {
    return this.vulnService.calculateCvss(dto);
  }

  // ==========================================================================
  // PENTEST PROJECTS & STRICT MEMBER ISOLATION (DECLARED BEFORE :vulnId)
  // ==========================================================================

  @Get('projects')
  @RequirePermissions('vuln:read')
  @ApiOperation({
    summary: 'List pentest projects visible to the caller (strictly ACL-isolated for non-ADMINs)',
  })
  listProjects(@CurrentUser() user: AuthenticatedUser) {
    return this.vulnService.listProjects(user);
  }

  @Post('projects')
  @RequirePermissions('vuln:manage')
  @AuditEntity('PROJECT')
  @ApiOperation({
    summary: 'Create a pentest project, assign LEAD member, and provision PROJECT ADMIN ACL',
  })
  createProject(
    @Body() dto: CreateVulnProjectDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.vulnService.createProject(dto, user);
  }

  @Get('projects/:id')
  @RequirePermissions('vuln:read')
  @CheckResourceAcl({ resourceType: 'PROJECT', param: 'id', minLevel: AccessLevel.READ })
  @ApiOperation({
    summary: 'Get pentest project details, members, severity/status counts, and vulnerabilities',
  })
  getProject(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.vulnService.getProjectById(id, user);
  }

  @Patch('projects/:id')
  @RequirePermissions('vuln:manage')
  @CheckResourceAcl({ resourceType: 'PROJECT', param: 'id', minLevel: AccessLevel.ADMIN })
  @AuditEntity('PROJECT')
  @ApiOperation({ summary: 'Update pentest project metadata, status, scope, or lead' })
  updateProject(
    @Param('id') id: string,
    @Body() dto: UpdateVulnProjectDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.vulnService.updateProject(id, dto, user);
  }

  @Delete('projects/:id')
  @RequirePermissions('vuln:manage')
  @CheckResourceAcl({ resourceType: 'PROJECT', param: 'id', minLevel: AccessLevel.ADMIN })
  @AuditEntity('PROJECT')
  @ApiOperation({ summary: 'Soft-delete a pentest project and revoke its PROJECT ACLs' })
  deleteProject(@Param('id') id: string) {
    return this.vulnService.deleteProject(id);
  }

  @Post('projects/:id/members')
  @RequirePermissions('vuln:manage')
  @CheckResourceAcl({ resourceType: 'PROJECT', param: 'id', minLevel: AccessLevel.ADMIN })
  @AuditEntity('PROJECT')
  @AuditAction('PROJECT_MEMBER_UPSERT')
  @ApiOperation({
    summary: 'Add or update a project member and sync ResourceAcl (LEAD->ADMIN, PENTESTER->WRITE, DEV/VIEWER->READ)',
  })
  upsertProjectMember(
    @Param('id') id: string,
    @Body() dto: UpsertProjectMemberDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.vulnService.upsertProjectMember(id, dto, user);
  }

  @Delete('projects/:id/members/:memberUserId')
  @RequirePermissions('vuln:manage')
  @CheckResourceAcl({ resourceType: 'PROJECT', param: 'id', minLevel: AccessLevel.ADMIN })
  @AuditEntity('PROJECT')
  @AuditAction('PROJECT_MEMBER_REMOVE')
  @ApiOperation({ summary: 'Remove a project member and revoke their PROJECT ResourceAcl' })
  removeProjectMember(
    @Param('id') id: string,
    @Param('memberUserId') memberUserId: string,
  ) {
    return this.vulnService.removeProjectMember(id, memberUserId);
  }

  @Get('projects/:id/vulnerabilities')
  @RequirePermissions('vuln:read')
  @CheckResourceAcl({ resourceType: 'PROJECT', param: 'id', minLevel: AccessLevel.READ })
  @ApiQuery({ name: 'severity', required: false, enum: VulnSeverity })
  @ApiQuery({ name: 'status', required: false, enum: VulnStatus })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'assignedToId', required: false })
  @ApiOperation({ summary: 'List vulnerabilities within an authorized pentest project' })
  listProjectVulnerabilities(
    @Param('id') id: string,
    @Query('severity') severity?: VulnSeverity,
    @Query('status') status?: VulnStatus,
    @Query('search') search?: string,
    @Query('assignedToId') assignedToId?: string,
  ) {
    return this.vulnService.listProjectVulnerabilities(id, {
      severity,
      status,
      search,
      assignedToId,
    });
  }

  @Post('projects/:id/vulnerabilities')
  @RequirePermissions('vuln:write')
  @CheckResourceAcl({ resourceType: 'PROJECT', param: 'id', minLevel: AccessLevel.WRITE })
  @AuditEntity('VULNERABILITY')
  @ApiOperation({
    summary: 'Log a new vulnerability with automated CVSS v3.1 base score & SLA deadline computation',
  })
  createVulnerability(
    @Param('id') id: string,
    @Body() dto: CreateVulnerabilityDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.vulnService.createVulnerability(id, dto, user);
  }

  @Post('projects/:id/export-report')
  @RequirePermissions('vuln:export')
  @CheckResourceAcl({ resourceType: 'PROJECT', param: 'id', minLevel: AccessLevel.WRITE })
  @AuditEntity('PROJECT')
  @AuditAction('VULN_REPORT_EXPORT_TO_DMS')
  @ApiOperation({
    summary: 'Generate Executive & Technical Markdown Pentest Report and push versioned official document (v1.0, v2.0...) into DMS',
  })
  exportProjectReport(
    @Param('id') id: string,
    @Body() dto: ExportVulnReportDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.vulnService.exportExecutiveReportToDms(id, dto ?? {}, user);
  }

  // ==========================================================================
  // INDIVIDUAL VULNERABILITY LIFECYCLE, POCS, COMMENTS & RISK EXCEPTION
  // ==========================================================================

  @Get(':vulnId')
  @RequirePermissions('vuln:read')
  @ApiOperation({
    summary: 'Get vulnerability details, PoCs, comments, and approval state (enforces PROJECT ACL)',
  })
  getVulnerability(
    @Param('vulnId') vulnId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.vulnService.getVulnerabilityById(vulnId, user);
  }

  @Patch(':vulnId')
  @RequirePermissions('vuln:write')
  @AuditEntity('VULNERABILITY')
  @ApiOperation({
    summary: 'Update vulnerability fields or lifecycle status (blocks RISK_ACCEPTED unless VULN_EXCEPTION is APPROVED)',
  })
  updateVulnerability(
    @Param('vulnId') vulnId: string,
    @Body() dto: UpdateVulnerabilityDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.vulnService.updateVulnerability(vulnId, dto, user);
  }

  @Post(':vulnId/request-exception')
  @RequirePermissions('vuln:write')
  @AuditEntity('VULNERABILITY')
  @AuditAction('VULN_REQUEST_RISK_EXCEPTION')
  @ApiOperation({
    summary: 'Submit a VULN_EXCEPTION request to the Polymorphic Approval Engine to accept risk',
  })
  requestRiskException(
    @Param('vulnId') vulnId: string,
    @Body() dto: RequestVulnExceptionDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.vulnService.requestRiskException(vulnId, dto, user);
  }

  @Get(':vulnId/pocs')
  @RequirePermissions('vuln:read')
  @ApiOperation({ summary: 'List PoC evidence files with MinIO presigned download URLs' })
  listPocs(
    @Param('vulnId') vulnId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.vulnService.listPocs(vulnId, user);
  }

  @Post(':vulnId/pocs')
  @RequirePermissions('vuln:write')
  @AuditEntity('VULNERABILITY')
  @AuditAction('VULN_POC_ATTACH')
  @ApiOperation({
    summary: 'Attach a Proof-of-Concept file via inline base64 upload or presigned StoredFile ID',
  })
  addPoc(
    @Param('vulnId') vulnId: string,
    @Body() dto: CreateVulnPocDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.vulnService.addPoc(vulnId, dto, user);
  }

  @Get(':vulnId/comments')
  @RequirePermissions('vuln:read')
  @ApiOperation({ summary: 'List remediation & triage comments on a vulnerability' })
  listComments(
    @Param('vulnId') vulnId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.vulnService.listComments(vulnId, user);
  }

  @Post(':vulnId/comments')
  @RequirePermissions('vuln:write')
  @AuditEntity('VULNERABILITY')
  @AuditAction('VULN_COMMENT_ADD')
  @ApiOperation({ summary: 'Add a triage or remediation comment on a vulnerability' })
  addComment(
    @Param('vulnId') vulnId: string,
    @Body() dto: CreateVulnCommentDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.vulnService.addComment(vulnId, dto, user);
  }
}
