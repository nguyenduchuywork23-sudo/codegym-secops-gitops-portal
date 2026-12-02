import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AccessLevel } from '@prisma/client';
import { PermissionsGuard } from './guards/permissions.guard';
import { ResourceAclGuard } from './guards/resource-acl.guard';
import { RbacService } from './rbac.service';

describe('PermissionsGuard & ResourceAclGuard (Dynamic RBAC + IDOR Protection)', () => {
  let rbacService: RbacService;
  let permissionsGuard: PermissionsGuard;
  let resourceAclGuard: ResourceAclGuard;
  let reflector: Reflector;

  const aclRows: any[] = [];
  const mockPrisma = {
    resourceAcl: {
      findFirst: jest.fn(async ({ where }) => {
        return (
          aclRows.find(
            (r) =>
              r.resourceType === where.resourceType &&
              r.resourceId === where.resourceId &&
              r.userId === where.userId &&
              r.deletedAt === null,
          ) ?? null
        );
      }),
    },
  };

  function mockHttpContext(req: any): ExecutionContext {
    return {
      getHandler: () => ({}),
      getClass: () => ({}),
      switchToHttp: () => ({
        getRequest: () => req,
      }),
    } as any;
  }

  beforeEach(() => {
    aclRows.length = 0;
    reflector = new Reflector();
    rbacService = new RbacService(mockPrisma as any);
    permissionsGuard = new PermissionsGuard(reflector, rbacService);
    resourceAclGuard = new ResourceAclGuard(reflector, rbacService);
  });

  it('allows user with matching permission and blocks user missing permission', async () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(['vuln:manage']);

    const hrCtx = mockHttpContext({
      user: {
        id: 'u-hr',
        roles: ['HR'],
        permissions: ['ats:read', 'ats:write'],
      },
    });
    await expect(permissionsGuard.canActivate(hrCtx)).rejects.toThrow(ForbiddenException);

    const secLeadCtx = mockHttpContext({
      user: {
        id: 'u-seclead',
        roles: ['SECURITY_LEAD'],
        permissions: ['vuln:read', 'vuln:manage'],
      },
    });
    await expect(permissionsGuard.canActivate(secLeadCtx)).resolves.toBe(true);
  });

  it('blocks IDOR access when user lacks ResourceAcl entry or has insufficient AccessLevel', async () => {
    aclRows.push({
      resourceType: 'PROJECT',
      resourceId: 'proj-alpha',
      userId: 'u-dev',
      accessLevel: AccessLevel.READ,
      deletedAt: null,
      expiresAt: null,
    });

    jest.spyOn(reflector, 'getAllAndOverride').mockImplementation((key: any) => {
      if (key === 'checkResourceAcl') {
        return { resourceType: 'PROJECT', param: 'id' };
      }
      return undefined;
    });

    // Unassigned user attempting IDOR GET -> 403 Forbidden
    const outsiderCtx = mockHttpContext({
      method: 'GET',
      params: { id: 'proj-alpha' },
      user: { id: 'u-hr', roles: ['HR'], permissions: [] },
    });
    await expect(resourceAclGuard.canActivate(outsiderCtx)).rejects.toThrow(ForbiddenException);

    // Assigned READ user performing GET -> allowed
    const devReadCtx = mockHttpContext({
      method: 'GET',
      params: { id: 'proj-alpha' },
      user: { id: 'u-dev', roles: ['DEVELOPER'], permissions: ['vuln:read'] },
    });
    await expect(resourceAclGuard.canActivate(devReadCtx)).resolves.toBe(true);

    // Assigned READ user attempting PATCH (requires WRITE) -> 403 Forbidden
    const devWriteCtx = mockHttpContext({
      method: 'PATCH',
      params: { id: 'proj-alpha' },
      user: { id: 'u-dev', roles: ['DEVELOPER'], permissions: ['vuln:write'] },
    });
    await expect(resourceAclGuard.canActivate(devWriteCtx)).rejects.toThrow(ForbiddenException);

    // System ADMIN bypasses per-resource lockout -> allowed
    const adminCtx = mockHttpContext({
      method: 'DELETE',
      params: { id: 'proj-alpha' },
      user: { id: 'u-admin', roles: ['ADMIN'], permissions: [] },
    });
    await expect(resourceAclGuard.canActivate(adminCtx)).resolves.toBe(true);
  });
});
