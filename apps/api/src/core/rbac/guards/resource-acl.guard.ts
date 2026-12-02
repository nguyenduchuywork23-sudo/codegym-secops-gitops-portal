import {
  BadRequestException,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AccessLevel } from '@prisma/client';
import { AUDIT_ENTITY_KEY } from '../../common/decorators/audit-entity.decorator';
import {
  CHECK_RESOURCE_ACL_KEY,
  CheckResourceAclOptions,
} from '../../common/decorators/check-resource-acl.decorator';
import { AuthenticatedUser } from '../../common/types/authenticated-user.interface';
import { RbacService } from '../rbac.service';

@Injectable()
export class ResourceAclGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly rbacService: RbacService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const aclOptions = this.reflector.getAllAndOverride<CheckResourceAclOptions | undefined>(
      CHECK_RESOURCE_ACL_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!aclOptions) {
      return true;
    }

    const request = context.switchToHttp().getRequest();
    const user: AuthenticatedUser | undefined = request.user;

    if (!user) {
      throw new UnauthorizedException('Authentication required');
    }

    const resourceType =
      aclOptions.resourceType ??
      request.params?.resourceType ??
      this.reflector.getAllAndOverride<string | undefined>(AUDIT_ENTITY_KEY, [
        context.getHandler(),
        context.getClass(),
      ]) ??
      this.inferResourceTypeFromPath(request.path ?? request.url ?? '');

    const resourceId = this.extractResourceId(request, aclOptions.param);
    if (!resourceId) {
      throw new BadRequestException('Target resource identifier is required for ACL check');
    }

    const minLevel = aclOptions.minLevel ?? this.inferMinAccessLevel(request.method);
    const allowAdminBypass = aclOptions.allowAdminBypass ?? true;

    const hasAccess = await this.rbacService.checkResourceAccess(
      user.id,
      user.roles ?? [],
      resourceType,
      resourceId,
      minLevel,
      allowAdminBypass,
    );

    if (!hasAccess) {
      throw new ForbiddenException(
        `Access denied to ${resourceType.toUpperCase()} resource (${resourceId}) — requires ${minLevel} ACL`,
      );
    }

    return true;
  }

  private extractResourceId(request: any, explicitParam?: string): string | undefined {
    const params = request.params ?? {};
    if (explicitParam && params[explicitParam]) {
      return params[explicitParam];
    }

    const candidateKeys = [
      'id',
      'resourceId',
      'projectId',
      'documentId',
      'folderId',
      'vulnerabilityId',
      'candidateId',
      'jobId',
      'fileId',
    ];
    for (const key of candidateKeys) {
      if (params[key]) return params[key];
    }

    return request.query?.resourceId ?? request.body?.resourceId;
  }

  private inferMinAccessLevel(method?: string): AccessLevel {
    switch ((method ?? 'GET').toUpperCase()) {
      case 'GET':
      case 'HEAD':
      case 'OPTIONS':
        return AccessLevel.READ;
      case 'DELETE':
        return AccessLevel.ADMIN;
      default:
        return AccessLevel.WRITE;
    }
  }

  private inferResourceTypeFromPath(path: string): string {
    const lower = path.toLowerCase();
    if (lower.includes('/projects')) return 'PROJECT';
    if (lower.includes('/vulns') || lower.includes('/vulnerabilities')) return 'VULNERABILITY';
    if (lower.includes('/documents')) return 'DOCUMENT';
    if (lower.includes('/folders')) return 'FOLDER';
    if (lower.includes('/candidates')) return 'CANDIDATE';
    if (lower.includes('/jobs')) return 'JOB';
    if (lower.includes('/storage') || lower.includes('/files')) return 'FILE';
    return 'RESOURCE';
  }
}
