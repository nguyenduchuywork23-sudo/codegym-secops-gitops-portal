import { UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { PipelineStatus, SystemSyncStatus } from '@prisma/client';
import { createHmac } from 'crypto';
import { GiteaBridgeService } from './gitea-bridge.service';
import { CORPORATE_DEPARTMENTS } from './gitea.constants';

describe('GiteaBridgeService', () => {
  let service: GiteaBridgeService;
  let prismaMock: any;
  let configMock: ConfigService;
  let emitterMock: EventEmitter2;
  const originalFetch = global.fetch;

  beforeEach(() => {
    prismaMock = {
      department: {
        upsert: jest.fn().mockImplementation(({ create }) =>
          Promise.resolve({ id: `dept-${create.code}`, ...create }),
        ),
        findMany: jest.fn().mockResolvedValue(
          CORPORATE_DEPARTMENTS.map((d, idx) => ({
            id: `dept-${idx + 1}`,
            ...d,
            giteaOrgId: null,
          })),
        ),
        findFirst: jest.fn(),
        update: jest.fn().mockImplementation(({ where, data }) =>
          Promise.resolve({
            id: where.id,
            code: 'ENG-PROD',
            name: 'Product Engineering',
            workspacePath: '/ws/eng',
            giteaOrgName: 'eng-prod',
            ...data,
          }),
        ),
      },
      gitRepository: {
        findUnique: jest.fn(),
        findMany: jest.fn(),
        upsert: jest.fn(),
        update: jest.fn(),
      },
      gitPullRequest: {
        upsert: jest.fn(),
      },
      managedSystem: {
        findMany: jest.fn().mockResolvedValue([]),
        update: jest.fn(),
      },
      ciCdPipeline: {
        create: jest.fn(),
      },
      user: {
        findFirst: jest.fn(),
        update: jest.fn(),
      },
    };

    configMock = {
      get: jest.fn((key: string, fallback?: any) => {
        const env: Record<string, string> = {
          GITEA_URL: 'http://localhost:3002',
          GITEA_ADMIN_USER: 'secopsadmin',
          GITEA_ADMIN_PASSWORD: 'SecOpsGitAdmin123!',
          GITEA_ADMIN_TOKEN: 'test-gitea-token-40chars',
          GITEA_WEBHOOK_SECRET: 'unit-test-webhook-secret',
          GITEA_WEBHOOK_TARGET_URL: 'http://host.docker.internal:4000/api/gitea/webhooks',
        };
        return env[key] ?? fallback;
      }),
    } as unknown as ConfigService;

    emitterMock = {
      emitAsync: jest.fn().mockResolvedValue([]),
    } as unknown as EventEmitter2;

    service = new GiteaBridgeService(prismaMock, configMock, emitterMock);
  });

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it('syncs all 6 Corporate Departments 1-to-1 with 6 Gitea Organizations', async () => {
    let orgCounter = 10;
    global.fetch = jest.fn().mockImplementation(async (url: string, init?: RequestInit) => {
      if (init?.method === 'GET' && url.includes('/api/v1/orgs/')) {
        return { ok: false, status: 404, text: async () => 'not found' } as any;
      }
      if (init?.method === 'POST' && url.endsWith('/api/v1/orgs')) {
        orgCounter += 1;
        return {
          ok: true,
          status: 201,
          json: async () => ({ id: orgCounter, username: 'org' }),
        } as any;
      }
      return { ok: true, status: 200, json: async () => ({}) } as any;
    });

    const result = await service.syncDepartmentsToOrgs();

    expect(result.syncedCount).toBe(6);
    expect(prismaMock.department.upsert).toHaveBeenCalledTimes(6);
    expect(prismaMock.department.update).toHaveBeenCalledTimes(6);
    expect(emitterMock.emitAsync).toHaveBeenCalledTimes(1);
  });

  it('fetches decoded UTF-8 file content and commit unified diff from Gitea REST API', async () => {
    const encodedTs = Buffer.from('export const ok = true;\n', 'utf8').toString('base64');

    global.fetch = jest.fn().mockImplementation(async (url: string) => {
      if (url.includes('/contents/src/index.ts')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            name: 'index.ts',
            path: 'src/index.ts',
            sha: 'abc1234',
            size: 24,
            encoding: 'base64',
            content: encodedTs,
          }),
        } as any;
      }
      if (url.endsWith('.diff')) {
        return {
          ok: true,
          status: 200,
          text: async () => 'diff --git a/src/index.ts b/src/index.ts\n+export const ok = true;\n',
        } as any;
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          sha: 'abc1234',
          commit: { message: 'feat: initial commit' },
          files: [{ filename: 'src/index.ts', additions: 1, deletions: 0 }],
        }),
      } as any;
    });

    const blob = await service.getRepoFileContent('eng-prod', 'core-payment-gateway', 'src/index.ts');
    expect(blob.content).toBe('export const ok = true;\n');

    const diff = await service.getCommitDiff('eng-prod', 'core-payment-gateway', 'abc1234');
    expect(diff.diff).toContain('+export const ok = true;');
    expect(diff.files).toHaveLength(1);
  });

  it('verifies HMAC-SHA256 webhook signature, creates CiCdPipeline, and marks ManagedSystem OUT_OF_SYNC', async () => {
    const payload = {
      ref: 'refs/heads/main',
      after: '9f8e7d6c5b4a32109f8e7d6c5b4a32109f8e7d6c',
      repository: { full_name: 'eng-prod/core-payment-gateway' },
      head_commit: { message: 'fix(acl): enforce invoice check' },
    };
    const rawBody = JSON.stringify(payload);
    const validSig = createHmac('sha256', 'unit-test-webhook-secret')
      .update(rawBody, 'utf8')
      .digest('hex');

    prismaMock.gitRepository.findUnique.mockResolvedValue({
      id: 'repo-uuid-1',
      fullName: 'eng-prod/core-payment-gateway',
      departmentId: 'dept-eng',
      defaultBranch: 'main',
    });
    prismaMock.managedSystem.findMany.mockResolvedValue([
      {
        id: 'sys-1',
        targetBranch: 'main',
        liveCommitSha: '1111111111111111111111111111111111111111',
      },
    ]);
    prismaMock.ciCdPipeline.create.mockResolvedValue({
      id: 'pipe-uuid-1',
      code: 'PIPE-2026-TEST01',
      status: PipelineStatus.SUCCESS,
    });

    await expect(
      service.handleWebhook('push', payload, 'deadbeef0000', rawBody),
    ).rejects.toThrow(UnauthorizedException);

    const res = await service.handleWebhook('push', payload, validSig, rawBody);
    expect(res.event).toBe('push');
    expect(res.pipelineCode).toBe('PIPE-2026-TEST01');
    expect(prismaMock.managedSystem.update).toHaveBeenCalledWith({
      where: { id: 'sys-1' },
      data: {
        desiredCommitSha: payload.after,
        syncStatus: SystemSyncStatus.OUT_OF_SYNC,
      },
    });
  });
});
