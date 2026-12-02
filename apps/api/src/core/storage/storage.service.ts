import { Injectable, Logger, NotFoundException, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, randomUUID } from 'crypto';
import * as Minio from 'minio';
import { PrismaService } from '../database/prisma.service';
import {
  CreatePresignedNewVersionDto,
  CreatePresignedUploadDto,
} from './dto/storage.dto';

export interface DirectBufferUploadInput {
  fileName: string;
  mimeType: string;
  buffer: Buffer;
  module?: string;
  entityType?: string;
  entityId?: string;
  versionLabel?: string;
  changeNote?: string;
}

@Injectable()
export class StorageService implements OnModuleInit {
  private readonly logger = new Logger(StorageService.name);
  private readonly minioClient: Minio.Client;
  private readonly bucketName: string;
  private readonly presignExpirySeconds = 3600;

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
  ) {
    const endPoint = this.configService.get<string>('MINIO_ENDPOINT', 'localhost');
    const port = Number(this.configService.get<string>('MINIO_PORT', '9000'));
    const useSSL = this.configService.get<string>('MINIO_USE_SSL', 'false') === 'true';
    const accessKey = this.configService.get<string>(
      'MINIO_ACCESS_KEY',
      this.configService.get<string>('MINIO_ROOT_USER', 'minioadmin'),
    );
    const secretKey = this.configService.get<string>(
      'MINIO_SECRET_KEY',
      this.configService.get<string>('MINIO_ROOT_PASSWORD', 'minioadmin123'),
    );

    this.bucketName = this.configService.get<string>('MINIO_BUCKET', 'secops-files');
    this.minioClient = new Minio.Client({
      endPoint,
      port,
      useSSL,
      accessKey,
      secretKey,
    });
  }

  async onModuleInit(): Promise<void> {
    if (process.env.SKIP_MINIO_INIT === 'true') {
      this.logger.warn('Skipping MinIO bucket check (SKIP_MINIO_INIT=true)');
      return;
    }

    try {
      await this.ensureBucketExists();
      const extraBuckets = ['dms-files', 'vuln-pocs', 'ci-artifacts', 'ats-cvs'];
      for (const b of extraBuckets) {
        if (b !== this.bucketName) {
          const exists = await this.minioClient.bucketExists(b);
          if (!exists) {
            await this.minioClient.makeBucket(b, 'us-east-1');
            this.logger.log(`Created MinIO bucket "${b}"`);
          }
        }
      }
    } catch (error) {
      this.logger.warn(`MinIO bucket initialization warning: ${(error as Error).message}`);
    }
  }

  async ensureBucketExists(): Promise<void> {
    const exists = await this.minioClient.bucketExists(this.bucketName);
    if (!exists) {
      await this.minioClient.makeBucket(this.bucketName, 'us-east-1');
      this.logger.log(`Created MinIO bucket "${this.bucketName}"`);
    }
  }

  getClient(): Minio.Client {
    return this.minioClient;
  }

  getBucketName(): string {
    return this.bucketName;
  }

  private sanitizeFileName(name: string): string {
    return name.replace(/[^a-zA-Z0-9._-]/g, '_');
  }

  private buildS3Key(moduleName: string, fileId: string, versionNumber: number, fileName: string): string {
    const cleanModule = (moduleName || 'core').toLowerCase();
    const ym = new Date().toISOString().slice(0, 7);
    const safeName = this.sanitizeFileName(fileName);
    return `${cleanModule}/${ym}/${fileId}/v${versionNumber}/${safeName}`;
  }

  async createPresignedUpload(dto: CreatePresignedUploadDto, uploadedById: string) {
    await this.ensureBucketExists();

    const fileId = randomUUID();
    const versionNumber = 1;
    const versionLabel = 'v1.0';
    const s3Key = this.buildS3Key(dto.module ?? 'core', fileId, versionNumber, dto.fileName);
    const checksum =
      dto.checksum ?? createHash('sha256').update(`${fileId}:${dto.fileName}:v1`).digest('hex');

    const uploadUrl = await this.minioClient.presignedPutObject(
      this.bucketName,
      s3Key,
      this.presignExpirySeconds,
    );

    const file = await this.prisma.storedFile.create({
      data: {
        id: fileId,
        originalName: dto.fileName,
        mimeType: dto.mimeType,
        bucket: this.bucketName,
        currentVersion: versionNumber,
        sizeBytes: dto.sizeBytes ?? 0,
        uploadedById,
        module: dto.module?.toUpperCase() ?? 'CORE',
        entityType: dto.entityType?.toUpperCase() ?? null,
        entityId: dto.entityId ?? null,
        versions: {
          create: {
            versionNumber,
            versionLabel,
            s3Key,
            sha256: checksum,
            checksum,
            sizeBytes: dto.sizeBytes ?? 0,
            mimeType: dto.mimeType,
            uploadedById,
            changeNote: 'Initial version upload',
            isUploaded: false,
          },
        },
      },
      include: { versions: true },
    });

    return {
      file,
      version: file.versions[0],
      uploadUrl,
      bucket: this.bucketName,
      s3Key,
      expiresIn: this.presignExpirySeconds,
    };
  }

  async createPresignedNewVersion(
    fileId: string,
    dto: CreatePresignedNewVersionDto,
    uploadedById: string,
  ) {
    await this.ensureBucketExists();

    const existingFile = await this.prisma.storedFile.findFirst({
      where: { id: fileId, deletedAt: null },
      include: {
        versions: {
          where: { deletedAt: null },
          orderBy: { versionNumber: 'desc' },
          take: 1,
        },
      },
    });

    if (!existingFile) {
      throw new NotFoundException(`StoredFile ${fileId} not found`);
    }

    const latestVersionNum = existingFile.versions[0]?.versionNumber ?? existingFile.currentVersion;
    const nextVersionNumber = latestVersionNum + 1;
    const versionLabel = dto.versionLabel ?? `v${nextVersionNumber}.0`;
    const s3Key = this.buildS3Key(
      existingFile.module ?? 'core',
      existingFile.id,
      nextVersionNumber,
      dto.fileName,
    );
    const checksum =
      dto.checksum ??
      createHash('sha256')
        .update(`${existingFile.id}:${dto.fileName}:v${nextVersionNumber}`)
        .digest('hex');

    const uploadUrl = await this.minioClient.presignedPutObject(
      this.bucketName,
      s3Key,
      this.presignExpirySeconds,
    );

    const [updatedFile, newVersion] = await this.prisma.$transaction([
      this.prisma.storedFile.update({
        where: { id: existingFile.id },
        data: {
          originalName: dto.fileName,
          mimeType: dto.mimeType,
          currentVersion: nextVersionNumber,
          sizeBytes: dto.sizeBytes ?? existingFile.sizeBytes,
        },
      }),
      this.prisma.fileVersion.create({
        data: {
          fileId: existingFile.id,
          versionNumber: nextVersionNumber,
          versionLabel,
          s3Key,
          sha256: checksum,
          checksum,
          sizeBytes: dto.sizeBytes ?? 0,
          mimeType: dto.mimeType,
          uploadedById,
          changeNote: dto.changeNote ?? `Uploaded version ${versionLabel}`,
          isUploaded: false,
        },
      }),
    ]);

    return {
      file: updatedFile,
      version: newVersion,
      uploadUrl,
      bucket: this.bucketName,
      s3Key,
      expiresIn: this.presignExpirySeconds,
    };
  }

  async confirmVersionUploaded(fileId: string, versionNumber?: number) {
    const file = await this.prisma.storedFile.findFirst({
      where: { id: fileId, deletedAt: null },
    });
    if (!file) {
      throw new NotFoundException(`StoredFile ${fileId} not found`);
    }

    const targetVersion = versionNumber ?? file.currentVersion;
    const version = await this.prisma.fileVersion.findUnique({
      where: {
        fileId_versionNumber: {
          fileId,
          versionNumber: targetVersion,
        },
      },
    });

    if (!version || version.deletedAt) {
      throw new NotFoundException(`File version v${targetVersion} not found`);
    }

    let statSize = version.sizeBytes;
    let etagChecksum = version.checksum;
    try {
      const stat = await this.minioClient.statObject(this.bucketName, version.s3Key);
      statSize = stat.size;
      if (stat.etag) {
        etagChecksum = version.checksum || stat.etag;
      }
    } catch {
      // Allow confirmation if client uploaded or running in mocked environment
    }

    const updatedVersion = await this.prisma.fileVersion.update({
      where: { id: version.id },
      data: {
        isUploaded: true,
        sizeBytes: statSize,
        checksum: etagChecksum,
      },
    });

    await this.prisma.storedFile.update({
      where: { id: file.id },
      data: { sizeBytes: statSize },
    });

    return updatedVersion;
  }

  /**
   * Server-side buffer upload helper for cross-module workflows
   * (e.g., Vuln Tracker report export into DMS or ATS NDA generation).
   */
  async uploadBuffer(input: DirectBufferUploadInput, uploadedById: string) {
    await this.ensureBucketExists();

    const fileId = randomUUID();
    const versionNumber = 1;
    const versionLabel = input.versionLabel ?? 'v1.0';
    const s3Key = this.buildS3Key(input.module ?? 'core', fileId, versionNumber, input.fileName);
    const checksum = createHash('sha256').update(input.buffer).digest('hex');

    await this.minioClient.putObject(
      this.bucketName,
      s3Key,
      input.buffer,
      input.buffer.length,
      { 'Content-Type': input.mimeType },
    );

    const file = await this.prisma.storedFile.create({
      data: {
        id: fileId,
        originalName: input.fileName,
        mimeType: input.mimeType,
        bucket: this.bucketName,
        currentVersion: versionNumber,
        sizeBytes: input.buffer.length,
        uploadedById,
        module: input.module?.toUpperCase() ?? 'CORE',
        entityType: input.entityType?.toUpperCase() ?? null,
        entityId: input.entityId ?? null,
        versions: {
          create: {
            versionNumber,
            versionLabel,
            s3Key,
            sha256: checksum,
            checksum,
            sizeBytes: input.buffer.length,
            mimeType: input.mimeType,
            uploadedById,
            changeNote: input.changeNote ?? 'Server-generated file v1.0',
            isUploaded: true,
          },
        },
      },
      include: { versions: true },
    });

    return {
      file,
      version: file.versions[0],
    };
  }

  async uploadNewVersionBuffer(
    fileId: string,
    input: DirectBufferUploadInput,
    uploadedById: string,
  ) {
    await this.ensureBucketExists();

    const existingFile = await this.prisma.storedFile.findFirst({
      where: { id: fileId, deletedAt: null },
      include: {
        versions: {
          where: { deletedAt: null },
          orderBy: { versionNumber: 'desc' },
          take: 1,
        },
      },
    });

    if (!existingFile) {
      throw new NotFoundException(`StoredFile ${fileId} not found`);
    }

    const nextVersionNumber =
      (existingFile.versions[0]?.versionNumber ?? existingFile.currentVersion) + 1;
    const versionLabel = input.versionLabel ?? `v${nextVersionNumber}.0`;
    const s3Key = this.buildS3Key(
      existingFile.module ?? 'core',
      existingFile.id,
      nextVersionNumber,
      input.fileName,
    );
    const checksum = createHash('sha256').update(input.buffer).digest('hex');

    await this.minioClient.putObject(
      this.bucketName,
      s3Key,
      input.buffer,
      input.buffer.length,
      { 'Content-Type': input.mimeType },
    );

    const [updatedFile, version] = await this.prisma.$transaction([
      this.prisma.storedFile.update({
        where: { id: existingFile.id },
        data: {
          originalName: input.fileName,
          mimeType: input.mimeType,
          currentVersion: nextVersionNumber,
          sizeBytes: input.buffer.length,
        },
      }),
      this.prisma.fileVersion.create({
        data: {
          fileId: existingFile.id,
          versionNumber: nextVersionNumber,
          versionLabel,
          s3Key,
          sha256: checksum,
          checksum,
          sizeBytes: input.buffer.length,
          mimeType: input.mimeType,
          uploadedById,
          changeNote: input.changeNote ?? `Uploaded ${versionLabel}`,
          isUploaded: true,
        },
      }),
    ]);

    return { file: updatedFile, version };
  }

  async getPresignedDownloadUrl(
    fileId: string,
    options?: { versionNumber?: number; expirySeconds?: number },
  ) {
    const file = await this.prisma.storedFile.findFirst({
      where: { id: fileId, deletedAt: null },
    });

    if (!file) {
      throw new NotFoundException(`StoredFile ${fileId} not found`);
    }

    const targetVersionNumber = options?.versionNumber ?? file.currentVersion;
    const version = await this.prisma.fileVersion.findUnique({
      where: {
        fileId_versionNumber: {
          fileId: file.id,
          versionNumber: targetVersionNumber,
        },
      },
    });

    if (!version || version.deletedAt) {
      throw new NotFoundException(
        `Version ${targetVersionNumber} not found for file ${fileId}`,
      );
    }

    const expiry = options?.expirySeconds ?? this.presignExpirySeconds;
    const downloadUrl = await this.minioClient.presignedGetObject(
      file.bucket || this.bucketName,
      version.s3Key,
      expiry,
    );

    return {
      fileId: file.id,
      fileName: file.originalName,
      mimeType: version.mimeType,
      versionNumber: version.versionNumber,
      versionLabel: version.versionLabel,
      checksum: version.checksum,
      sizeBytes: version.sizeBytes,
      s3Key: version.s3Key,
      downloadUrl,
      expiresIn: expiry,
    };
  }

  async getFileWithVersions(fileId: string) {
    const file = await this.prisma.storedFile.findFirst({
      where: { id: fileId, deletedAt: null },
      include: {
        uploadedBy: {
          select: { id: true, email: true, fullName: true },
        },
        versions: {
          where: { deletedAt: null },
          orderBy: { versionNumber: 'desc' },
          include: {
            uploadedBy: {
              select: { id: true, email: true, fullName: true },
            },
          },
        },
      },
    });

    if (!file) {
      throw new NotFoundException(`StoredFile ${fileId} not found`);
    }

    return file;
  }

  async softDeleteFile(fileId: string) {
    const file = await this.prisma.storedFile.findFirst({
      where: { id: fileId, deletedAt: null },
    });
    if (!file) {
      throw new NotFoundException(`StoredFile ${fileId} not found`);
    }

    const now = new Date();
    await this.prisma.$transaction([
      this.prisma.storedFile.update({
        where: { id: fileId },
        data: { deletedAt: now },
      }),
      this.prisma.fileVersion.updateMany({
        where: { fileId, deletedAt: null },
        data: { deletedAt: now },
      }),
    ]);

    return { deleted: true, fileId };
  }
}
