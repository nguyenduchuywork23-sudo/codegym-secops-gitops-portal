import { applyDecorators, SetMetadata, UseGuards } from '@nestjs/common';
import { PermissionsGuard } from '../../rbac/guards/permissions.guard';

export const REQUIRE_PERMISSIONS_KEY = 'requirePermissions';

/**
 * Enforces Dynamic RBAC permissions on a route or controller.
 * Example: @RequirePermissions('vuln:write') or @RequirePermissions('ats:read', 'ats:write')
 */
export const RequirePermissions = (...permissions: string[]) =>
  applyDecorators(
    SetMetadata(REQUIRE_PERMISSIONS_KEY, permissions),
    UseGuards(PermissionsGuard),
  );
