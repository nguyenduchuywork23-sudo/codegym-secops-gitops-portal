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
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AccessLevel } from '@prisma/client';
import {
  AuditAction,
  AuditEntity,
  CheckResourceAcl,
  CurrentUser,
  RequirePermissions,
  AuthenticatedUser,
} from '../../core';
import { DmsService } from './dms.service';
import {
  CreateDocumentDto,
  CreateDocumentVersionDto,
  CreateFolderDto,
  GrantDocumentAclDto,
  ListDocumentsQueryDto,
  PublishDocumentDto,
  UpdateDocumentDto,
  UpdateFolderDto,
} from './dto/dms.dto';

@ApiTags('DMS - Document Management System')
@ApiBearerAuth()
@Controller('dms')
export class DmsController {
  constructor(private readonly dmsService: DmsService) {}

  // ==========================================================================
  // 1. FOLDER TREE CRUD
  // ==========================================================================

  @Get('folders')
  @RequirePermissions('dms:read')
  @ApiOperation({ summary: 'List hierarchical DMS folder tree and flat folder array' })
  listFolders() {
    return this.dmsService.listFolders();
  }

  @Post('folders')
  @RequirePermissions('dms:write')
  @AuditEntity('FOLDER')
  @ApiOperation({ summary: 'Create a DMS folder and grant creator ADMIN ResourceAcl' })
  createFolder(
    @Body() dto: CreateFolderDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.dmsService.createFolder(dto, user);
  }

  @Patch('folders/:id')
  @RequirePermissions('dms:write')
  @AuditEntity('FOLDER')
  @ApiOperation({ summary: 'Rename or move a DMS folder and update materialized paths' })
  updateFolder(@Param('id') id: string, @Body() dto: UpdateFolderDto) {
    return this.dmsService.updateFolder(id, dto);
  }

  @Delete('folders/:id')
  @RequirePermissions('dms:write')
  @AuditEntity('FOLDER')
  @ApiOperation({ summary: 'Soft-delete a non-system DMS folder and its subfolders' })
  deleteFolder(@Param('id') id: string) {
    return this.dmsService.deleteFolder(id);
  }

  // ==========================================================================
  // 2. SHAREABLE USER DIRECTORY (FOR PER-DOCUMENT ACL MODAL)
  // ==========================================================================

  @Get('users')
  @RequirePermissions('dms:read')
  @ApiOperation({ summary: 'List active internal users available for DMS document sharing' })
  listShareableUsers() {
    return this.dmsService.listShareableUsers();
  }

  // ==========================================================================
  // 3. DOCUMENT CRUD & MULTI-VERSION UPLOAD
  // ==========================================================================

  @Get('documents')
  @RequirePermissions('dms:read')
  @ApiOperation({
    summary:
      'List DMS documents filtered by folder/category/status/search with strict per-document ACL isolation',
  })
  listDocuments(
    @Query() query: ListDocumentsQueryDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.dmsService.listDocuments(query, user);
  }

  @Post('documents')
  @RequirePermissions('dms:write')
  @AuditEntity('DOCUMENT')
  @ApiOperation({
    summary:
      'Create a DMS document and initial v1.0 version (inline Markdown/base64 or MinIO presigned PUT)',
  })
  createDocument(
    @Body() dto: CreateDocumentDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.dmsService.createDocument(dto, user);
  }

  @Get('documents/:id')
  @RequirePermissions('dms:read')
  @CheckResourceAcl({ resourceType: 'DOCUMENT', param: 'id', minLevel: AccessLevel.READ })
  @ApiOperation({
    summary:
      'Retrieve document metadata, full version history, presigned download URL, and ACL shares',
  })
  getDocument(@Param('id') id: string) {
    return this.dmsService.getDocumentById(id);
  }

  @Patch('documents/:id')
  @RequirePermissions('dms:write')
  @CheckResourceAcl({ resourceType: 'DOCUMENT', param: 'id', minLevel: AccessLevel.WRITE })
  @AuditEntity('DOCUMENT')
  @ApiOperation({ summary: 'Update DMS document metadata or folder placement' })
  updateDocument(@Param('id') id: string, @Body() dto: UpdateDocumentDto) {
    return this.dmsService.updateDocument(id, dto);
  }

  @Delete('documents/:id')
  @RequirePermissions('dms:manage')
  @CheckResourceAcl({ resourceType: 'DOCUMENT', param: 'id', minLevel: AccessLevel.ADMIN })
  @AuditEntity('DOCUMENT')
  @ApiOperation({ summary: 'Soft-delete a DMS document and all of its versions' })
  deleteDocument(@Param('id') id: string) {
    return this.dmsService.deleteDocument(id);
  }

  @Post('documents/:id/versions')
  @RequirePermissions('dms:write')
  @CheckResourceAcl({ resourceType: 'DOCUMENT', param: 'id', minLevel: AccessLevel.WRITE })
  @AuditEntity('DOCUMENT')
  @AuditAction('DOCUMENT_UPLOAD_VERSION')
  @ApiOperation({
    summary:
      'Upload a new document version (v2.0, v3.0...) via inline content or MinIO presigned PUT',
  })
  uploadNewVersion(
    @Param('id') id: string,
    @Body() dto: CreateDocumentVersionDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.dmsService.uploadNewVersion(id, dto, user);
  }

  @Get('documents/:id/versions/:versionNumber/download')
  @RequirePermissions('dms:read')
  @CheckResourceAcl({ resourceType: 'DOCUMENT', param: 'id', minLevel: AccessLevel.READ })
  @ApiOperation({
    summary:
      'Retrieve presigned download URL and inline Markdown content for a specific document version',
  })
  getVersionDownload(
    @Param('id') id: string,
    @Param('versionNumber', ParseIntPipe) versionNumber: number,
  ) {
    return this.dmsService.getVersionDownload(id, versionNumber);
  }

  // ==========================================================================
  // 4. OFFICIAL PUBLISH APPROVAL TRIGGER
  // ==========================================================================

  @Post('documents/:id/publish')
  @RequirePermissions('dms:publish')
  @CheckResourceAcl({ resourceType: 'DOCUMENT', param: 'id', minLevel: AccessLevel.WRITE })
  @AuditEntity('DOCUMENT')
  @AuditAction('DOCUMENT_PUBLISH_REQUEST')
  @ApiOperation({
    summary:
      'Submit a document version to the Polymorphic Approval Engine (DOCUMENT workflow) for official publication',
  })
  publishDocument(
    @Param('id') id: string,
    @Body() dto: PublishDocumentDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.dmsService.publishDocument(id, dto, user);
  }

  // ==========================================================================
  // 5. PER-DOCUMENT ACL SHARING
  // ==========================================================================

  @Get('documents/:id/acls')
  @RequirePermissions('dms:read')
  @CheckResourceAcl({ resourceType: 'DOCUMENT', param: 'id', minLevel: AccessLevel.READ })
  @ApiOperation({ summary: 'List active per-document ResourceAcl entries' })
  listDocumentAcls(@Param('id') id: string) {
    return this.dmsService.listDocumentAcls(id);
  }

  @Post('documents/:id/acls')
  @CheckResourceAcl({ resourceType: 'DOCUMENT', param: 'id', minLevel: AccessLevel.ADMIN })
  @AuditEntity('RESOURCE_ACL')
  @AuditAction('DOCUMENT_ACL_GRANT')
  @ApiOperation({ summary: 'Grant or update READ/WRITE/ADMIN access to a user on a document' })
  grantDocumentAcl(
    @Param('id') id: string,
    @Body() dto: GrantDocumentAclDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.dmsService.grantDocumentAcl(id, dto, actor);
  }

  @Delete('documents/:id/acls/:targetUserId')
  @CheckResourceAcl({ resourceType: 'DOCUMENT', param: 'id', minLevel: AccessLevel.ADMIN })
  @AuditEntity('RESOURCE_ACL')
  @AuditAction('DOCUMENT_ACL_REVOKE')
  @ApiOperation({ summary: 'Revoke a user per-document ResourceAcl entry' })
  revokeDocumentAcl(
    @Param('id') id: string,
    @Param('targetUserId') targetUserId: string,
  ) {
    return this.dmsService.revokeDocumentAcl(id, targetUserId);
  }
}
