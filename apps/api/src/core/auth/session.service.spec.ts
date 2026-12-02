import { UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { SessionService } from './session.service';

describe('SessionService (Refresh Token Rotation & Reuse Detection)', () => {
  let service: SessionService;
  let jwtService: JwtService;

  const sessionsDb = new Map<string, any>();
  const redisMap = new Map<string, string>();

  const mockPrisma = {
    session: {
      create: jest.fn(async ({ data }) => {
        const record = {
          ...data,
          revokedAt: null,
          revokedReason: null,
          deletedAt: null,
          lastUsedAt: new Date(),
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        sessionsDb.set(record.id, record);
        return record;
      }),
      findFirst: jest.fn(async ({ where }) => {
        if (where.id) {
          const s = sessionsDb.get(where.id);
          if (!s || (where.deletedAt === null && s.deletedAt !== null)) return null;
          if (where.revokedAt === null && s.revokedAt !== null) return null;
          return s;
        }
        return null;
      }),
      findMany: jest.fn(async ({ where }) => {
        return Array.from(sessionsDb.values()).filter((s) => {
          if (where.userId && s.userId !== where.userId) return false;
          if (where.familyId && s.familyId !== where.familyId) return false;
          if (where.revokedAt === null && s.revokedAt !== null) return false;
          if (where.id?.not && s.id === where.id.not) return false;
          return true;
        });
      }),
      update: jest.fn(async ({ where, data }) => {
        const existing = sessionsDb.get(where.id);
        const updated = { ...existing, ...data, updatedAt: new Date() };
        sessionsDb.set(where.id, updated);
        return updated;
      }),
      updateMany: jest.fn(async ({ where, data }) => {
        let count = 0;
        for (const [id, s] of sessionsDb.entries()) {
          const matchesFamily = where.familyId ? s.familyId === where.familyId : true;
          const matchesIds = where.id?.in ? where.id.in.includes(id) : true;
          const matchesRevoked = where.revokedAt === null ? s.revokedAt === null : true;
          if (matchesFamily && matchesIds && matchesRevoked) {
            sessionsDb.set(id, { ...s, ...data });
            count++;
          }
        }
        return { count };
      }),
    },
  };

  const mockRedis = {
    set: jest.fn(async (k: string, v: string) => {
      redisMap.set(k, v);
    }),
    get: jest.fn(async (k: string) => redisMap.get(k) ?? null),
    del: jest.fn(async (k: string) => {
      redisMap.delete(k);
    }),
  };

  beforeEach(() => {
    sessionsDb.clear();
    redisMap.clear();
    jest.clearAllMocks();

    jwtService = new JwtService();
    const configService = new ConfigService({
      JWT_REFRESH_SECRET: 'unit-test-refresh-secret',
      JWT_REFRESH_EXPIRES_DAYS: '7',
    });

    service = new SessionService(
      mockPrisma as any,
      mockRedis as any,
      jwtService,
      configService,
    );
  });

  it('creates a session with SHA-256 hashed refresh token in DB and Redis', async () => {
    const created = await service.createSession('user-1', {
      ipAddress: '10.0.0.5',
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0',
    });

    expect(created.sessionId).toBeDefined();
    expect(created.refreshToken).toBeDefined();

    const stored = sessionsDb.get(created.sessionId);
    expect(stored.refreshTokenHash).toBe(service.hashToken(created.refreshToken));
    expect(stored.refreshTokenHash).not.toBe(created.refreshToken);
    expect(stored.deviceName).toBe('Chrome on Windows');
    expect(redisMap.has(`session:refresh:${created.sessionId}`)).toBe(true);
  });

  it('rotates refresh token and invalidates the old refresh token against replay', async () => {
    const initial = await service.createSession('user-1', { ipAddress: '10.0.0.5' });

    const rotated = await service.rotateRefreshToken(initial.refreshToken, {
      ipAddress: '10.0.0.6',
    });

    expect(rotated.sessionId).toBe(initial.sessionId);
    expect(rotated.refreshToken).not.toBe(initial.refreshToken);

    // Replaying the old pre-rotation token must trigger reuse detection and revoke the family!
    await expect(
      service.rotateRefreshToken(initial.refreshToken, { ipAddress: '10.0.0.99' }),
    ).rejects.toThrow(UnauthorizedException);

    const sessionRecord = sessionsDb.get(initial.sessionId);
    expect(sessionRecord.revokedAt).not.toBeNull();
    expect(sessionRecord.revokedReason).toBe('REFRESH_TOKEN_REUSE_DETECTED');

    // Even the rotated token is now unusable because the compromised session family was revoked
    await expect(
      service.rotateRefreshToken(rotated.refreshToken),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('lists active sessions and revokes a specific session', async () => {
    const s1 = await service.createSession('user-1', { deviceName: 'Work Laptop' });
    const s2 = await service.createSession('user-1', { deviceName: 'Mobile Phone' });

    const active = await service.listUserSessions('user-1', s1.sessionId);
    expect(active).toHaveLength(2);
    expect(active.find((s) => s.id === s1.sessionId)?.isCurrent).toBe(true);
    expect(active.find((s) => s.id === s2.sessionId)?.isCurrent).toBe(false);

    await service.revokeSession(s2.sessionId, 'user-1');
    const afterRevoke = await service.listUserSessions('user-1', s1.sessionId);
    expect(afterRevoke).toHaveLength(1);
    expect(afterRevoke[0].id).toBe(s1.sessionId);
  });
});
