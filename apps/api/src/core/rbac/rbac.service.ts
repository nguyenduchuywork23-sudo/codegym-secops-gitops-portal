import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { AccessLevel } from '@prisma/client';
import { PrismaService } from '../database/prisma.service';
import { ACCESS_LEVEL_RANK } from './acl.constants';
import { CreateRoleDto, GrantResourceAclDto, UpdateRolePermissionsDto } from './dto/rbac.dto';

@Injectable()
export class RbacService {
  constructor(private readonly prisma: PrismaService) {}

  async getUserRolesAndPermissions(userId: string): Promise<{
    roles: string[];
    permissions: string[];
    isPrivileged: boolean;
    departmentCodes: string[];
    primaryDepartmentCode: string | null;
    primaryDepartmentId: string | null;
  }> {
    const userRoles = await this.prisma.userRole.findMany({
      where: {
        userId,
        deletedAt: null,
        role: { deletedAt: null },
      },
      include: {
        role: {
          include: {
            rolePermissions: {
              where: { deletedAt: null, permission: { deletedAt: null } },
              include: { permission: true },
            },
          },
        },
      },
    });

    const roleSet = new Set<string>();
    const permSet = new Set<string>();
    let isPrivileged = false;

    for (const ur of userRoles) {
      roleSet.add(ur.role.name);
      if (ur.role.isPrivileged) {
        isPrivileged = true;
      }
      for (const rp of ur.role.rolePermissions) {
        permSet.add(rp.permission.code);
      }
    }

    const deptCodeSet = new Set<string>();
    let primaryDepartmentCode: string | null = null;
    let primaryDepartmentId: string | null = null;

    if ((this.prisma as any).departmentMember?.findMany) {
      const memberships = await this.prisma.departmentMember.findMany({
        where: {
          userId,
          deletedAt: null,
          department: { deletedAt: null, isActive: true },
        },
        include: {
          department: { select: { id: true, code: true } },
        },
        orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }],
      });

      for (const m of memberships) {
        if (m.department?.code) {
          deptCodeSet.add(m.department.code);
          if (!primaryDepartmentCode || m.isPrimary) {
            primaryDepartmentCode = m.department.code;
            primaryDepartmentId = m.department.id;
          }
        }
      }
    }

    return {
      roles: Array.from(roleSet),
      permissions: Array.from(permSet),
      isPrivileged,
      departmentCodes: Array.from(deptCodeSet),
      primaryDepartmentCode,
      primaryDepartmentId,
    };
  }

  async hasPermissions(
    _userRoles: string[],
    userPermissions: string[],
    requiredPermissions: string[],
  ): Promise<boolean> {
    const permSet = new Set(userPermissions);
    return requiredPermissions.every((reqPerm) => {
      if (permSet.has(reqPerm)) return true;
      const [mod] = reqPerm.split(':');
      return permSet.has(`${mod}:*`);
    });
  }

  async checkResourceAccess(
    userId: string,
    userRoles: string[],
    resourceType: string,
    resourceId: string,
    minLevel: AccessLevel = AccessLevel.READ,
    allowAdminBypass = true,
  ): Promise<boolean> {
    if (
      allowAdminBypass &&
      (userRoles.includes('ADMIN') || userRoles.includes('SUPER_ADMIN'))
    ) {
      return true;
    }

    const acl = await this.prisma.resourceAcl.findFirst({
      where: {
        resourceType: resourceType.toUpperCase(),
        resourceId,
        userId,
        deletedAt: null,
        OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
      },
    });

    if (!acl) {
      return false;
    }

    return ACCESS_LEVEL_RANK[acl.accessLevel] >= ACCESS_LEVEL_RANK[minLevel];
  }

  async grantResourceAcl(dto: GrantResourceAclDto, grantedById?: string) {
    const normalizedType = dto.resourceType.toUpperCase();
    return this.prisma.resourceAcl.upsert({
      where: {
        resourceType_resourceId_userId: {
          resourceType: normalizedType,
          resourceId: dto.resourceId,
          userId: dto.userId,
        },
      },
      update: {
        accessLevel: dto.accessLevel,
        grantedById: grantedById ?? null,
        expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : null,
        deletedAt: null,
      },
      create: {
        resourceType: normalizedType,
        resourceId: dto.resourceId,
        userId: dto.userId,
        accessLevel: dto.accessLevel,
        grantedById: grantedById ?? null,
        expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : null,
      },
    });
  }

  async revokeResourceAcl(resourceType: string, resourceId: string, userId: string) {
    const normalizedType = resourceType.toUpperCase();
    const existing = await this.prisma.resourceAcl.findUnique({
      where: {
        resourceType_resourceId_userId: {
          resourceType: normalizedType,
          resourceId,
          userId,
        },
      },
    });

    if (!existing || existing.deletedAt) {
      throw new NotFoundException('ACL entry not found');
    }

    return this.prisma.resourceAcl.update({
      where: { id: existing.id },
      data: { deletedAt: new Date() },
    });
  }

  async listResourceAcls(resourceType: string, resourceId: string) {
    return this.prisma.resourceAcl.findMany({
      where: {
        resourceType: resourceType.toUpperCase(),
        resourceId,
        deletedAt: null,
      },
      include: {
        user: {
          select: { id: true, email: true, fullName: true, department: true },
        },
      },
      orderBy: { createdAt: 'asc' },
    });
  }

  async listRoles() {
    return this.prisma.role.findMany({
      where: { deletedAt: null },
      include: {
        rolePermissions: {
          where: { deletedAt: null },
          include: { permission: true },
        },
      },
      orderBy: { name: 'asc' },
    });
  }

  async listPermissions() {
    return this.prisma.permission.findMany({
      where: { deletedAt: null },
      orderBy: [{ module: 'asc' }, { action: 'asc' }],
    });
  }

  async createRole(dto: CreateRoleDto) {
    const permissions = await this.prisma.permission.findMany({
      where: { code: { in: dto.permissionCodes }, deletedAt: null },
    });

    return this.prisma.role.create({
      data: {
        name: dto.name.toUpperCase(),
        displayName: dto.displayName,
        description: dto.description,
        isPrivileged: dto.isPrivileged ?? false,
        rolePermissions: {
          create: permissions.map((p) => ({
            permissionId: p.id,
          })),
        },
      },
      include: {
        rolePermissions: { include: { permission: true } },
      },
    });
  }

  async updateRolePermissions(roleId: string, dto: UpdateRolePermissionsDto) {
    const role = await this.prisma.role.findFirst({
      where: { id: roleId, deletedAt: null },
      include: {
        rolePermissions: {
          where: { deletedAt: null, permission: { deletedAt: null } },
          include: { permission: true },
        },
      },
    });

    if (!role) {
      throw new NotFoundException('Role not found');
    }

    const requestedCodes = Array.from(new Set(dto.permissionCodes.map((c) => c.trim())));

    if (
      role.name === 'ADMIN' &&
      (!requestedCodes.includes('roles:read') || !requestedCodes.includes('roles:manage'))
    ) {
      throw new BadRequestException(
        'System ADMIN role must retain roles:read and roles:manage permissions',
      );
    }

    const oldCodes = role.rolePermissions.map((rp) => rp.permission.code).sort();
    const oldSnapshot = {
      id: role.id,
      name: role.name,
      displayName: role.displayName,
      description: role.description,
      permissionCount: oldCodes.length,
      permissionCodes: oldCodes,
      permissionsMap: Object.fromEntries(oldCodes.map((code) => [code, true])),
    };

    const validPermissions = await this.prisma.permission.findMany({
      where: { code: { in: requestedCodes }, deletedAt: null },
    });

    await this.prisma.$transaction(async (tx) => {
      if (dto.displayName !== undefined || dto.description !== undefined) {
        await tx.role.update({
          where: { id: role.id },
          data: {
            ...(dto.displayName !== undefined ? { displayName: dto.displayName } : {}),
            ...(dto.description !== undefined ? { description: dto.description } : {}),
          },
        });
      }

      await tx.rolePermission.updateMany({
        where: { roleId: role.id, deletedAt: null },
        data: { deletedAt: new Date() },
      });

      for (const perm of validPermissions) {
        await tx.rolePermission.upsert({
          where: {
            roleId_permissionId: {
              roleId: role.id,
              permissionId: perm.id,
            },
          },
          update: { deletedAt: null },
          create: {
            roleId: role.id,
            permissionId: perm.id,
          },
        });
      }
    });

    const updatedRole = await this.prisma.role.findUniqueOrThrow({
      where: { id: role.id },
      include: {
        rolePermissions: {
          where: { deletedAt: null, permission: { deletedAt: null } },
          include: { permission: true },
        },
      },
    });

    const newCodes = updatedRole.rolePermissions.map((rp) => rp.permission.code).sort();
    const newSnapshot = {
      id: updatedRole.id,
      name: updatedRole.name,
      displayName: updatedRole.displayName,
      description: updatedRole.description,
      permissionCount: newCodes.length,
      permissionCodes: newCodes,
      permissionsMap: Object.fromEntries(newCodes.map((code) => [code, true])),
    };

    return {
      role: updatedRole,
      oldSnapshot,
      newSnapshot,
    };
  }

  async assignRolesToUser(userId: string, roleNames: string[], assignedById?: string) {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, deletedAt: null },
    });
    if (!user) {
      throw new NotFoundException('User not found');
    }

    const roles = await this.prisma.role.findMany({
      where: {
        name: { in: roleNames.map((r) => r.toUpperCase()) },
        deletedAt: null,
      },
    });

    await this.prisma.$transaction(async (tx) => {
      await tx.userRole.updateMany({
        where: { userId, deletedAt: null },
        data: { deletedAt: new Date() },
      });

      for (const role of roles) {
        await tx.userRole.upsert({
          where: {
            userId_roleId: {
              userId,
              roleId: role.id,
            },
          },
          update: {
            deletedAt: null,
            assignedById: assignedById ?? null,
          },
          create: {
            userId,
            roleId: role.id,
            assignedById: assignedById ?? null,
          },
        });
      }
    });

    return this.getUserRolesAndPermissions(userId);
  }

  async listDirectoryUsers() {
    const users = await this.prisma.user.findMany({
      where: { deletedAt: null },
      select: {
        id: true,
        email: true,
        fullName: true,
        department: true,
        jobTitle: true,
        isActive: true,
        totpEnabled: true,
        lastLoginAt: true,
        createdAt: true,
        userRoles: {
          where: { deletedAt: null },
          include: { role: { select: { name: true, displayName: true } } },
        },
      },
      orderBy: { createdAt: 'asc' },
    });

    return users.map((u) => ({
      ...u,
      roles: u.userRoles.map((ur) => ur.role.name),
    }));
  }

  async listDepartments() {
    return this.prisma.department.findMany({
      where: { deletedAt: null, isActive: true },
      include: {
        headUser: {
          select: { id: true, email: true, fullName: true, jobTitle: true },
        },
        _count: {
          select: {
            members: true,
            gitRepositories: true,
            managedSystems: true,
            vulnProjects: true,
            jobRequisitions: true,
          },
        },
      },
      orderBy: { code: 'asc' },
    });
  }
}
