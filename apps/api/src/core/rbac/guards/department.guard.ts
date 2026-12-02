import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { REQUIRE_DEPARTMENTS_KEY } from '../../common/decorators/require-department.decorator';
import { AuthenticatedUser } from '../../common/types/authenticated-user.interface';

@Injectable()
export class DepartmentGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredDepartments = this.reflector.getAllAndOverride<string[] | undefined>(
      REQUIRE_DEPARTMENTS_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!requiredDepartments || requiredDepartments.length === 0) {
      return true;
    }

    const req = context.switchToHttp().getRequest();
    const user: AuthenticatedUser | undefined = req.user;
    if (!user) {
      throw new UnauthorizedException('Authentication required');
    }

    if (
      user.roles?.includes('SUPER_ADMIN') ||
      user.roles?.includes('ADMIN') ||
      user.roles?.includes('EXEC_AUDITOR')
    ) {
      return true;
    }

    const userDeptSet = new Set(
      (user.departmentCodes ?? []).map((code) => code.toUpperCase()),
    );
    if (user.primaryDepartmentCode) {
      userDeptSet.add(user.primaryDepartmentCode.toUpperCase());
    }

    const allowed = requiredDepartments.some((reqCode) =>
      userDeptSet.has(reqCode.toUpperCase()),
    );

    if (!allowed) {
      throw new ForbiddenException(
        `Access restricted to department(s): ${requiredDepartments.join(', ')}`,
      );
    }

    return true;
  }
}
