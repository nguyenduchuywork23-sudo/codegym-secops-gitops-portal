import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { AuditEntity } from '../common/decorators/audit-entity.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequirePermissions } from '../common/decorators/require-permissions.decorator';
import { AuthenticatedUser } from '../common/types/authenticated-user.interface';
import {
  CreatePresignedNewVersionDto,
  CreatePresignedUploadDto,
} from './dto/storage.dto';
import { StorageService } from './storage.service';

@ApiTags('Core Unified Storage & Versioning')
@ApiBearerAuth()
@Controller('storage')
@AuditEntity('FILE')
export class StorageController {
  constructor(private readonly storageService: StorageService) {}

  @Post('presigned-upload')
  @RequirePermissions('storage:upload')
  @ApiOperation({
    summary: 'Initialize a versioned file record (v1.0) and return a MinIO presigned PUT URL',
  })
  createPresignedUpload(
    @Body() dto: CreatePresignedUploadDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.storageService.createPresignedUpload(dto, user.id);
  }

  @Post('files/:fileId/versions/presigned-upload')
  @RequirePermissions('storage:upload')
  @ApiOperation({
    summary: 'Create a new version (v2.0, v3.0...) for an existing file and return a MinIO presigned PUT URL',
  })
  createPresignedNewVersion(
    @Param('fileId') fileId: string,
    @Body() dto: CreatePresignedNewVersionDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.storageService.createPresignedNewVersion(fileId, dto, user.id);
  }

  @Post('files/:fileId/versions/:versionNumber/confirm')
  @RequirePermissions('storage:upload')
  @ApiOperation({ summary: 'Confirm completion of a presigned upload and sync object stats' })
  confirmVersionUpload(
    @Param('fileId') fileId: string,
    @Param('versionNumber', ParseIntPipe) versionNumber: number,
  ) {
    return this.storageService.confirmVersionUploaded(fileId, versionNumber);
  }

  @Get('files/:fileId')
  @RequirePermissions('storage:read')
  @ApiOperation({ summary: 'Retrieve file metadata and full version history' })
  getFile(@Param('fileId') fileId: string) {
    return this.storageService.getFileWithVersions(fileId);
  }

  @Get('files/:fileId/presigned-download')
  @RequirePermissions('storage:read')
  @ApiQuery({ name: 'version', required: false, type: Number })
  @ApiOperation({
    summary: 'Generate a MinIO presigned GET download URL for the latest or specified file version',
  })
  getPresignedDownload(
    @Param('fileId') fileId: string,
    @Query('version') version?: string,
  ) {
    return this.storageService.getPresignedDownloadUrl(fileId, {
      versionNumber: version ? Number(version) : undefined,
    });
  }

  @Delete('files/:fileId')
  @RequirePermissions('storage:delete')
  @ApiOperation({ summary: 'Soft-delete a file and all of its versions' })
  deleteFile(@Param('fileId') fileId: string) {
    return this.storageService.softDeleteFile(fileId);
  }
}
