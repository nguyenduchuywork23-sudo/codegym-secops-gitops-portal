import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import {
  AccessLevel,
  ApprovalEntityType,
  DocumentCategory,
  DocumentStatus,
  Prisma,
} from '@prisma/client';
import { randomUUID } from 'crypto';
import {
  ApprovalDecisionEventPayload,
  ApprovalEngineService,
  ApprovalEvents,
  AuthenticatedUser,
  PrismaService,
  RbacService,
  StorageService,
} from '../../core';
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

export interface DmsFolderTreeNode {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  parentId: string | null;
  path: string;
  department: string | null;
  isSystem: boolean;
  createdById: string;
  createdAt: Date;
  updatedAt: Date;
  documentCount: number;
  children: DmsFolderTreeNode[];
}

@Injectable()
export class DmsService {
  private readonly logger = new Logger(DmsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storageService: StorageService,
    private readonly rbacService: RbacService,
    private readonly approvalService: ApprovalEngineService,
  ) {}

  // ==========================================================================
  // HELPERS
  // ==========================================================================

  private slugify(input: string): string {
    const clean = input
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
    return clean || 'item';
  }

  private decodeBase64(raw: string): Buffer {
    const stripped = raw.replace(/^data:[^;]+;base64,/, '');
    return Buffer.from(stripped, 'base64');
  }

  private async generateDocumentCode(): Promise<string> {
    const year = new Date().getFullYear();
    for (let attempt = 0; attempt < 5; attempt++) {
      const suffix = randomUUID().replace(/-/g, '').slice(0, 6).toUpperCase();
      const code = `DOC-${year}-${suffix}`;
      const existing = await this.prisma.dmsDocument.findUnique({ where: { code } });
      if (!existing) {
        return code;
      }
    }
    return `DOC-${year}-${Date.now()}`;
  }

  // ==========================================================================
  // 1. FOLDER TREE CRUD
  // ==========================================================================

  async listFolders() {
    const rawFolders = await this.prisma.dmsFolder.findMany({
      where: { deletedAt: null },
      include: {
        createdBy: {
          select: { id: true, email: true, fullName: true },
        },
        _count: {
          select: {
            documents: {
              where: { deletedAt: null },
            },
          },
        },
      },
      orderBy: [{ path: 'asc' }, { name: 'asc' }],
    });

    const folders = rawFolders.map((f) => ({
      ...f,
      documentCount: f._count?.documents ?? 0,
    }));

    const nodeMap = new Map<string, DmsFolderTreeNode>();
    for (const f of folders) {
      nodeMap.set(f.id, {
        id: f.id,
        name: f.name,
        slug: f.slug,
        description: f.description,
        parentId: f.parentId,
        path: f.path,
        department: f.department,
        isSystem: f.isSystem,
        createdById: f.createdById,
        createdAt: f.createdAt,
        updatedAt: f.updatedAt,
        documentCount: f.documentCount,
        children: [],
      });
    }

    const tree: DmsFolderTreeNode[] = [];
    for (const node of nodeMap.values()) {
      if (node.parentId && nodeMap.has(node.parentId)) {
        nodeMap.get(node.parentId)!.children.push(node);
      } else {
        tree.push(node);
      }
    }

    return { tree, folders };
  }

  async createFolder(dto: CreateFolderDto, user: AuthenticatedUser) {
    const slug = this.slugify(dto.name);
    let parentPath = '';

    if (dto.parentId) {
      const parent = await this.prisma.dmsFolder.findFirst({
        where: { id: dto.parentId, deletedAt: null },
      });
      if (!parent) {
        throw new NotFoundException(`Parent folder ${dto.parentId} not found`);
      }
      parentPath = parent.path === '/' ? '' : parent.path;
    }

    const path = `${parentPath}/${slug}`;

    const folder = await this.prisma.dmsFolder.create({
      data: {
        name: dto.name.trim(),
        slug,
        description: dto.description?.trim() ?? null,
        parentId: dto.parentId || null,
        path,
        department: dto.department?.trim() ?? null,
        createdById: user.id,
      },
      include: {
        createdBy: {
          select: { id: true, email: true, fullName: true },
        },
      },
    });

    await this.rbacService.grantResourceAcl(
      {
        resourceType: 'FOLDER',
        resourceId: folder.id,
        userId: user.id,
        accessLevel: AccessLevel.ADMIN,
      },
      user.id,
    );

    return folder;
  }

  async updateFolder(id: string, dto: UpdateFolderDto) {
    const folder = await this.prisma.dmsFolder.findFirst({
      where: { id, deletedAt: null },
    });
    if (!folder) {
      throw new NotFoundException(`Folder ${id} not found`);
    }

    const nextName = dto.name !== undefined ? dto.name.trim() : folder.name;
    const nextSlug = this.slugify(nextName);
    const nextParentId = dto.parentId !== undefined ? dto.parentId || null : folder.parentId;

    if (nextParentId === id) {
      throw new BadRequestException('A folder cannot be its own parent');
    }

    let parentPath = '';
    if (nextParentId) {
      const parent = await this.prisma.dmsFolder.findFirst({
        where: { id: nextParentId, deletedAt: null },
      });
      if (!parent) {
        throw new NotFoundException(`Parent folder ${nextParentId} not found`);
      }
      if (parent.path === folder.path || parent.path.startsWith(`${folder.path}/`)) {
        throw new BadRequestException('Cannot move a folder inside one of its own descendants');
      }
      parentPath = parent.path === '/' ? '' : parent.path;
    }

    const nextPath = `${parentPath}/${nextSlug}`;
    const oldPath = folder.path;

    const updated = await this.prisma.dmsFolder.update({
      where: { id },
      data: {
        name: nextName,
        slug: nextSlug,
        path: nextPath,
        parentId: nextParentId,
        ...(dto.description !== undefined ? { description: dto.description } : {}),
        ...(dto.department !== undefined ? { department: dto.department } : {}),
      },
    });

    if (nextPath !== oldPath) {
      const descendants = await this.prisma.dmsFolder.findMany({
        where: {
          deletedAt: null,
          path: { startsWith: `${oldPath}/` },
        },
      });

      for (const desc of descendants) {
        const updatedDescPath = `${nextPath}${desc.path.slice(oldPath.length)}`;
        await this.prisma.dmsFolder.update({
          where: { id: desc.id },
          data: { path: updatedDescPath },
        });
      }
    }

    return updated;
  }

  async deleteFolder(id: string) {
    const folder = await this.prisma.dmsFolder.findFirst({
      where: { id, deletedAt: null },
    });
    if (!folder) {
      throw new NotFoundException(`Folder ${id} not found`);
    }

    if (folder.isSystem) {
      throw new BadRequestException('System folders cannot be deleted');
    }

    const descendants = await this.prisma.dmsFolder.findMany({
      where: {
        deletedAt: null,
        path: { startsWith: `${folder.path}/` },
      },
      select: { id: true },
    });

    const targetFolderIds = [folder.id, ...descendants.map((d) => d.id)];
    const now = new Date();

    await this.prisma.dmsDocument.updateMany({
      where: {
        folderId: { in: targetFolderIds },
        deletedAt: null,
      },
      data: { folderId: null },
    });

    await this.prisma.dmsFolder.updateMany({
      where: {
        id: { in: targetFolderIds },
        deletedAt: null,
      },
      data: { deletedAt: now },
    });

    return { deleted: true, id, deletedFolderCount: targetFolderIds.length };
  }

  // ==========================================================================
  // 2. DOCUMENT CRUD, MULTI-VERSION UPLOAD & STRICT ACL ISOLATION
  // ==========================================================================

  async listDocuments(query: ListDocumentsQueryDto, user: AuthenticatedUser) {
    const andConditions: Prisma.DmsDocumentWhereInput[] = [];

    if (query.folderId) {
      if (query.folderId === 'root' || query.folderId === 'unfiled') {
        andConditions.push({ folderId: null });
      } else {
        andConditions.push({ folderId: query.folderId });
      }
    }

    if (query.category) {
      andConditions.push({ category: query.category });
    }

    if (query.status) {
      andConditions.push({ status: query.status });
    }

    if (query.search?.trim()) {
      const term = query.search.trim();
      andConditions.push({
        OR: [
          { title: { contains: term, mode: 'insensitive' } },
          { code: { contains: term, mode: 'insensitive' } },
          { description: { contains: term, mode: 'insensitive' } },
          { tags: { has: term } },
        ],
      });
    }

    const isAdmin = Boolean(user.roles?.includes('ADMIN'));
    if (!isAdmin) {
      const userAcls = await this.prisma.resourceAcl.findMany({
        where: {
          userId: user.id,
          deletedAt: null,
          resourceType: { in: ['DOCUMENT', 'FOLDER'] },
          OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
        },
        select: { resourceType: true, resourceId: true },
      });

      const allowedDocIds = userAcls
        .filter((a) => a.resourceType === 'DOCUMENT')
        .map((a) => a.resourceId);
      const allowedFolderIds = userAcls
        .filter((a) => a.resourceType === 'FOLDER')
        .map((a) => a.resourceId);

      const visibilityOr: Prisma.DmsDocumentWhereInput[] = [{ ownerId: user.id }];
      if (allowedDocIds.length > 0) {
        visibilityOr.push({ id: { in: allowedDocIds } });
      }
      if (allowedFolderIds.length > 0) {
        visibilityOr.push({ folderId: { in: allowedFolderIds } });
      }

      andConditions.push({ OR: visibilityOr });
    }

    const where: Prisma.DmsDocumentWhereInput = {
      deletedAt: null,
      ...(andConditions.length > 0 ? { AND: andConditions } : {}),
    };

    return this.prisma.dmsDocument.findMany({
      where,
      include: {
        folder: {
          select: { id: true, name: true, slug: true, path: true },
        },
        owner: {
          select: { id: true, email: true, fullName: true, department: true },
        },
        versions: {
          where: { deletedAt: null },
          orderBy: { versionNumber: 'desc' },
          take: 1,
          select: {
            id: true,
            versionNumber: true,
            versionLabel: true,
            status: true,
            isOfficial: true,
            approvalRequestId: true,
            publishedAt: true,
            createdAt: true,
          },
        },
      },
      orderBy: { updatedAt: 'desc' },
    });
  }

  async createDocument(dto: CreateDocumentDto, user: AuthenticatedUser) {
    if (dto.folderId) {
      const folder = await this.prisma.dmsFolder.findFirst({
        where: { id: dto.folderId, deletedAt: null },
      });
      if (!folder) {
        throw new NotFoundException(`Folder ${dto.folderId} not found`);
      }
    }

    const code = dto.code?.trim() || (await this.generateDocumentCode());
    const versionLabel = dto.versionLabel?.trim() || 'v1.0';
    const changeLog = dto.changeLog ?? dto.changeNote ?? `Initial version ${versionLabel}`;
    const isInlineUpload =
      dto.contentMarkdown !== undefined || dto.base64Content !== undefined;

    let storageRes: {
      file: { id: string; mimeType: string };
      version: { id: string; versionNumber: number; versionLabel: string; mimeType: string };
      uploadUrl?: string;
      bucket?: string;
      s3Key?: string;
      expiresIn?: number;
    };

    if (isInlineUpload) {
      const buffer =
        dto.base64Content !== undefined
          ? this.decodeBase64(dto.base64Content)
          : Buffer.from(dto.contentMarkdown ?? '', 'utf-8');
      const mimeType =
        dto.mimeType ||
        (dto.contentMarkdown !== undefined ? 'text/markdown' : 'application/octet-stream');
      const defaultExt = mimeType.includes('markdown') ? 'md' : 'bin';
      const fileName = dto.fileName || `${this.slugify(dto.title)}.${defaultExt}`;

      storageRes = await this.storageService.uploadBuffer(
        {
          fileName,
          mimeType,
          buffer,
          module: 'DMS',
          entityType: 'DOCUMENT',
          versionLabel,
          changeNote: changeLog,
        },
        user.id,
      );
    } else {
      const mimeType = dto.mimeType || 'application/octet-stream';
      const fileName = dto.fileName || `${this.slugify(dto.title)}.bin`;

      storageRes = await this.storageService.createPresignedUpload(
        {
          fileName,
          mimeType,
          sizeBytes: dto.sizeBytes,
          checksum: dto.checksum,
          module: 'DMS',
          entityType: 'DOCUMENT',
        },
        user.id,
      );
    }

    const document = await this.prisma.dmsDocument.create({
      data: {
        folderId: dto.folderId || null,
        code,
        title: dto.title.trim(),
        description: dto.description?.trim() ?? null,
        category: dto.category ?? DocumentCategory.OTHER,
        mimeType: storageRes.version.mimeType,
        status: DocumentStatus.DRAFT,
        currentVersionLabel: versionLabel,
        currentFileId: storageRes.file.id,
        tags: dto.tags ?? [],
        ownerId: user.id,
        versions: {
          create: {
            fileId: storageRes.file.id,
            fileVersionId: storageRes.version.id,
            versionNumber: 1,
            versionLabel,
            changeLog,
            contentMarkdown: dto.contentMarkdown ?? null,
            status: DocumentStatus.DRAFT,
            isOfficial: false,
            uploadedById: user.id,
          },
        },
      },
      include: {
        folder: true,
        owner: {
          select: { id: true, email: true, fullName: true, department: true },
        },
        versions: {
          where: { deletedAt: null },
          orderBy: { versionNumber: 'desc' },
        },
      },
    });

    if (this.prisma.storedFile?.update) {
      await this.prisma.storedFile
        .update({
          where: { id: storageRes.file.id },
          data: { entityId: document.id },
        })
        .catch(() => null);
    }

    await this.rbacService.grantResourceAcl(
      {
        resourceType: 'DOCUMENT',
        resourceId: document.id,
        userId: user.id,
        accessLevel: AccessLevel.ADMIN,
      },
      user.id,
    );

    return {
      ...document,
      fileId: storageRes.file.id,
      fileVersionNumber: storageRes.version.versionNumber,
      uploadUrl: storageRes.uploadUrl ?? null,
    };
  }

  async getDocumentById(id: string) {
    const doc = await this.prisma.dmsDocument.findFirst({
      where: { id, deletedAt: null },
      include: {
        folder: true,
        owner: {
          select: { id: true, email: true, fullName: true, department: true },
        },
        currentFile: true,
        versions: {
          where: { deletedAt: null },
          orderBy: { versionNumber: 'desc' },
          include: {
            uploadedBy: {
              select: { id: true, email: true, fullName: true },
            },
            fileVersion: true,
            approvalRequest: {
              include: {
                workflow: true,
                logs: {
                  where: { deletedAt: null },
                  orderBy: { createdAt: 'asc' },
                  include: {
                    actor: {
                      select: { id: true, email: true, fullName: true },
                    },
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!doc) {
      throw new NotFoundException(`Document ${id} not found`);
    }

    let downloadMeta: Awaited<ReturnType<StorageService['getPresignedDownloadUrl']>> | null =
      null;
    if (doc.currentFileId) {
      try {
        downloadMeta = await this.storageService.getPresignedDownloadUrl(doc.currentFileId);
      } catch (err) {
        this.logger.warn(
          `Could not generate presigned download URL for document ${id}: ${(err as Error).message}`,
        );
      }
    }

    const acls = await this.rbacService.listResourceAcls('DOCUMENT', id);

    return {
      ...doc,
      downloadUrl: downloadMeta?.downloadUrl ?? null,
      downloadMeta,
      acls,
    };
  }

  async updateDocument(id: string, dto: UpdateDocumentDto) {
    const existing = await this.prisma.dmsDocument.findFirst({
      where: { id, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException(`Document ${id} not found`);
    }

    if (dto.folderId) {
      const folder = await this.prisma.dmsFolder.findFirst({
        where: { id: dto.folderId, deletedAt: null },
      });
      if (!folder) {
        throw new NotFoundException(`Folder ${dto.folderId} not found`);
      }
    }

    return this.prisma.dmsDocument.update({
      where: { id },
      data: {
        ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
        ...(dto.description !== undefined ? { description: dto.description } : {}),
        ...(dto.folderId !== undefined ? { folderId: dto.folderId || null } : {}),
        ...(dto.category !== undefined ? { category: dto.category } : {}),
        ...(dto.tags !== undefined ? { tags: dto.tags } : {}),
      },
      include: {
        folder: true,
        owner: {
          select: { id: true, email: true, fullName: true, department: true },
        },
      },
    });
  }

  async deleteDocument(id: string) {
    const existing = await this.prisma.dmsDocument.findFirst({
      where: { id, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException(`Document ${id} not found`);
    }

    const now = new Date();
    await this.prisma.dmsDocument.update({
      where: { id },
      data: { deletedAt: now },
    });
    await this.prisma.dmsDocumentVersion.updateMany({
      where: { documentId: id, deletedAt: null },
      data: { deletedAt: now },
    });

    return { deleted: true, id };
  }

  async uploadNewVersion(
    id: string,
    dto: CreateDocumentVersionDto,
    user: AuthenticatedUser,
  ) {
    const doc = await this.prisma.dmsDocument.findFirst({
      where: { id, deletedAt: null },
      include: {
        versions: {
          where: { deletedAt: null },
          orderBy: { versionNumber: 'desc' },
        },
      },
    });

    if (!doc) {
      throw new NotFoundException(`Document ${id} not found`);
    }

    const nextVersionNumber = (doc.versions[0]?.versionNumber ?? 0) + 1;
    const versionLabel = dto.versionLabel?.trim() || `v${nextVersionNumber}.0`;

    if (doc.versions.some((v) => v.versionLabel === versionLabel)) {
      throw new BadRequestException(
        `Version label "${versionLabel}" already exists on document ${doc.code}`,
      );
    }

    const changeLog = dto.changeLog ?? dto.changeNote ?? `Uploaded version ${versionLabel}`;
    const isInlineUpload =
      dto.contentMarkdown !== undefined || dto.base64Content !== undefined;

    let storageRes: {
      file: { id: string; mimeType: string };
      version: { id: string; versionNumber: number; versionLabel: string; mimeType: string };
      uploadUrl?: string;
    };

    if (isInlineUpload) {
      const buffer =
        dto.base64Content !== undefined
          ? this.decodeBase64(dto.base64Content)
          : Buffer.from(dto.contentMarkdown ?? '', 'utf-8');
      const mimeType =
        dto.mimeType ||
        (dto.contentMarkdown !== undefined ? 'text/markdown' : doc.mimeType);
      const defaultExt = mimeType.includes('markdown') ? 'md' : 'bin';
      const fileName =
        dto.fileName || `${this.slugify(doc.title)}-${versionLabel}.${defaultExt}`;

      if (doc.currentFileId) {
        storageRes = await this.storageService.uploadNewVersionBuffer(
          doc.currentFileId,
          {
            fileName,
            mimeType,
            buffer,
            module: 'DMS',
            entityType: 'DOCUMENT',
            entityId: doc.id,
            versionLabel,
            changeNote: changeLog,
          },
          user.id,
        );
      } else {
        storageRes = await this.storageService.uploadBuffer(
          {
            fileName,
            mimeType,
            buffer,
            module: 'DMS',
            entityType: 'DOCUMENT',
            entityId: doc.id,
            versionLabel,
            changeNote: changeLog,
          },
          user.id,
        );
      }
    } else {
      const mimeType = dto.mimeType || doc.mimeType || 'application/octet-stream';
      const fileName = dto.fileName || `${this.slugify(doc.title)}-${versionLabel}.bin`;

      if (doc.currentFileId) {
        storageRes = await this.storageService.createPresignedNewVersion(
          doc.currentFileId,
          {
            fileName,
            mimeType,
            sizeBytes: dto.sizeBytes,
            checksum: dto.checksum,
            versionLabel,
            changeNote: changeLog,
          },
          user.id,
        );
      } else {
        storageRes = await this.storageService.createPresignedUpload(
          {
            fileName,
            mimeType,
            sizeBytes: dto.sizeBytes,
            checksum: dto.checksum,
            module: 'DMS',
            entityType: 'DOCUMENT',
            entityId: doc.id,
          },
          user.id,
        );
      }
    }

    const createdVersion = await this.prisma.dmsDocumentVersion.create({
      data: {
        documentId: doc.id,
        fileId: storageRes.file.id,
        fileVersionId: storageRes.version.id,
        versionNumber: nextVersionNumber,
        versionLabel,
        changeLog,
        contentMarkdown: dto.contentMarkdown ?? null,
        status: DocumentStatus.DRAFT,
        isOfficial: false,
        uploadedById: user.id,
      },
      include: {
        uploadedBy: {
          select: { id: true, email: true, fullName: true },
        },
        fileVersion: true,
      },
    });

    const updatedDocument = await this.prisma.dmsDocument.update({
      where: { id: doc.id },
      data: {
        currentVersionLabel: versionLabel,
        currentFileId: storageRes.file.id,
        mimeType: storageRes.version.mimeType,
        status: DocumentStatus.DRAFT,
      },
    });

    return {
      ...createdVersion,
      document: updatedDocument,
      fileId: storageRes.file.id,
      fileVersionNumber: storageRes.version.versionNumber,
      uploadUrl: storageRes.uploadUrl ?? null,
    };
  }

  async getVersionDownload(documentId: string, versionNumber: number) {
    const docVersion = await this.prisma.dmsDocumentVersion.findFirst({
      where: {
        documentId,
        versionNumber,
        deletedAt: null,
      },
      include: {
        document: true,
        fileVersion: true,
        uploadedBy: {
          select: { id: true, email: true, fullName: true },
        },
      },
    });

    if (!docVersion || docVersion.document.deletedAt) {
      throw new NotFoundException(
        `Version ${versionNumber} not found for document ${documentId}`,
      );
    }

    const storageVersionNum =
      docVersion.fileVersion?.versionNumber ?? docVersion.versionNumber;
    const download = await this.storageService.getPresignedDownloadUrl(
      docVersion.fileId,
      { versionNumber: storageVersionNum },
    );

    return {
      ...download,
      documentId: docVersion.documentId,
      documentCode: docVersion.document.code,
      documentTitle: docVersion.document.title,
      versionId: docVersion.id,
      versionNumber: docVersion.versionNumber,
      versionLabel: docVersion.versionLabel,
      status: docVersion.status,
      isOfficial: docVersion.isOfficial,
      changeLog: docVersion.changeLog,
      contentMarkdown: docVersion.contentMarkdown,
      uploadedBy: docVersion.uploadedBy,
      createdAt: docVersion.createdAt,
      publishedAt: docVersion.publishedAt,
    };
  }

  // ==========================================================================
  // 3. OFFICIAL PUBLISH WORKFLOW TRIGGER & APPROVAL ENGINE EVENTS
  // ==========================================================================

  async publishDocument(
    id: string,
    dto: PublishDocumentDto | undefined,
    user: AuthenticatedUser,
  ) {
    const doc = await this.prisma.dmsDocument.findFirst({
      where: { id, deletedAt: null },
      include: {
        versions: {
          where: { deletedAt: null },
          orderBy: { versionNumber: 'desc' },
        },
      },
    });

    if (!doc) {
      throw new NotFoundException(`Document ${id} not found`);
    }

    const targetVersion = dto?.versionId
      ? doc.versions.find((v) => v.id === dto.versionId)
      : dto?.versionNumber
        ? doc.versions.find((v) => v.versionNumber === dto.versionNumber)
        : doc.versions[0];

    if (!targetVersion) {
      throw new BadRequestException('Target document version not found for publishing');
    }

    if (targetVersion.status === DocumentStatus.PENDING_APPROVAL) {
      throw new BadRequestException(
        `Version ${targetVersion.versionLabel} is already pending approval`,
      );
    }

    if (targetVersion.status === DocumentStatus.PUBLISHED && targetVersion.isOfficial) {
      throw new BadRequestException(
        `Version ${targetVersion.versionLabel} is already officially published`,
      );
    }

    const approvalRequest = await this.approvalService.createRequest(
      {
        entityType: ApprovalEntityType.DOCUMENT,
        entityId: doc.id,
        workflowCode: dto?.workflowCode,
        title: `Publish Document: ${doc.title} (${targetVersion.versionLabel})`,
        summary:
          dto?.summary ??
          `Requesting official compliance publication for ${doc.code} (${targetVersion.versionLabel})`,
        context: {
          documentId: doc.id,
          documentCode: doc.code,
          documentTitle: doc.title,
          category: doc.category,
          versionId: targetVersion.id,
          versionNumber: targetVersion.versionNumber,
          versionLabel: targetVersion.versionLabel,
          fileId: targetVersion.fileId,
        },
      },
      user.id,
    );

    const updatedVersion = await this.prisma.dmsDocumentVersion.update({
      where: { id: targetVersion.id },
      data: {
        status: DocumentStatus.PENDING_APPROVAL,
        approvalRequestId: approvalRequest.id,
      },
    });

    const updatedDocument = await this.prisma.dmsDocument.update({
      where: { id: doc.id },
      data: {
        status: DocumentStatus.PENDING_APPROVAL,
        currentVersionLabel: targetVersion.versionLabel,
      },
    });

    return {
      ...updatedDocument,
      document: updatedDocument,
      version: updatedVersion,
      approvalRequestId: approvalRequest.id,
      approvalRequest,
    };
  }

  @OnEvent(ApprovalEvents.DOCUMENT_APPROVED)
  async handleDocumentApproved(payload: ApprovalDecisionEventPayload): Promise<void> {
    const documentId = (payload.context?.documentId as string | undefined) ?? payload.entityId;
    const versionId = payload.context?.versionId as string | undefined;
    const versionLabel = payload.context?.versionLabel as string | undefined;
    const fileId = payload.context?.fileId as string | undefined;
    const publishedAt = payload.decidedAt ? new Date(payload.decidedAt) : new Date();

    try {
      // Fast-path when versionId is present in context: dispatch updates immediately on first await
      if (versionId) {
        await Promise.all([
          this.prisma.dmsDocument.update({
            where: { id: documentId },
            data: {
              status: DocumentStatus.PUBLISHED,
              publishedAt,
              ...(versionLabel ? { currentVersionLabel: versionLabel } : {}),
              ...(fileId ? { currentFileId: fileId } : {}),
            },
          }),
          this.prisma.dmsDocumentVersion.update({
            where: { id: versionId },
            data: {
              status: DocumentStatus.PUBLISHED,
              isOfficial: true,
              publishedAt,
            },
          }),
          this.prisma.dmsDocumentVersion.updateMany({
            where: {
              documentId,
              id: { not: versionId },
              isOfficial: true,
            },
            data: { isOfficial: false },
          }),
        ]);
        return;
      }

      const doc = await this.prisma.dmsDocument.findFirst({
        where: { id: documentId, deletedAt: null },
      });
      if (!doc) {
        this.logger.warn(`handleDocumentApproved: Document ${documentId} not found`);
        return;
      }

      const targetVersion =
        (await this.prisma.dmsDocumentVersion.findFirst({
          where: {
            documentId,
            approvalRequestId: payload.requestId,
            deletedAt: null,
          },
        })) ??
        (await this.prisma.dmsDocumentVersion.findFirst({
          where: { documentId, deletedAt: null },
          orderBy: { versionNumber: 'desc' },
        }));

      if (targetVersion) {
        await this.prisma.dmsDocumentVersion.updateMany({
          where: {
            documentId,
            id: { not: targetVersion.id },
            isOfficial: true,
          },
          data: { isOfficial: false },
        });

        await this.prisma.dmsDocumentVersion.update({
          where: { id: targetVersion.id },
          data: {
            status: DocumentStatus.PUBLISHED,
            isOfficial: true,
            publishedAt,
          },
        });
      }

      await this.prisma.dmsDocument.update({
        where: { id: documentId },
        data: {
          status: DocumentStatus.PUBLISHED,
          publishedAt,
          ...(targetVersion
            ? {
                currentVersionLabel: targetVersion.versionLabel,
                currentFileId: targetVersion.fileId,
              }
            : {}),
        },
      });
    } catch (err) {
      this.logger.warn(
        `handleDocumentApproved failed for ${documentId}: ${(err as Error).message}`,
      );
    }
  }

  @OnEvent(ApprovalEvents.DOCUMENT_REJECTED)
  async handleDocumentRejected(payload: ApprovalDecisionEventPayload): Promise<void> {
    const documentId = (payload.context?.documentId as string | undefined) ?? payload.entityId;
    const versionId = payload.context?.versionId as string | undefined;

    try {
      if (versionId) {
        await Promise.all([
          this.prisma.dmsDocument.update({
            where: { id: documentId },
            data: { status: DocumentStatus.REJECTED },
          }),
          this.prisma.dmsDocumentVersion.update({
            where: { id: versionId },
            data: { status: DocumentStatus.REJECTED, isOfficial: false },
          }),
        ]);
        return;
      }

      const doc = await this.prisma.dmsDocument.findFirst({
        where: { id: documentId, deletedAt: null },
      });
      if (!doc) {
        this.logger.warn(`handleDocumentRejected: Document ${documentId} not found`);
        return;
      }

      const targetVersion =
        (await this.prisma.dmsDocumentVersion.findFirst({
          where: {
            documentId,
            approvalRequestId: payload.requestId,
            deletedAt: null,
          },
        })) ??
        (await this.prisma.dmsDocumentVersion.findFirst({
          where: { documentId, deletedAt: null },
          orderBy: { versionNumber: 'desc' },
        }));

      if (targetVersion) {
        await this.prisma.dmsDocumentVersion.update({
          where: { id: targetVersion.id },
          data: {
            status: DocumentStatus.REJECTED,
            isOfficial: false,
          },
        });
      }

      await this.prisma.dmsDocument.update({
        where: { id: documentId },
        data: {
          status: DocumentStatus.REJECTED,
        },
      });
    } catch (err) {
      this.logger.warn(
        `handleDocumentRejected failed for ${documentId}: ${(err as Error).message}`,
      );
    }
  }

  // ==========================================================================
  // 4. PER-DOCUMENT ACL SHARING API
  // ==========================================================================

  async listDocumentAcls(id: string) {
    const doc = await this.prisma.dmsDocument.findFirst({
      where: { id, deletedAt: null },
      select: { id: true },
    });
    if (!doc) {
      throw new NotFoundException(`Document ${id} not found`);
    }

    return this.rbacService.listResourceAcls('DOCUMENT', id);
  }

  async grantDocumentAcl(
    id: string,
    dto: GrantDocumentAclDto,
    actor: AuthenticatedUser,
  ) {
    const doc = await this.prisma.dmsDocument.findFirst({
      where: { id, deletedAt: null },
      select: { id: true },
    });
    if (!doc) {
      throw new NotFoundException(`Document ${id} not found`);
    }

    const targetUser = await this.prisma.user.findFirst({
      where: { id: dto.userId, deletedAt: null },
      select: { id: true },
    });
    if (!targetUser) {
      throw new NotFoundException(`Target user ${dto.userId} not found`);
    }

    return this.rbacService.grantResourceAcl(
      {
        resourceType: 'DOCUMENT',
        resourceId: id,
        userId: dto.userId,
        accessLevel: dto.accessLevel,
        expiresAt: dto.expiresAt,
      },
      actor.id,
    );
  }

  async revokeDocumentAcl(id: string, targetUserId: string) {
    const doc = await this.prisma.dmsDocument.findFirst({
      where: { id, deletedAt: null },
      select: { id: true, ownerId: true },
    });
    if (!doc) {
      throw new NotFoundException(`Document ${id} not found`);
    }

    if (doc.ownerId === targetUserId) {
      throw new BadRequestException('Cannot revoke access from the document owner');
    }

    return this.rbacService.revokeResourceAcl('DOCUMENT', id, targetUserId);
  }

  async listShareableUsers() {
    return this.prisma.user.findMany({
      where: { deletedAt: null, isActive: true },
      select: {
        id: true,
        email: true,
        fullName: true,
        department: true,
        jobTitle: true,
      },
      orderBy: { fullName: 'asc' },
    });
  }
}
