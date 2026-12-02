import { Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'crypto';
import { PrismaService } from '../database/prisma.service';
import { RedisService } from '../redis/redis.service';

export interface RefreshTokenPayload {
  sub: string;
  sid: string;
  fid: string;
  jti: string;
  type: 'refresh';
}

export interface SessionClientMeta {
  ipAddress?: string;
  userAgent?: string;
  deviceName?: string;
}

@Injectable()
export class SessionService {
  private readonly refreshSecret: string;
  private readonly refreshExpiresDays: number;

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {
    this.refreshSecret = this.configService.get<string>(
      'JWT_REFRESH_SECRET',
      'secops-super-secret-jwt-refresh-key-change-in-prod-2026',
    );
    this.refreshExpiresDays = Number(
      this.configService.get<string>('JWT_REFRESH_EXPIRES_DAYS', '7'),
    );
  }

  hashToken(rawToken: string): string {
    return createHash('sha256').update(rawToken).digest('hex');
  }

  private safeEqualHex(a: string, b: string): boolean {
    const bufA = Buffer.from(a, 'utf8');
    const bufB = Buffer.from(b, 'utf8');
    if (bufA.length !== bufB.length) return false;
    return timingSafeEqual(bufA, bufB);
  }

  parseDeviceName(userAgent?: string, explicitName?: string): string {
    if (explicitName?.trim()) return explicitName.trim();
    if (!userAgent) return 'Unknown Device';
    const ua = userAgent.toLowerCase();
    const browser = ua.includes('edg/')
      ? 'Edge'
      : ua.includes('chrome/')
        ? 'Chrome'
        : ua.includes('firefox/')
          ? 'Firefox'
          : ua.includes('safari/')
            ? 'Safari'
            : ua.includes('curl')
              ? 'cURL CLI'
              : 'Web Client';
    const os = ua.includes('windows')
      ? 'Windows'
      : ua.includes('mac os')
        ? 'macOS'
        : ua.includes('linux')
          ? 'Linux'
          : ua.includes('iphone') || ua.includes('ipad')
            ? 'iOS'
            : ua.includes('android')
              ? 'Android'
              : 'OS';
    return `${browser} on ${os}`;
  }

  private signRefreshJwt(payload: RefreshTokenPayload): string {
    return this.jwtService.sign(payload, {
      secret: this.refreshSecret,
      expiresIn: `${this.refreshExpiresDays}d`,
    });
  }

  private redisSessionKey(sessionId: string): string {
    return `session:refresh:${sessionId}`;
  }

  async createSession(
    userId: string,
    meta: SessionClientMeta = {},
  ): Promise<{ sessionId: string; refreshToken: string; expiresAt: Date }> {
    const sessionId = randomUUID();
    const familyId = randomUUID();
    const jti = randomBytes(16).toString('hex');
    const ttlSeconds = this.refreshExpiresDays * 24 * 60 * 60;
    const expiresAt = new Date(Date.now() + ttlSeconds * 1000);

    const refreshToken = this.signRefreshJwt({
      sub: userId,
      sid: sessionId,
      fid: familyId,
      jti,
      type: 'refresh',
    });
    const refreshTokenHash = this.hashToken(refreshToken);

    await this.prisma.session.create({
      data: {
        id: sessionId,
        userId,
        familyId,
        refreshTokenHash,
        ipAddress: meta.ipAddress ?? null,
        userAgent: meta.userAgent ?? null,
        deviceName: this.parseDeviceName(meta.userAgent, meta.deviceName),
        expiresAt,
      },
    });

    await this.redis.set(
      this.redisSessionKey(sessionId),
      JSON.stringify({
        userId,
        familyId,
        refreshTokenHash,
        expiresAt: expiresAt.toISOString(),
      }),
      ttlSeconds,
    );

    return { sessionId, refreshToken, expiresAt };
  }

  async rotateRefreshToken(
    incomingToken: string,
    meta: SessionClientMeta = {},
  ): Promise<{
    userId: string;
    sessionId: string;
    refreshToken: string;
    expiresAt: Date;
  }> {
    let decoded: RefreshTokenPayload;
    try {
      decoded = this.jwtService.verify<RefreshTokenPayload>(incomingToken, {
        secret: this.refreshSecret,
      });
    } catch {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }

    if (decoded.type !== 'refresh' || !decoded.sid || !decoded.sub) {
      throw new UnauthorizedException('Malformed refresh token');
    }

    const session = await this.prisma.session.findFirst({
      where: { id: decoded.sid, deletedAt: null },
    });

    if (!session) {
      throw new UnauthorizedException('Session not found');
    }

    const incomingHash = this.hashToken(incomingToken);

    // Reuse detection: if session already revoked OR hash mismatch (replay of an older token in family)
    if (session.revokedAt || !this.safeEqualHex(session.refreshTokenHash, incomingHash)) {
      await this.revokeSessionFamily(session.familyId, 'REFRESH_TOKEN_REUSE_DETECTED');
      throw new UnauthorizedException('Refresh token reuse detected — session family revoked');
    }

    if (session.expiresAt <= new Date()) {
      await this.revokeSession(session.id, session.userId, 'EXPIRED');
      throw new UnauthorizedException('Session expired');
    }

    // Rotate refresh token within same session & family
    const nextJti = randomBytes(16).toString('hex');
    const ttlSeconds = this.refreshExpiresDays * 24 * 60 * 60;
    const nextExpiresAt = new Date(Date.now() + ttlSeconds * 1000);

    const nextRefreshToken = this.signRefreshJwt({
      sub: session.userId,
      sid: session.id,
      fid: session.familyId,
      jti: nextJti,
      type: 'refresh',
    });
    const nextHash = this.hashToken(nextRefreshToken);

    await this.prisma.session.update({
      where: { id: session.id },
      data: {
        refreshTokenHash: nextHash,
        lastUsedAt: new Date(),
        expiresAt: nextExpiresAt,
        ipAddress: meta.ipAddress ?? session.ipAddress,
        userAgent: meta.userAgent ?? session.userAgent,
      },
    });

    await this.redis.set(
      this.redisSessionKey(session.id),
      JSON.stringify({
        userId: session.userId,
        familyId: session.familyId,
        refreshTokenHash: nextHash,
        expiresAt: nextExpiresAt.toISOString(),
      }),
      ttlSeconds,
    );

    return {
      userId: session.userId,
      sessionId: session.id,
      refreshToken: nextRefreshToken,
      expiresAt: nextExpiresAt,
    };
  }

  async isSessionActive(sessionId: string): Promise<boolean> {
    const cached = await this.redis.get(this.redisSessionKey(sessionId));
    if (cached) {
      return true;
    }

    const session = await this.prisma.session.findFirst({
      where: {
        id: sessionId,
        revokedAt: null,
        deletedAt: null,
        expiresAt: { gt: new Date() },
      },
      select: { id: true },
    });
    return Boolean(session);
  }

  async listUserSessions(userId: string, currentSessionId?: string) {
    const sessions = await this.prisma.session.findMany({
      where: {
        userId,
        revokedAt: null,
        deletedAt: null,
        expiresAt: { gt: new Date() },
      },
      orderBy: { lastUsedAt: 'desc' },
    });

    return sessions.map((s) => ({
      id: s.id,
      deviceName: s.deviceName ?? 'Unknown Device',
      userAgent: s.userAgent,
      ipAddress: s.ipAddress ?? 'Unknown IP',
      lastUsedAt: s.lastUsedAt,
      expiresAt: s.expiresAt,
      createdAt: s.createdAt,
      isCurrent: s.id === currentSessionId,
    }));
  }

  async revokeSession(sessionId: string, userId: string, reason = 'USER_REVOKED') {
    const session = await this.prisma.session.findFirst({
      where: { id: sessionId, userId, deletedAt: null },
    });

    if (!session) {
      throw new NotFoundException('Session not found');
    }

    await this.prisma.session.update({
      where: { id: session.id },
      data: {
        revokedAt: new Date(),
        revokedReason: reason,
      },
    });

    await this.redis.del(this.redisSessionKey(session.id));
    return { revoked: true, sessionId: session.id };
  }

  async revokeOtherSessions(userId: string, keepSessionId?: string) {
    const sessions = await this.prisma.session.findMany({
      where: {
        userId,
        revokedAt: null,
        deletedAt: null,
        ...(keepSessionId ? { id: { not: keepSessionId } } : {}),
      },
      select: { id: true },
    });

    if (sessions.length > 0) {
      await this.prisma.session.updateMany({
        where: { id: { in: sessions.map((s) => s.id) } },
        data: {
          revokedAt: new Date(),
          revokedReason: 'REVOKE_OTHER_SESSIONS',
        },
      });

      for (const s of sessions) {
        await this.redis.del(this.redisSessionKey(s.id));
      }
    }

    return { revokedCount: sessions.length };
  }

  async revokeSessionFamily(familyId: string, reason: string) {
    const familySessions = await this.prisma.session.findMany({
      where: { familyId, revokedAt: null },
      select: { id: true },
    });

    if (familySessions.length > 0) {
      await this.prisma.session.updateMany({
        where: { familyId, revokedAt: null },
        data: {
          revokedAt: new Date(),
          revokedReason: reason,
        },
      });

      for (const s of familySessions) {
        await this.redis.del(this.redisSessionKey(s.id));
      }
    }
  }
}
