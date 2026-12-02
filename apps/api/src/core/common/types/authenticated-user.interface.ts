export interface AuthenticatedUser {
  id: string;
  email: string;
  fullName: string;
  roles: string[];
  permissions: string[];
  departmentCodes?: string[];
  primaryDepartmentCode?: string | null;
  primaryDepartmentId?: string | null;
  sessionId?: string;
  totpEnabled: boolean;
  isPrivileged: boolean;
}
