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
import { VulnSeverity, VulnStatus } from '@prisma/client';
import {
  AuditAction,
  AuditEntity,
  AuthenticatedUser,
  CurrentUser,
  DepartmentGuard,
  RequireDepartment,
  RequirePermissions,
} from '../../core';
import {
  CreateSecCommentDto,
  CreateSecVulnerabilityDto,
  CreateSecurityGatePolicyDto,
  GenerateSecReportDto,
  RequestSecVulnExceptionDto,
  UpdateSecVulnerabilityDto,
  UpdateSecurityGatePolicyDto,
  UploadSecPocDto,
} from './dto/sec-infra.dto';
import { SecInfraService } from './sec-infra.service';

@ApiTags('CYBER-SEC Workspace')
@ApiBearerAuth()
@UseGuards(DepartmentGuard)
@RequireDepartment('CYBER-SEC')
@Controller('sec')
export class SecController {
  constructor(private readonly secInfraService: SecInfraService) {}

  @Get('overview')
  @RequirePermissions('vuln:read')
  @ApiOperation({
    summary:
      'Get CYBER-SEC CVSS v3.1 risk distribution, lifecycle telemetry, SLA breach countdowns, and per-repo vulnerability summary',
  })
  getOverview() {
    return this.secInfraService.getSecOverview();
  }

  @Get('catalog')
  @RequirePermissions('vuln:read')
  @ApiOperation({
    summary: 'List pentest projects, Git repositories, and assignable users for CYBER-SEC forms',
  })
  getCatalog() {
    return this.secInfraService.getSecCatalog();
  }

  @Post('cvss/calculate')
  @RequirePermissions('vuln:read')
  @ApiOperation({ summary: 'Calculate CVSS v3.1 base score and severity from vector string' })
  calculateCvss(@Body('vector') vector: string) {
    return this.secInfraService.calculateCvssVector(vector);
  }

  // ==========================================================================
  // VULNERABILITIES, POC EVIDENCE & VULN_EXCEPTION APPROVAL
  // ==========================================================================

  @Get('vulnerabilities')
  @RequirePermissions('vuln:read')
  @ApiQuery({ name: 'projectId', required: false })
  @ApiQuery({ name: 'repoId', required: false })
  @ApiQuery({ name: 'severity', required: false, enum: VulnSeverity })
  @ApiQuery({ name: 'status', required: false, enum: VulnStatus })
  @ApiQuery({ name: 'search', required: false })
  @ApiOperation({
    summary: 'List CYBER-SEC vulnerabilities with Git code bindings, PoCs, comments, and approval state',
  })
  listVulnerabilities(
    @Query('projectId') projectId?: string,
    @Query('repoId') repoId?: string,
    @Query('severity') severity?: VulnSeverity,
    @Query('status') status?: VulnStatus,
    @Query('search') search?: string,
  ) {
    return this.secInfraService.listSecVulnerabilities({
      projectId,
      repoId,
      severity,
      status,
      search,
    });
  }

  @Get('vulnerabilities/:id')
  @RequirePermissions('vuln:read')
  @ApiOperation({ summary: 'Get single vulnerability detail with PoC download URLs and comments' })
  getVulnerability(@Param('id') id: string) {
    return this.secInfraService.getSecVulnerabilityById(id);
  }

  @Post('vulnerabilities')
  @RequirePermissions('vuln:write')
  @AuditEntity('VULNERABILITY')
  @ApiOperation({
    summary:
      'Create a vulnerability tied to projectId, repoId, commitSha, and filePath with CVSS v3.1 & SLA auto-calculation',
  })
  createVulnerability(
    @Body() dto: CreateSecVulnerabilityDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.secInfraService.createSecVulnerability(dto, user);
  }

  @Patch('vulnerabilities/:id')
  @RequirePermissions('vuln:write')
  @AuditEntity('VULNERABILITY')
  @ApiOperation({
    summary:
      'Update vulnerability fields or lifecycle status (blocks RISK_ACCEPTED unless VULN_EXCEPTION is APPROVED)',
  })
  updateVulnerability(
    @Param('id') id: string,
    @Body() dto: UpdateSecVulnerabilityDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.secInfraService.updateSecVulnerability(id, dto, user);
  }

  @Post('vulnerabilities/:id/pocs')
  @RequirePermissions('vuln:write')
  @AuditEntity('VULNERABILITY')
  @AuditAction('SEC_VULN_POC_UPLOAD')
  @ApiOperation({
    summary: 'Upload PoC evidence to MinIO via StorageService.uploadBuffer and attach VulnerabilityPoc',
  })
  uploadPoc(
    @Param('id') id: string,
    @Body() dto: UploadSecPocDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.secInfraService.uploadSecPoc(id, dto, user);
  }

  @Post('vulnerabilities/:id/comments')
  @RequirePermissions('vuln:write')
  @AuditEntity('VULNERABILITY')
  @AuditAction('SEC_VULN_COMMENT_ADD')
  @ApiOperation({ summary: 'Add triage or remediation comment on a vulnerability' })
  addComment(
    @Param('id') id: string,
    @Body() dto: CreateSecCommentDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.secInfraService.addSecComment(id, dto, user);
  }

  @Post('vulnerabilities/:id/request-exception')
  @RequirePermissions('vuln:write')
  @AuditEntity('VULNERABILITY')
  @AuditAction('SEC_VULN_REQUEST_EXCEPTION')
  @ApiOperation({
    summary: 'Submit polymorphic VULN_EXCEPTION request via ApprovalEngineService',
  })
  requestException(
    @Param('id') id: string,
    @Body() dto: RequestSecVulnExceptionDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.secInfraService.requestSecVulnException(id, dto, user);
  }

  // ==========================================================================
  // CI/CD SECURITY GATES & LIVE SEMGREP RULES
  // ==========================================================================

  @Get('security-gates')
  @RequirePermissions('vuln:read')
  @ApiOperation({
    summary:
      'List SecurityGatePolicy rules, live Semgrep YAML rules from cyber-sec/semgrep-security-rules, and repo gate evaluations',
  })
  listSecurityGates() {
    return this.secInfraService.listSecurityGates();
  }

  @Get('security-gates/evaluate')
  @RequirePermissions('vuln:read')
  @ApiQuery({ name: 'repo', required: true, description: 'Repo ID, name, or fullName' })
  @ApiOperation({
    summary: 'Evaluate whether a repository passes or fails active Critical/High CI/CD Security Gates',
  })
  evaluateSecurityGate(@Query('repo') repo: string) {
    return this.secInfraService.evaluateSecurityGateForRepo(repo);
  }

  @Post('security-gates')
  @RequirePermissions('vuln:write')
  @AuditEntity('SECURITY_GATE_POLICY')
  @ApiOperation({ summary: 'Create a CI/CD SecurityGatePolicy rule' })
  createSecurityGate(
    @Body() dto: CreateSecurityGatePolicyDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.secInfraService.createSecurityGatePolicy(dto, user);
  }

  @Patch('security-gates/:id')
  @RequirePermissions('vuln:write')
  @AuditEntity('SECURITY_GATE_POLICY')
  @ApiOperation({ summary: 'Update or toggle a CI/CD SecurityGatePolicy rule' })
  updateSecurityGate(
    @Param('id') id: string,
    @Body() dto: UpdateSecurityGatePolicyDto,
  ) {
    return this.secInfraService.updateSecurityGatePolicy(id, dto);
  }

  // ==========================================================================
  // SECURITY ASSESSMENT REPORTS -> CORPORATE DMS (/security-assessments)
  // ==========================================================================

  @Get('reports')
  @RequirePermissions('vuln:read')
  @ApiOperation({
    summary: 'List Security Assessment Reports exported to Corporate DMS (/security-assessments)',
  })
  listReports() {
    return this.secInfraService.listSecReports();
  }

  @Get('reports/preview')
  @RequirePermissions('vuln:read')
  @ApiQuery({ name: 'projectId', required: false })
  @ApiQuery({ name: 'repoId', required: false })
  @ApiQuery({ name: 'title', required: false })
  @ApiOperation({
    summary: 'Render live Markdown Security Assessment Report preview before pushing to DMS',
  })
  previewReport(
    @CurrentUser() user: AuthenticatedUser,
    @Query('projectId') projectId?: string,
    @Query('repoId') repoId?: string,
    @Query('title') title?: string,
  ) {
    return this.secInfraService.previewSecReport({ projectId, repoId, title }, user);
  }

  @Post('reports/generate')
  @RequirePermissions('vuln:export')
  @AuditEntity('DOCUMENT')
  @AuditAction('SEC_REPORT_EXPORT_TO_DMS')
  @ApiOperation({
    summary:
      'Generate formal Security Assessment Report, upload v1.0+ to MinIO, and publish DmsDocument + DmsDocumentVersion into /security-assessments',
  })
  generateReport(
    @Body() dto: GenerateSecReportDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.secInfraService.generateSecReport(dto ?? {}, user);
  }
}
