import { ConfigService } from '@nestjs/config';
import { StorageService } from './storage.service';

describe('StorageService (MinIO Presigned Upload/Download & File Versioning)', () => {
  let service: StorageService;

  const filesDb = new Map<string, any>();
  const versionsDb: any[] = [];

  const mockPrisma = {
    storedFile: {
      create: jest.fn(async ({ data }) => {
        const versionRec = {
          id: `ver-${versionsDb.length + 1}`,
          fileId: data.id,
          ...data.versions.create,
          deletedAt: null,
        };
        versionsDb.push(versionRec);
        const fileRec = {
          ...data,
          deletedAt: null,
          versions: [versionRec],
        };
        filesDb.set(data.id, fileRec);
        return fileRec;
      }),
      findFirst: jest.fn(async ({ where }) => {
        const f = filesDb.get(where.id);
        if (!f || f.deletedAt !== null) return null;
        return {
          ...f,
          versions: versionsDb
            .filter((v) => v.fileId === f.id && v.deletedAt === null)
            .sort((a, b) => b.versionNumber - a.versionNumber),
        };
      }),
      update: jest.fn(async ({ where, data }) => {
        const existing = filesDb.get(where.id);
        const updated = { ...existing, ...data };
        filesDb.set(where.id, updated);
        return updated;
      }),
    },
    fileVersion: {
      create: jest.fn(async ({ data }) => {
        const rec = { id: `ver-${versionsDb.length + 1}`, ...data, deletedAt: null };
        versionsDb.push(rec);
        return rec;
      }),
      findUnique: jest.fn(async ({ where }) => {
        return (
          versionsDb.find(
            (v) =>
              v.fileId === where.fileId_versionNumber.fileId &&
              v.versionNumber === where.fileId_versionNumber.versionNumber,
          ) ?? null
        );
      }),
      updateMany: jest.fn(async ({ where, data }) => {
        for (const v of versionsDb) {
          if (v.fileId === where.fileId) Object.assign(v, data);
        }
      }),
    },
    $transaction: jest.fn(async (ops: any[]) => Promise.all(ops)),
  };

  beforeEach(() => {
    filesDb.clear();
    versionsDb.length = 0;

    const config = new ConfigService({
      MINIO_ENDPOINT: 'localhost',
      MINIO_PORT: '9000',
      MINIO_USE_SSL: 'false',
      MINIO_ACCESS_KEY: 'minioadmin',
      MINIO_SECRET_KEY: 'minioadmin123',
      MINIO_BUCKET: 'secops-files',
    });

    service = new StorageService(mockPrisma as any, config);

    jest.spyOn(service.getClient(), 'bucketExists').mockResolvedValue(true);
    jest
      .spyOn(service.getClient(), 'presignedPutObject')
      .mockImplementation(async (bucket, key) => `http://localhost:9000/${bucket}/${key}?put=1`);
    jest
      .spyOn(service.getClient(), 'presignedGetObject')
      .mockImplementation(async (bucket, key) => `http://localhost:9000/${bucket}/${key}?get=1`);
  });

  it('creates v1.0 presigned upload, increments to v2.0, and resolves version-specific download URLs', async () => {
    const v1 = await service.createPresignedUpload(
      {
        fileName: 'pentest-report.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 10240,
        module: 'DMS',
      },
      'u-seclead',
    );

    expect(v1.version.versionNumber).toBe(1);
    expect(v1.version.versionLabel).toBe('v1.0');
    expect(v1.uploadUrl).toContain('?put=1');

    const v2 = await service.createPresignedNewVersion(
      v1.file.id,
      {
        fileName: 'pentest-report-final.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 20480,
        versionLabel: 'v2.0',
        changeNote: 'Added executive summary',
      },
      'u-seclead',
    );

    expect(v2.version.versionNumber).toBe(2);
    expect(v2.version.versionLabel).toBe('v2.0');
    expect(v2.file.currentVersion).toBe(2);

    const latestDownload = await service.getPresignedDownloadUrl(v1.file.id);
    expect(latestDownload.versionNumber).toBe(2);
    expect(latestDownload.downloadUrl).toContain('/v2/');

    const v1Download = await service.getPresignedDownloadUrl(v1.file.id, {
      versionNumber: 1,
    });
    expect(v1Download.versionNumber).toBe(1);
    expect(v1Download.downloadUrl).toContain('/v1/');
  });
});
