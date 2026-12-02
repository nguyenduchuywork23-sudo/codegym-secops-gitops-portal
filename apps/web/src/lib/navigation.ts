import {
  CheckSquare,
  FileText,
  KeyRound,
  LayoutDashboard,
  ScrollText,
  Shield,
  ShieldAlert,
  Users,
  type LucideIcon,
} from 'lucide-react';

export interface NavItem {
  title: string;
  href: string;
  icon: LucideIcon;
  section: 'Operations' | 'Governance' | 'Account';
  requiredPermissions?: string[];
  allowedRoles?: string[];
  badge?: string;
}

export const SIDEBAR_NAV_ITEMS: NavItem[] = [
  {
    title: 'Overview',
    href: '/dashboard',
    icon: LayoutDashboard,
    section: 'Operations',
  },
  {
    title: 'ATS & Recruitment',
    href: '/ats',
    icon: Users,
    section: 'Operations',
    requiredPermissions: ['ats:read'],
  },
  {
    title: 'Vulnerability Tracker',
    href: '/vulns',
    icon: ShieldAlert,
    section: 'Operations',
    requiredPermissions: ['vuln:read'],
  },
  {
    title: 'Document Management',
    href: '/dms',
    icon: FileText,
    section: 'Operations',
    requiredPermissions: ['dms:read'],
  },
  {
    title: 'Approval Workflows',
    href: '/approvals',
    icon: CheckSquare,
    section: 'Governance',
    requiredPermissions: ['approvals:read'],
  },
  {
    title: 'IAM & Role Matrix',
    href: '/iam',
    icon: Shield,
    section: 'Governance',
    requiredPermissions: ['roles:read'],
  },
  {
    title: 'Audit Trail',
    href: '/audit-logs',
    icon: ScrollText,
    section: 'Governance',
    requiredPermissions: ['audit:read'],
  },
  {
    title: 'Sessions & 2FA Security',
    href: '/settings/sessions',
    icon: KeyRound,
    section: 'Account',
  },
];

export function filterNavItemsForUser(
  items: NavItem[],
  roles: string[],
  permissions: string[],
): NavItem[] {
  const permSet = new Set(permissions);

  return items.filter((item) => {
    if (item.allowedRoles && item.allowedRoles.length > 0) {
      if (!item.allowedRoles.some((r) => roles.includes(r))) {
        return false;
      }
    }
    if (item.requiredPermissions && item.requiredPermissions.length > 0) {
      return item.requiredPermissions.every((reqPerm) => {
        if (permSet.has(reqPerm)) return true;
        const [mod] = reqPerm.split(':');
        return permSet.has(`${mod}:*`);
      });
    }
    return true;
  });
}
