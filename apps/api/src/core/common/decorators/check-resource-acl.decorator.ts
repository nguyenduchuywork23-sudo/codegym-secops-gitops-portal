import { applyDecorators, SetMetadata, UseGuards } from '@nestjs/common';
import { AccessLevel } from '@prisma/client';
import { ResourceAclGuard } from '../../rbac/guards/resource-acl.guard';

export const CHECK_RESOURCE_ACL_KEY = 'checkResourceAcl';

export interface CheckResourceAclOptions {
  /**
   * Logical resource type in `resource_acls` (e.g. 'PROJECT', 'DOCUMENT', 'FOLDER', 'VULNERABILITY').
   * If omitted, inferred from @AuditEntity or route path segment.
   */
  resourceType?: string;
  /**
   * Route parameter name containing the resource ID (defaults to 'id', falling back to common param names).
   */
  param?: string;
  /**
   * Minimum required access level (READ < WRITE < ADMIN).
   * If omitted, inferred from HTTP method (GET -> READ, POST/PUT/PATCH -> WRITE, DELETE -> ADMIN).
   */
  minLevel?: AccessLevel;
  /**
   * Whether users with the system ADMIN role bypass per-resource ACL checks (default: true).
   */
  allowAdminBypass?: boolean;
}

/**
 * Enforces per-resource ACL ownership/access checks against `resource_acls` to prevent IDOR.
 * Supports both `@CheckResourceAcl()` (smart inference) and explicit options:
 * `@CheckResourceAcl({ resourceType: 'PROJECT', param: 'id', minLevel: AccessLevel.WRITE })`
 * or `@CheckResourceAcl('PROJECT', 'id', AccessLevel.READ)`.
 */
export function CheckResourceAcl(
  optionsOrResourceType?: CheckResourceAclOptions | string,
  param?: string,
  minLevel?: AccessLevel,
) {
  const metadata: CheckResourceAclOptions =
    typeof optionsOrResourceType === 'string'
      ? { resourceType: optionsOrResourceType, param, minLevel }
      : optionsOrResourceType ?? {};

  return applyDecorators(
    SetMetadata(CHECK_RESOURCE_ACL_KEY, metadata),
    UseGuards(ResourceAclGuard),
  );
}
