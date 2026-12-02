import { applyDecorators, SetMetadata, UseGuards } from '@nestjs/common';
import { DepartmentGuard } from '../../rbac/guards/department.guard';

export const REQUIRE_DEPARTMENTS_KEY = 'requireDepartments';

/**
 * Restricts route access to members of the specified Corporate Department codes
 * (e.g. 'EXEC-GRC', 'ENG-PROD', 'CYBER-SEC', 'INFRA-SRE', 'QA-REL', 'PEOPLE-OPS').
 * Users with SUPER_ADMIN or ADMIN role bypass department boundary checks.
 */
export const RequireDepartment = (...departmentCodes: string[]) =>
  applyDecorators(
    SetMetadata(
      REQUIRE_DEPARTMENTS_KEY,
      departmentCodes.map((c) => c.trim().toUpperCase()),
    ),
    UseGuards(DepartmentGuard),
  );
