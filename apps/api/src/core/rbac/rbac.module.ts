import { Global, Module } from '@nestjs/common';
import { DepartmentGuard } from './guards/department.guard';
import { PermissionsGuard } from './guards/permissions.guard';
import { ResourceAclGuard } from './guards/resource-acl.guard';
import { RbacController } from './rbac.controller';
import { RbacService } from './rbac.service';

@Global()
@Module({
  controllers: [RbacController],
  providers: [RbacService, PermissionsGuard, ResourceAclGuard, DepartmentGuard],
  exports: [RbacService, PermissionsGuard, ResourceAclGuard, DepartmentGuard],
})
export class RbacModule {}
