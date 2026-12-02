import {
  ConflictException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { randomUUID } from 'crypto';
import { AuthenticatedUser } from '../common/types/authenticated-user.interface';
import { PrismaService } from '../database/prisma.service';
import { RbacService } from '../rbac/rbac.service';
import { RedisService } from '../redis/redis.service';
import { LoginDto, RegisterUserDto } from './dto/login.dto';
import { SessionClientMeta, SessionService } from './session.service';
import { TotpService } from './totp.service';

export interface AccessJwtPayload {
  sub: string;
  email: string;
  fullName: string;
  roles: string[];
  permissions: string[];
  sid: string;
  totpEnabled: boolean;
  isPrivileged: boolean;
  type: 'access';
}

export interface TempTwoFactorPayload {
  sub: string;
  email: string;
  jti: string;
  purpose: '2fa_challenge';
}

export interface OAuthProfileInput {
  provider: 'google' | 'github';
  providerId: string;
  email: string;
  fullName: string;
  avatarUrl?: string;
}

@Injectable()
export class AuthService {
  private readonly accessSecret: string;
  private readonly accessExpiresIn: string;
  private readonly temp2faSecret: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly rbacService: RbacService,
    private readonly sessionService: SessionService,
    private readonly totpService: TotpService,
    private readonly redisService: RedisService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {
    this.accessSecret = this.configService.get<string>(
      'JWT_ACCESS_SECRET',
      'secops-super-secret-jwt-access-key-change-in-prod-2026',
    );
    this.accessExpiresIn = this.configService.get<string>('JWT_ACCESS_EXPIRES_IN', '15m');
    this.temp2faSecret = this.configService.get<string>(
      'JWT_TEMP_2FA_SECRET',
      'secops-super-secret-jwt-2fa-challenge-key-2026',
    );
  }

  async login(dto: LoginDto, clientMeta: SessionClientMeta = {}) {
    const email = dto.email.trim().toLowerCase();
    const user = await this.prisma.user.findFirst({
      where: { email, deletedAt: null },
    });

    if (!user || !user.passwordHash) {
      throw new UnauthorizedException('Invalid email or password');
    }

    if (!user.isActive) {
      throw new ForbiddenException('Account is disabled');
    }

    const passwordValid = await bcrypt.compare(dto.password, user.passwordHash);
    if (!passwordValid) {
      throw new UnauthorizedException('Invalid email or password');
    }

    if (user.totpEnabled) {
      const tempToken = await this.issueTempTwoFactorChallenge(user.id, user.email, clientMeta);
      return {
        requiresTwoFactor: true as const,
        tempToken,
        message: 'Two-factor authentication code required',
      };
    }

    return this.finalizeAuthenticatedSession(user.id, {
      ...clientMeta,
      deviceName: dto.deviceName ?? clientMeta.deviceName,
    });
  }

  async verifyTwoFactorChallenge(
    tempToken: string,
    code: string,
    clientMeta: SessionClientMeta = {},
  ) {
    let payload: TempTwoFactorPayload;
    try {
      payload = this.jwtService.verify<TempTwoFactorPayload>(tempToken, {
        secret: this.temp2faSecret,
      });
    } catch {
      throw new UnauthorizedException('Invalid or expired 2FA challenge token');
    }

    if (payload.purpose !== '2fa_challenge' || !payload.jti) {
      throw new UnauthorizedException('Malformed 2FA challenge token');
    }

    const challengeKey = `auth:2fa_challenge:${payload.jti}`;
    const storedMetaRaw = await this.redisService.get(challengeKey);
    if (!storedMetaRaw) {
      throw new UnauthorizedException('2FA challenge has expired or already been used');
    }

    const codeValid = await this.totpService.verifyUserTotpOrBackup(payload.sub, code);
    if (!codeValid) {
      throw new UnauthorizedException('Invalid two-factor authentication code');
    }

    // Consume single-use challenge
    await this.redisService.del(challengeKey);

    let savedMeta: SessionClientMeta = {};
    try {
      savedMeta = JSON.parse(storedMetaRaw);
    } catch {
      savedMeta = {};
    }

    return this.finalizeAuthenticatedSession(payload.sub, {
      ipAddress: clientMeta.ipAddress ?? savedMeta.ipAddress,
      userAgent: clientMeta.userAgent ?? savedMeta.userAgent,
      deviceName: clientMeta.deviceName ?? savedMeta.deviceName,
    });
  }

  async handleOAuthLogin(profile: OAuthProfileInput, clientMeta: SessionClientMeta = {}) {
    const email = profile.email.trim().toLowerCase();
    const providerField = profile.provider === 'google' ? 'googleId' : 'githubId';

    let user = await this.prisma.user.findFirst({
      where: {
        deletedAt: null,
        OR: [{ [providerField]: profile.providerId }, { email }],
      },
    });

    if (!user) {
      const defaultRole = await this.prisma.role.findFirst({
        where: { name: 'DEVELOPER', deletedAt: null },
      });

      user = await this.prisma.user.create({
        data: {
          email,
          fullName: profile.fullName || email.split('@')[0],
          avatarUrl: profile.avatarUrl ?? null,
          [providerField]: profile.providerId,
          emailVerified: true,
          isActive: true,
          ...(defaultRole
            ? {
                userRoles: {
                  create: [{ roleId: defaultRole.id }],
                },
              }
            : {}),
        },
      });
    } else if (!user[providerField]) {
      user = await this.prisma.user.update({
        where: { id: user.id },
        data: {
          [providerField]: profile.providerId,
          avatarUrl: user.avatarUrl ?? profile.avatarUrl ?? null,
          emailVerified: true,
        },
      });
    }

    if (!user.isActive) {
      throw new ForbiddenException('Account is disabled');
    }

    if (user.totpEnabled) {
      const tempToken = await this.issueTempTwoFactorChallenge(user.id, user.email, clientMeta);
      return {
        requiresTwoFactor: true as const,
        tempToken,
      };
    }

    return this.finalizeAuthenticatedSession(user.id, clientMeta);
  }

  async refresh(incomingRefreshToken: string, clientMeta: SessionClientMeta = {}) {
    const rotated = await this.sessionService.rotateRefreshToken(incomingRefreshToken, clientMeta);
    const { accessToken, userProfile } = await this.buildAccessTokenForUser(
      rotated.userId,
      rotated.sessionId,
    );

    return {
      accessToken,
      refreshToken: rotated.refreshToken,
      expiresAt: rotated.expiresAt,
      user: userProfile,
    };
  }

  async registerUser(dto: RegisterUserDto) {
    const email = dto.email.trim().toLowerCase();
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing && !existing.deletedAt) {
      throw new ConflictException('A user with this email already exists');
    }

    const passwordHash = await bcrypt.hash(dto.password, 10);
    const defaultRole = await this.prisma.role.findFirst({
      where: { name: 'DEVELOPER', deletedAt: null },
    });

    const user = await this.prisma.user.create({
      data: {
        email,
        passwordHash,
        fullName: dto.fullName,
        department: dto.department ?? null,
        isActive: true,
        emailVerified: true,
        ...(defaultRole
          ? {
              userRoles: {
                create: [{ roleId: defaultRole.id }],
              },
            }
          : {}),
      },
    });

    const rbac = await this.rbacService.getUserRolesAndPermissions(user.id);
    return {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      department: user.department,
      roles: rbac.roles,
      permissions: rbac.permissions,
    };
  }

  async getCurrentProfile(currentUser: AuthenticatedUser) {
    const user = await this.prisma.user.findFirst({
      where: { id: currentUser.id, deletedAt: null },
    });
    if (!user || !user.isActive) {
      throw new UnauthorizedException('User account is inactive or missing');
    }

    const rbac = await this.rbacService.getUserRolesAndPermissions(user.id);

    return {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      avatarUrl: user.avatarUrl,
      department: user.department,
      jobTitle: user.jobTitle,
      giteaUsername: user.giteaUsername ?? null,
      roles: rbac.roles,
      permissions: rbac.permissions,
      departmentCodes: rbac.departmentCodes,
      primaryDepartmentCode: rbac.primaryDepartmentCode,
      totpEnabled: user.totpEnabled,
      isPrivileged: rbac.isPrivileged,
      totpSetupRecommended: rbac.isPrivileged && !user.totpEnabled,
      sessionId: currentUser.sessionId,
      lastLoginAt: user.lastLoginAt,
    };
  }

  async listPersonalAccessTokens(userId: string) {
    return this.prisma.personalAccessToken.findMany({
      where: { userId, deletedAt: null },
      select: {
        id: true,
        name: true,
        tokenPrefix: true,
        scopes: true,
        lastUsedAt: true,
        expiresAt: true,
        revokedAt: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createPersonalAccessToken(
    userId: string,
    input: { name: string; scopes?: string[]; expiresInDays?: number },
  ) {
    const rawToken = `secops_pat_${randomUUID().replace(/-/g, '')}${randomUUID().slice(0, 8)}`;
    const tokenHash = await bcrypt.hash(rawToken, 10);
    const tokenPrefix = rawToken.slice(0, 16);
    const expiresAt = input.expiresInDays
      ? new Date(Date.now() + input.expiresInDays * 24 * 60 * 60 * 1000)
      : null;

    const record = await this.prisma.personalAccessToken.create({
      data: {
        userId,
        name: input.name.trim(),
        tokenPrefix,
        tokenHash,
        scopes: input.scopes && input.scopes.length > 0 ? input.scopes : ['git:read', 'git:write'],
        expiresAt,
      },
    });

    return {
      id: record.id,
      name: record.name,
      token: rawToken,
      tokenPrefix: record.tokenPrefix,
      scopes: record.scopes,
      expiresAt: record.expiresAt,
      createdAt: record.createdAt,
    };
  }

  async revokePersonalAccessToken(userId: string, patId: string) {
    const existing = await this.prisma.personalAccessToken.findFirst({
      where: { id: patId, userId, deletedAt: null },
    });
    if (!existing) {
      throw new UnauthorizedException('Personal Access Token not found');
    }
    return this.prisma.personalAccessToken.update({
      where: { id: existing.id },
      data: { revokedAt: new Date(), deletedAt: new Date() },
      select: { id: true, name: true, revokedAt: true },
    });
  }

  private async issueTempTwoFactorChallenge(
    userId: string,
    email: string,
    clientMeta: SessionClientMeta,
  ): Promise<string> {
    const jti = randomUUID();
    await this.redisService.set(
      `auth:2fa_challenge:${jti}`,
      JSON.stringify(clientMeta),
      5 * 60, // 5 minutes TTL
    );

    return this.jwtService.sign(
      {
        sub: userId,
        email,
        jti,
        purpose: '2fa_challenge',
      } satisfies TempTwoFactorPayload,
      {
        secret: this.temp2faSecret,
        expiresIn: '5m',
      },
    );
  }

  private async finalizeAuthenticatedSession(userId: string, clientMeta: SessionClientMeta) {
    await this.prisma.user.update({
      where: { id: userId },
      data: { lastLoginAt: new Date() },
    });

    const session = await this.sessionService.createSession(userId, clientMeta);
    const { accessToken, userProfile } = await this.buildAccessTokenForUser(
      userId,
      session.sessionId,
    );

    return {
      requiresTwoFactor: false as const,
      accessToken,
      refreshToken: session.refreshToken,
      sessionId: session.sessionId,
      expiresAt: session.expiresAt,
      user: userProfile,
    };
  }

  private async buildAccessTokenForUser(userId: string, sessionId: string) {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, deletedAt: null },
    });

    if (!user || !user.isActive) {
      throw new UnauthorizedException('User account is inactive');
    }

    const rbac = await this.rbacService.getUserRolesAndPermissions(user.id);

    const payload: AccessJwtPayload = {
      sub: user.id,
      email: user.email,
      fullName: user.fullName,
      roles: rbac.roles,
      permissions: rbac.permissions,
      sid: sessionId,
      totpEnabled: user.totpEnabled,
      isPrivileged: rbac.isPrivileged,
      type: 'access',
    };

    const accessToken = this.jwtService.sign(payload, {
      secret: this.accessSecret,
      expiresIn: this.accessExpiresIn as any,
    });

    return {
      accessToken,
      userProfile: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        avatarUrl: user.avatarUrl,
        department: user.department,
        jobTitle: user.jobTitle,
        giteaUsername: user.giteaUsername ?? null,
        roles: rbac.roles,
        permissions: rbac.permissions,
        departmentCodes: rbac.departmentCodes,
        primaryDepartmentCode: rbac.primaryDepartmentCode,
        totpEnabled: user.totpEnabled,
        isPrivileged: rbac.isPrivileged,
        totpSetupRecommended: rbac.isPrivileged && !user.totpEnabled,
      },
    };
  }
}
