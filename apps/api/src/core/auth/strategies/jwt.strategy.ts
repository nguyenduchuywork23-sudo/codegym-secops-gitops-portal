import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { Request } from 'express';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { AuthenticatedUser } from '../../common/types/authenticated-user.interface';
import { RbacService } from '../../rbac/rbac.service';
import { AccessJwtPayload } from '../auth.service';
import { SessionService } from '../session.service';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor(
    configService: ConfigService,
    private readonly sessionService: SessionService,
    private readonly rbacService: RbacService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromExtractors([
        ExtractJwt.fromAuthHeaderAsBearerToken(),
        (req: Request) => req?.cookies?.['secops_access_token'] ?? null,
      ]),
      ignoreExpiration: false,
      secretOrKey: configService.get<string>(
        'JWT_ACCESS_SECRET',
        'secops-super-secret-jwt-access-key-change-in-prod-2026',
      ),
    });
  }

  async validate(payload: AccessJwtPayload): Promise<AuthenticatedUser> {
    if (!payload?.sub || payload.type !== 'access') {
      throw new UnauthorizedException('Invalid access token payload');
    }

    if (payload.sid) {
      const active = await this.sessionService.isSessionActive(payload.sid);
      if (!active) {
        throw new UnauthorizedException('Session has been revoked or expired');
      }
    }

    // Resolve live RBAC permissions so dynamic role/permission updates take effect immediately
    const liveRbac = await this.rbacService.getUserRolesAndPermissions(payload.sub);

    return {
      id: payload.sub,
      email: payload.email,
      fullName: payload.fullName,
      roles: liveRbac.roles,
      permissions: liveRbac.permissions,
      departmentCodes: liveRbac.departmentCodes,
      primaryDepartmentCode: liveRbac.primaryDepartmentCode,
      primaryDepartmentId: liveRbac.primaryDepartmentId,
      sessionId: payload.sid,
      totpEnabled: payload.totpEnabled,
      isPrivileged: liveRbac.isPrivileged,
    };
  }
}
