import { Body, Controller, Delete, Get, Param, Post, Put, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { AccessLevel } from '@prisma/client';
import { AuditAction, AuditEntity } from '../common/decorators/audit-entity.decorator';
import { CheckResourceAcl } from '../common/decorators/check-resource-acl.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequirePermissions } from '../common/decorators/require-permissions.decorator';
import { AuthenticatedUser } from '../common/types/authenticated-user.interface';
import {
  AssignUserRolesDto,
  CreateRoleDto,
  GrantResourceAclDto,
  RevokeResourceAclDto,
  UpdateRolePermissionsDto,
} from './dto/rbac.dto';
import { RbacService } from './rbac.service';

@ApiTags('Core RBAC & Resource ACL')
@ApiBearerAuth()
@Controller('rbac')
@AuditEntity('RBAC')
export class RbacController {
  constructor(private readonly rbacService: RbacService) {}

  @Get('roles')
  @RequirePermissions('roles:read')
  @ApiOperation({ summary: 'List all dynamic RBAC roles and their mapped permissions' })
  listRoles() {
    return this.rbacService.listRoles();
  }

  @Get('departments')
  @ApiOperation({ summary: 'List all 6 Corporate Departments, workspaces, and Gitea Org mappings' })
  listDepartments() {
    return this.rbacService.listDepartments();
  }

  @Post('roles')
  @RequirePermissions('roles:manage')
  @AuditEntity('ROLE')
  @ApiOperation({ summary: 'Create a custom RBAC role with assigned permission codes' })
  createRole(@Body() dto: CreateRoleDto) {
    return this.rbacService.createRole(dto);
  }

  @Put('roles/:id/permissions')
  @RequirePermissions('roles:manage')
  @AuditEntity('ROLE')
  @AuditAction('RBAC_UPDATE_ROLE_PERMISSIONS')
  @ApiOperation({
    summary: 'Update mapped permissions for an existing RBAC role (captures before/after diff)',
  })
  async updateRolePermissions(
    @Param('id') id: string,
    @Body() dto: UpdateRolePermissionsDto,
    @Req() req: any,
  ) {
    const { role, oldSnapshot, newSnapshot } = await this.rbacService.updateRolePermissions(
      id,
      dto,
    );
    req.auditEntityId = role.id;
    req.auditOldValue = oldSnapshot;
    req.auditNewValue = newSnapshot;
    return role;
  }

  @Get('permissions')
  @RequirePermissions('roles:read')
  @ApiOperation({ summary: 'List all available system permission codes' })
  listPermissions() {
    return this.rbacService.listPermissions();
  }

  @Get('users')
  @RequirePermissions('iam:read')
  @ApiOperation({ summary: 'List internal user directory with assigned roles' })
  listUsers() {
    return this.rbacService.listDirectoryUsers();
  }

  @Put('users/:userId/roles')
  @RequirePermissions('roles:manage')
  @AuditEntity('USER_ROLE')
  @ApiOperation({ summary: 'Replace assigned RBAC roles for a specific user' })
  assignUserRoles(
    @Param('userId') userId: string,
    @Body() dto: AssignUserRolesDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.rbacService.assignRolesToUser(userId, dto.roleNames, actor.id);
  }

  @Post('acls')
  @RequirePermissions('acl:manage')
  @AuditEntity('RESOURCE_ACL')
  @ApiOperation({ summary: 'Grant or update a per-resource ACL entry for a user' })
  grantAcl(@Body() dto: GrantResourceAclDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.rbacService.grantResourceAcl(dto, actor.id);
  }

  @Delete('acls')
  @RequirePermissions('acl:manage')
  @AuditEntity('RESOURCE_ACL')
  @ApiOperation({ summary: 'Revoke (soft-delete) a per-resource ACL entry' })
  revokeAcl(@Body() dto: RevokeResourceAclDto) {
    return this.rbacService.revokeResourceAcl(dto.resourceType, dto.resourceId, dto.userId);
  }

  @Get('acls')
  @RequirePermissions('acl:read')
  @ApiQuery({ name: 'resourceType', example: 'PROJECT' })
  @ApiQuery({ name: 'resourceId', example: '550e8400-e29b-41d4-a716-446655440000' })
  @ApiOperation({ summary: 'List active ACL entries for a resource' })
  listAcls(
    @Query('resourceType') resourceType: string,
    @Query('resourceId') resourceId: string,
  ) {
    return this.rbacService.listResourceAcls(resourceType, resourceId);
  }

  @Get('acls/:resourceType/:id/verify')
  @CheckResourceAcl({ param: 'id', minLevel: AccessLevel.READ })
  @ApiOperation({
    summary: 'Verify current user access to a protected resource via @CheckResourceAcl guard',
  })
  async verifyResourceAccess(
    @Param('resourceType') resourceType: string,
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const canWrite = await this.rbacService.checkResourceAccess(
      user.id,
      user.roles,
      resourceType,
      id,
      AccessLevel.WRITE,
    );
    const canAdmin = await this.rbacService.checkResourceAccess(
      user.id,
      user.roles,
      resourceType,
      id,
      AccessLevel.ADMIN,
    );

    return {
      allowed: true,
      resourceType: resourceType.toUpperCase(),
      resourceId: id,
      userId: user.id,
      effectiveCapabilities: {
        read: true,
        write: canWrite,
        admin: canAdmin,
      },
    };
  }
}
