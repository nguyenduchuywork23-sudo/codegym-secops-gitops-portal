import { BadRequestException, NotFoundException } from '@nestjs/common';
import {
  AccessLevel,
  ApprovalEntityType,
  ApprovalStatus,
  DocumentCategory,
  DocumentStatus,
} from '@prisma/client';
import { AuthenticatedUser } from '../../core';
import { DmsService } from './dms.service';

describe('DmsService (Folder Hierarchy, Multi-Version Storage, ACL Isolation & Publish Workflow)', () => {
  let service: DmsService;

  const folders = new Map<string, any>();
  const documents = new Map<string, any>();
  const versions = new Map<string, any>();
  const acls: any[] = [];
  const users = new Map<string, any>();

  const ownerUser: AuthenticatedUser = {
    id: 'u-hr',
    email: 'hr@secops.local',
    fullName: 'Hannah Reyes',
    roles: ['HR'],
    permissions: ['dms:read', 'dms:write', 'dms:publish'],
    totpEnabled: false,
    isPrivileged: false,
  };

  const devUser: AuthenticatedUser = {
    id: 'u-dev',
    email: 'developer@secops.local',
    fullName: 'Devon Lin',
    roles: ['DEVELOPER'],
    permissions: ['dms:read'],
    totpEnabled: false,
    isPrivileged: false,
  };

  const adminUser: AuthenticatedUser = {
    id: 'u-admin',
    email: 'admin@secops.local',
    fullName: 'Ada Lovelace',
    roles: ['ADMIN'],
    permissions: ['dms:read', 'dms:write', 'dms:publish', 'dms:manage'],
    totpEnabled: true,
    isPrivileged: true,
  };

  const mockPrisma: any = {
    user: {
      findFirst: jest.fn(async ({ where }) => {
        const u = users.get(where.id);
        return u && !u.deletedAt ? u : null;
      }),
      findMany: jest.fn(async () => Array.from(users.values()).filter((u) => !u.deletedAt)),
    },
    dmsFolder: {
      findMany: jest.fn(async ({ where }) => {
        return Array.from(folders.values())
          .filter((f) => {
            if (where?.deletedAt === null && f.deletedAt !== null) return false;
            if (where?.path?.startsWith && !f.path.startsWith(where.path.startsWith)) {
              return false;
            }
            return true;
          })
          .map((f) => ({
            ...f,
            _count: {
              documents: Array.from(documents.values()).filter(
                (d) => !d.deletedAt && d.folderId === f.id,
              ).length,
            },
          }));
      }),
      findFirst: jest.fn(async ({ where }) => {
        const f = folders.get(where.id);
        if (!f) return null;
        if (where.deletedAt === null && f.deletedAt !== null) return null;
        return f;
      }),
      create: jest.fn(async ({ data }) => {
        const id = `fld-${folders.size + 1}`;
        const record = {
          id,
          name: data.name,
          slug: data.slug,
          description: data.description ?? null,
          parentId: data.parentId ?? null,
          path: data.path,
          department: data.department ?? null,
          isSystem: Boolean(data.isSystem),
          createdById: data.createdById,
          createdAt: new Date(),
          updatedAt: new Date(),
          deletedAt: null,
        };
        folders.set(id, record);
        return record;
      }),
      update: jest.fn(async ({ where, data }) => {
        const existing = folders.get(where.id);
        const updated = { ...existing, ...data, updatedAt: new Date() };
        folders.set(where.id, updated);
        return updated;
      }),
      updateMany: jest.fn(async ({ where, data }) => {
        let count = 0;
        for (const f of folders.values()) {
          if (where.id?.in && !where.id.in.includes(f.id)) continue;
          if (where.deletedAt === null && f.deletedAt !== null) continue;
          folders.set(f.id, { ...f, ...data });
          count++;
        }
        return { count };
      }),
    },
    dmsDocument: {
      findUnique: jest.fn(async ({ where }) => {
        for (const d of documents.values()) {
          if (where.code && d.code === where.code) return d;
          if (where.id && d.id === where.id) return d;
        }
        return null;
      }),
      findFirst: jest.fn(async ({ where }) => {
        const d = documents.get(where.id);
        if (!d) return null;
        if (where.deletedAt === null && d.deletedAt !== null) return null;
        const docVersions = Array.from(versions.values())
          .filter((v) => v.documentId === d.id && v.deletedAt === null)
          .sort((a, b) => b.versionNumber - a.versionNumber);
        return {
          ...d,
          folder: d.folderId ? folders.get(d.folderId) ?? null : null,
          owner: users.get(d.ownerId) ?? null,
          versions: docVersions,
        };
      }),
      findMany: jest.fn(async ({ where }) => {
        return Array.from(documents.values()).filter((d) => {
          if (where?.deletedAt === null && d.deletedAt !== null) return false;
          if (Array.isArray(where?.AND)) {
            return where.AND.every((cond: any) => {
              if ('folderId' in cond && d.folderId !== cond.folderId) return false;
              if (cond.category && d.category !== cond.category) return false;
              if (cond.status && d.status !== cond.status) return false;
              if (Array.isArray(cond.OR)) {
                return cond.OR.some((orItem: any) => {
                  if (orItem.ownerId && d.ownerId === orItem.ownerId) return true;
                  if (orItem.id?.in && orItem.id.in.includes(d.id)) return true;
                  if (orItem.folderId?.in && d.folderId && orItem.folderId.in.includes(d.folderId))
                    return true;
                  if (
                    orItem.title?.contains &&
                    d.title.toLowerCase().includes(orItem.title.contains.toLowerCase())
                  )
                    return true;
                  if (
                    orItem.code?.contains &&
                    d.code.toLowerCase().includes(orItem.code.contains.toLowerCase())
                  )
                    return true;
                  return false;
                });
              }
              return true;
            });
          }
          return true;
        });
      }),
      create: jest.fn(async ({ data }) => {
        const id = `doc-${documents.size + 1}`;
        const docRecord = {
          id,
          folderId: data.folderId ?? null,
          code: data.code,
          title: data.title,
          description: data.description ?? null,
          category: data.category,
          mimeType: data.mimeType,
          status: data.status,
          currentVersionLabel: data.currentVersionLabel,
          currentFileId: data.currentFileId,
          tags: data.tags ?? [],
          ownerId: data.ownerId,
          publishedAt: null,
          createdAt: new Date(),
          updatedAt: new Date(),
          deletedAt: null,
        };
        documents.set(id, docRecord);

        const createdVersions: any[] = [];
        if (data.versions?.create) {
          const vData = data.versions.create;
          const vId = `ver-${versions.size + 1}`;
          const vRecord = {
            id: vId,
            documentId: id,
            fileId: vData.fileId,
            fileVersionId: vData.fileVersionId,
            versionNumber: vData.versionNumber,
            versionLabel: vData.versionLabel,
            changeLog: vData.changeLog,
            contentMarkdown: vData.contentMarkdown,
            status: vData.status,
            isOfficial: vData.isOfficial,
            approvalRequestId: null,
            uploadedById: vData.uploadedById,
            publishedAt: null,
            createdAt: new Date(),
            updatedAt: new Date(),
            deletedAt: null,
          };
          versions.set(vId, vRecord);
          createdVersions.push(vRecord);
        }

        return {
          ...docRecord,
          folder: docRecord.folderId ? folders.get(docRecord.folderId) ?? null : null,
          owner: users.get(docRecord.ownerId) ?? null,
          versions: createdVersions,
        };
      }),
      update: jest.fn(async ({ where, data }) => {
        const existing = documents.get(where.id);
        const updated = { ...existing, ...data, updatedAt: new Date() };
        documents.set(where.id, updated);
        return updated;
      }),
      updateMany: jest.fn(async ({ where, data }) => {
        let count = 0;
        for (const d of documents.values()) {
          if (where.folderId?.in && !where.folderId.in.includes(d.folderId)) continue;
          if (where.deletedAt === null && d.deletedAt !== null) continue;
          documents.set(d.id, { ...d, ...data });
          count++;
        }
        return { count };
      }),
    },
    dmsDocumentVersion: {
      findFirst: jest.fn(async ({ where, orderBy }) => {
        let list = Array.from(versions.values()).filter((v) => {
          if (where.deletedAt === null && v.deletedAt !== null) return false;
          if (where.id && v.id !== where.id) return false;
          if (where.documentId && v.documentId !== where.documentId) return false;
          if (where.versionNumber !== undefined && v.versionNumber !== where.versionNumber)
            return false;
          if (
            where.approvalRequestId !== undefined &&
            v.approvalRequestId !== where.approvalRequestId
          )
            return false;
          return true;
        });
        if (orderBy?.versionNumber === 'desc') {
          list = list.sort((a, b) => b.versionNumber - a.versionNumber);
        }
        const match = list[0];
        if (!match) return null;
        return {
          ...match,
          document: documents.get(match.documentId),
          fileVersion: { id: match.fileVersionId, versionNumber: match.versionNumber },
          uploadedBy: users.get(match.uploadedById) ?? null,
        };
      }),
      create: jest.fn(async ({ data }) => {
        const id = `ver-${versions.size + 1}`;
        const record = {
          id,
          ...data,
          approvalRequestId: null,
          publishedAt: null,
          createdAt: new Date(),
          updatedAt: new Date(),
          deletedAt: null,
        };
        versions.set(id, record);
        return record;
      }),
      update: jest.fn(async ({ where, data }) => {
        const existing = versions.get(where.id);
        const updated = { ...existing, ...data, updatedAt: new Date() };
        versions.set(where.id, updated);
        return updated;
      }),
      updateMany: jest.fn(async ({ where, data }) => {
        let count = 0;
        for (const v of versions.values()) {
          if (where.documentId && v.documentId !== where.documentId) continue;
          if (where.id?.not && v.id === where.id.not) continue;
          if (where.isOfficial !== undefined && v.isOfficial !== where.isOfficial) continue;
          if (where.deletedAt === null && v.deletedAt !== null) continue;
          versions.set(v.id, { ...v, ...data });
          count++;
        }
        return { count };
      }),
    },
    resourceAcl: {
      findMany: jest.fn(async ({ where }) => {
        return acls.filter(
          (a) =>
            !a.deletedAt &&
            a.userId === where.userId &&
            where.resourceType.in.includes(a.resourceType),
        );
      }),
    },
    storedFile: {
      update: jest.fn(async () => ({})),
    },
  };

  let fileCounter = 0;
  const mockStorageService: any = {
    uploadBuffer: jest.fn(async (input) => {
      fileCounter++;
      return {
        file: { id: `file-${fileCounter}`, mimeType: input.mimeType },
        version: {
          id: `fv-${fileCounter}-1`,
          versionNumber: 1,
          versionLabel: input.versionLabel ?? 'v1.0',
          mimeType: input.mimeType,
        },
      };
    }),
    createPresignedUpload: jest.fn(async (dto) => {
      fileCounter++;
      return {
        file: { id: `file-${fileCounter}`, mimeType: dto.mimeType },
        version: {
          id: `fv-${fileCounter}-1`,
          versionNumber: 1,
          versionLabel: 'v1.0',
          mimeType: dto.mimeType,
        },
        uploadUrl: `https://minio.local/presigned-put/file-${fileCounter}/v1`,
      };
    }),
    uploadNewVersionBuffer: jest.fn(async (fileId, input) => {
      const vNum = 2;
      return {
        file: { id: fileId, mimeType: input.mimeType },
        version: {
          id: `fv-${fileId}-${vNum}`,
          versionNumber: vNum,
          versionLabel: input.versionLabel ?? `v${vNum}.0`,
          mimeType: input.mimeType,
        },
      };
    }),
    createPresignedNewVersion: jest.fn(async (fileId, dto) => {
      const vNum = 2;
      return {
        file: { id: fileId, mimeType: dto.mimeType },
        version: {
          id: `fv-${fileId}-${vNum}`,
          versionNumber: vNum,
          versionLabel: dto.versionLabel ?? `v${vNum}.0`,
          mimeType: dto.mimeType,
        },
        uploadUrl: `https://minio.local/presigned-put/${fileId}/v${vNum}`,
      };
    }),
    getPresignedDownloadUrl: jest.fn(async (fileId, opts) => ({
      fileId,
      fileName: 'policy.md',
      mimeType: 'text/markdown',
      versionNumber: opts?.versionNumber ?? 1,
      versionLabel: `v${opts?.versionNumber ?? 1}.0`,
      checksum: 'sha256-mock',
      sizeBytes: 128,
      s3Key: `dms/2026/${fileId}/v${opts?.versionNumber ?? 1}/policy.md`,
      downloadUrl: `https://minio.local/presigned-get/${fileId}?v=${opts?.versionNumber ?? 1}`,
      expiresIn: 3600,
    })),
  };

  const mockRbacService: any = {
    grantResourceAcl: jest.fn(async (dto, grantedById) => {
      const idx = acls.findIndex(
        (a) =>
          a.resourceType === dto.resourceType &&
          a.resourceId === dto.resourceId &&
          a.userId === dto.userId,
      );
      const entry = {
        id: `acl-${acls.length + 1}`,
        resourceType: dto.resourceType,
        resourceId: dto.resourceId,
        userId: dto.userId,
        accessLevel: dto.accessLevel,
        grantedById,
        deletedAt: null,
        user: users.get(dto.userId),
      };
      if (idx >= 0) {
        acls[idx] = entry;
      } else {
        acls.push(entry);
      }
      return entry;
    }),
    revokeResourceAcl: jest.fn(async (resourceType, resourceId, userId) => {
      const found = acls.find(
        (a) =>
          !a.deletedAt &&
          a.resourceType === resourceType &&
          a.resourceId === resourceId &&
          a.userId === userId,
      );
      if (!found) throw new NotFoundException('ACL entry not found');
      found.deletedAt = new Date();
      return found;
    }),
    listResourceAcls: jest.fn(async (resourceType, resourceId) =>
      acls.filter(
        (a) => !a.deletedAt && a.resourceType === resourceType && a.resourceId === resourceId,
      ),
    ),
  };

  const mockApprovalService: any = {
    createRequest: jest.fn(async (dto, requesterId) => ({
      id: 'apr-doc-1',
      entityType: dto.entityType,
      entityId: dto.entityId,
      title: dto.title,
      summary: dto.summary,
      status: ApprovalStatus.PENDING,
      currentStep: 1,
      totalSteps: 1,
      requesterId,
      context: dto.context,
    })),
  };

  beforeEach(() => {
    folders.clear();
    documents.clear();
    versions.clear();
    acls.length = 0;
    users.clear();
    fileCounter = 0;
    jest.clearAllMocks();

    users.set(ownerUser.id, {
      id: ownerUser.id,
      email: ownerUser.email,
      fullName: ownerUser.fullName,
      department: 'People & Talent',
      deletedAt: null,
    });
    users.set(devUser.id, {
      id: devUser.id,
      email: devUser.email,
      fullName: devUser.fullName,
      department: 'Engineering',
      deletedAt: null,
    });
    users.set(adminUser.id, {
      id: adminUser.id,
      email: adminUser.email,
      fullName: adminUser.fullName,
      department: 'Governance',
      deletedAt: null,
    });

    service = new DmsService(
      mockPrisma,
      mockStorageService,
      mockRbacService,
      mockApprovalService,
    );
  });

  it('creates nested folders with materialized paths, updates descendant paths, and blocks system folder deletion', async () => {
    const root = await service.createFolder(
      { name: 'Compliance & Governance', department: 'Security' },
      ownerUser,
    );
    expect(root.path).toBe('/compliance-governance');
    expect(mockRbacService.grantResourceAcl).toHaveBeenCalledWith(
      expect.objectContaining({
        resourceType: 'FOLDER',
        resourceId: root.id,
        userId: ownerUser.id,
        accessLevel: AccessLevel.ADMIN,
      }),
      ownerUser.id,
    );

    const child = await service.createFolder(
      { name: 'ISO 27001 Policies', parentId: root.id },
      ownerUser,
    );
    expect(child.path).toBe('/compliance-governance/iso-27001-policies');

    const listed = await service.listFolders();
    expect(listed.folders).toHaveLength(2);
    expect(listed.tree).toHaveLength(1);
    expect(listed.tree[0].children).toHaveLength(1);
    expect(listed.tree[0].children[0].id).toBe(child.id);

    // Rename root folder -> cascades materialized path to child
    const renamedRoot = await service.updateFolder(root.id, { name: 'Global Governance' });
    expect(renamedRoot.path).toBe('/global-governance');
    expect(folders.get(child.id)?.path).toBe('/global-governance/iso-27001-policies');

    // Prevent circular folder move
    await expect(
      service.updateFolder(root.id, { parentId: child.id }),
    ).rejects.toThrow(BadRequestException);

    // System folder cannot be deleted
    folders.set('fld-sys', {
      ...root,
      id: 'fld-sys',
      name: 'System Folder',
      path: '/system-folder',
      isSystem: true,
      deletedAt: null,
    });
    await expect(service.deleteFolder('fld-sys')).rejects.toThrow(BadRequestException);
  });

  it('enforces strict per-document ACL isolation on listDocuments and supports ACL sharing & revocation', async () => {
    const doc = await service.createDocument(
      {
        title: 'Incident Response Playbook',
        category: DocumentCategory.SOP,
        contentMarkdown: '# IR Playbook v1.0\nContain, eradicate, recover.',
      },
      ownerUser,
    );

    expect(doc.currentVersionLabel).toBe('v1.0');
    expect(doc.status).toBe(DocumentStatus.DRAFT);
    expect(mockStorageService.uploadBuffer).toHaveBeenCalledTimes(1);

    // Unshared developer sees 0 documents
    const devBeforeShare = await service.listDocuments({}, devUser);
    expect(devBeforeShare).toHaveLength(0);

    // Owner sees their document
    const ownerDocs = await service.listDocuments({}, ownerUser);
    expect(ownerDocs).toHaveLength(1);

    // Admin sees all documents
    const adminDocs = await service.listDocuments({}, adminUser);
    expect(adminDocs).toHaveLength(1);

    // Owner grants READ ACL to developer -> developer now sees the document
    await service.grantDocumentAcl(
      doc.id,
      { userId: devUser.id, accessLevel: AccessLevel.READ },
      ownerUser,
    );

    const devAfterShare = await service.listDocuments({}, devUser);
    expect(devAfterShare).toHaveLength(1);
    expect(devAfterShare[0].id).toBe(doc.id);

    // Owner cannot revoke their own owner access
    await expect(service.revokeDocumentAcl(doc.id, ownerUser.id)).rejects.toThrow(
      BadRequestException,
    );

    // Owner revokes developer access -> developer no longer sees document
    await service.revokeDocumentAcl(doc.id, devUser.id);
    const devAfterRevoke = await service.listDocuments({}, devUser);
    expect(devAfterRevoke).toHaveLength(0);
  });

  it('supports presigned uploads, multi-version progression (v1.0 -> v2.0), and version downloads', async () => {
    const createdPresigned = await service.createDocument(
      {
        title: 'SOC2 Audit Evidence Bundle',
        category: DocumentCategory.REPORT,
        fileName: 'soc2-bundle.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 512000,
      },
      ownerUser,
    );

    expect(createdPresigned.uploadUrl).toContain('https://minio.local/presigned-put/');
    expect(mockStorageService.createPresignedUpload).toHaveBeenCalledTimes(1);

    // Upload v2.0 via inline Markdown
    const v2 = await service.uploadNewVersion(
      createdPresigned.id,
      {
        fileName: 'soc2-summary-v2.md',
        mimeType: 'text/markdown',
        versionLabel: 'v2.0',
        contentMarkdown: '# SOC2 v2.0\nUpdated control matrix.',
        changeLog: 'Added CC6.1 access review evidence',
      },
      ownerUser,
    );

    expect(v2.versionNumber).toBe(2);
    expect(v2.versionLabel).toBe('v2.0');
    expect(v2.document.currentVersionLabel).toBe('v2.0');

    // Duplicate versionLabel must be rejected
    await expect(
      service.uploadNewVersion(
        createdPresigned.id,
        { versionLabel: 'v2.0', contentMarkdown: 'Duplicate' },
        ownerUser,
      ),
    ).rejects.toThrow(BadRequestException);

    // Download specific version returns presigned URL + inline markdown
    const dl = await service.getVersionDownload(createdPresigned.id, 2);
    expect(dl.downloadUrl).toContain('https://minio.local/presigned-get/');
    expect(dl.contentMarkdown).toBe('# SOC2 v2.0\nUpdated control matrix.');
  });

  it('triggers DOCUMENT approval workflow on publish and transitions to PUBLISHED or REJECTED on approval events', async () => {
    const doc = await service.createDocument(
      {
        title: 'Zero Trust Access Policy',
        category: DocumentCategory.POLICY,
        contentMarkdown: '# Zero Trust v1.0',
      },
      ownerUser,
    );

    const publishRes = await service.publishDocument(
      doc.id,
      { summary: 'Ready for Security Lead sign-off' },
      ownerUser,
    );

    expect(mockApprovalService.createRequest).toHaveBeenCalledWith(
      expect.objectContaining({
        entityType: ApprovalEntityType.DOCUMENT,
        entityId: doc.id,
        context: expect.objectContaining({
          documentId: doc.id,
          versionId: doc.versions[0].id,
          versionLabel: 'v1.0',
        }),
      }),
      ownerUser.id,
    );
    expect(publishRes.status).toBe(DocumentStatus.PENDING_APPROVAL);
    expect(publishRes.version.status).toBe(DocumentStatus.PENDING_APPROVAL);
    expect(publishRes.approvalRequestId).toBe('apr-doc-1');

    // Duplicate publish while PENDING_APPROVAL throws BadRequestException
    await expect(service.publishDocument(doc.id, {}, ownerUser)).rejects.toThrow(
      BadRequestException,
    );

    // Emit DOCUMENT_APPROVED event -> transitions document & version to PUBLISHED + isOfficial=true
    await service.handleDocumentApproved({
      requestId: 'apr-doc-1',
      workflowId: 'wf-doc',
      entityType: ApprovalEntityType.DOCUMENT,
      entityId: doc.id,
      status: ApprovalStatus.APPROVED,
      currentStep: 1,
      totalSteps: 1,
      requesterId: ownerUser.id,
      actorId: 'u-seclead',
      context: {
        documentId: doc.id,
        versionId: doc.versions[0].id,
        versionLabel: 'v1.0',
      },
      decidedAt: new Date('2026-12-01T10:00:00Z'),
    });

    const approvedDoc = await service.getDocumentById(doc.id);
    expect(approvedDoc.status).toBe(DocumentStatus.PUBLISHED);
    expect(approvedDoc.publishedAt).toEqual(new Date('2026-12-01T10:00:00Z'));
    expect(approvedDoc.versions[0].status).toBe(DocumentStatus.PUBLISHED);
    expect(approvedDoc.versions[0].isOfficial).toBe(true);

    // Upload v2.0, submit for publish, and test DOCUMENT_REJECTED transition
    const v2 = await service.uploadNewVersion(
      doc.id,
      { versionLabel: 'v2.0', contentMarkdown: '# Zero Trust v2.0 draft' },
      ownerUser,
    );
    await service.publishDocument(doc.id, { versionId: v2.id }, ownerUser);

    await service.handleDocumentRejected({
      requestId: 'apr-doc-1',
      workflowId: 'wf-doc',
      entityType: ApprovalEntityType.DOCUMENT,
      entityId: doc.id,
      status: ApprovalStatus.REJECTED,
      currentStep: 1,
      totalSteps: 1,
      requesterId: ownerUser.id,
      actorId: 'u-seclead',
      comment: 'Needs crypto key rotation section',
      context: {
        documentId: doc.id,
        versionId: v2.id,
        versionLabel: 'v2.0',
      },
    });

    const rejectedDoc = await service.getDocumentById(doc.id);
    expect(rejectedDoc.status).toBe(DocumentStatus.REJECTED);
    const v2AfterReject = rejectedDoc.versions.find((v: any) => v.id === v2.id);
    expect(v2AfterReject?.status).toBe(DocumentStatus.REJECTED);
    expect(v2AfterReject?.isOfficial).toBe(false);
  });
});
