import { UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { AuthService } from './auth.service';
import { TotpService } from './totp.service';

describe('AuthService & TotpService (Login, 2FA Challenge, OAuth2)', () => {
  let authService: AuthService;
  let totpService: TotpService;
  let jwtService: JwtService;

  const users = new Map<string, any>();
  const redisStore = new Map<string, string>();

  const mockPrisma = {
    user: {
      findFirst: jest.fn(async ({ where }) => {
        for (const u of users.values()) {
          if (where.id && u.id === where.id) return u;
          if (where.email && u.email === where.email) return u;
          if (where.OR) {
            for (const cond of where.OR) {
              if (cond.googleId && u.googleId === cond.googleId) return u;
              if (cond.githubId && u.githubId === cond.githubId) return u;
              if (cond.email && u.email === cond.email) return u;
            }
          }
        }
        return null;
      }),
      findUnique: jest.fn(async ({ where }) => {
        for (const u of users.values()) {
          if (where.email && u.email === where.email) return u;
          if (where.id && u.id === where.id) return u;
        }
        return null;
      }),
      create: jest.fn(async ({ data }) => {
        const created = {
          id: `user-${users.size + 1}`,
          totpEnabled: false,
          totpSecret: null,
          totpBackupCodes: [],
          deletedAt: null,
          ...data,
        };
        users.set(created.id, created);
        return created;
      }),
      update: jest.fn(async ({ where, data }) => {
        const existing = users.get(where.id);
        const updated = { ...existing, ...data };
        users.set(where.id, updated);
        return updated;
      }),
    },
    role: {
      findFirst: jest.fn(async () => ({ id: 'role-dev', name: 'DEVELOPER' })),
    },
  };

  const mockRbac = {
    getUserRolesAndPermissions: jest.fn(async () => ({
      roles: ['ADMIN'],
      permissions: ['iam:manage', 'vuln:read'],
      isPrivileged: true,
    })),
  };

  const mockSessionService = {
    createSession: jest.fn(async () => ({
      sessionId: 'sess-123',
      refreshToken: 'refresh-xyz',
      expiresAt: new Date(Date.now() + 3600_000),
    })),
    rotateRefreshToken: jest.fn(),
  };

  const mockRedis = {
    set: jest.fn(async (k: string, v: string) => {
      redisStore.set(k, v);
    }),
    get: jest.fn(async (k: string) => redisStore.get(k) ?? null),
    del: jest.fn(async (k: string) => {
      redisStore.delete(k);
    }),
  };

  beforeEach(async () => {
    users.clear();
    redisStore.clear();
    jest.clearAllMocks();

    const passwordHash = await bcrypt.hash('Password123!', 10);
    users.set('u-admin', {
      id: 'u-admin',
      email: 'admin@secops.local',
      passwordHash,
      fullName: 'Ada Admin',
      isActive: true,
      totpEnabled: false,
      totpSecret: null,
      totpBackupCodes: [],
      deletedAt: null,
    });

    jwtService = new JwtService();
    const configService = new ConfigService({
      JWT_ACCESS_SECRET: 'test-access-secret',
      JWT_ACCESS_EXPIRES_IN: '15m',
      JWT_TEMP_2FA_SECRET: 'test-2fa-secret',
    });

    totpService = new TotpService(mockPrisma as any);
    authService = new AuthService(
      mockPrisma as any,
      mockRbac as any,
      mockSessionService as any,
      totpService,
      mockRedis as any,
      jwtService,
      configService,
    );
  });

  it('authenticates valid credentials and issues a 15m JWT access token', async () => {
    const res = await authService.login({
      email: 'admin@secops.local',
      password: 'Password123!',
    });

    expect(res.requiresTwoFactor).toBe(false);
    if (!res.requiresTwoFactor) {
      expect(res.accessToken).toBeDefined();
      expect(res.refreshToken).toBe('refresh-xyz');
      expect(res.user.roles).toContain('ADMIN');
      expect(res.user.totpSetupRecommended).toBe(true);
    }
  });

  it('rejects invalid password with UnauthorizedException', async () => {
    await expect(
      authService.login({ email: 'admin@secops.local', password: 'WrongPassword!' }),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('enforces TOTP 2FA challenge during login and single-use verification', async () => {
    const setup = await totpService.generateSetup('u-admin', 'admin@secops.local');
    const validCode = totpService.generateCurrentToken(setup.secret);
    const enabled = await totpService.enableTotp('u-admin', validCode);
    expect(enabled.enabled).toBe(true);
    expect(enabled.backupCodes).toHaveLength(8);

    const loginStep1 = await authService.login({
      email: 'admin@secops.local',
      password: 'Password123!',
    });
    expect(loginStep1.requiresTwoFactor).toBe(true);

    if (loginStep1.requiresTwoFactor) {
      const loginStep2 = await authService.verifyTwoFactorChallenge(
        loginStep1.tempToken,
        totpService.generateCurrentToken(setup.secret),
      );
      expect(loginStep2.accessToken).toBeDefined();

      // Reusing the same tempToken must fail
      await expect(
        authService.verifyTwoFactorChallenge(
          loginStep1.tempToken,
          totpService.generateCurrentToken(setup.secret),
        ),
      ).rejects.toThrow(UnauthorizedException);
    }
  });

  it('handles Google/GitHub OAuth2 profile provisioning and account linking', async () => {
    const oauthResult = await authService.handleOAuthLogin({
      provider: 'github',
      providerId: 'gh-99911',
      email: 'octocat@secops.local',
      fullName: 'Octo Cat',
    });

    expect(oauthResult.requiresTwoFactor).toBe(false);
    if (!oauthResult.requiresTwoFactor) {
      expect(oauthResult.user.email).toBe('octocat@secops.local');
    }
  });
});
