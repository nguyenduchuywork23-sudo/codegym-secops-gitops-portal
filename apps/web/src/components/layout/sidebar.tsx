'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { GitFork } from 'lucide-react';
import { CodeGymLogo } from '@/components/brand/codegym-logo';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { useAuth } from '@/context/auth-context';
import { filterNavItemsForUser, SIDEBAR_NAV_ITEMS } from '@/lib/navigation';
import { cn } from '@/lib/utils';
import {
  ExtendedUserProfile,
  GLOBAL_SHARED_NAV,
  isEnterpriseRoute,
  isWorkspaceScreenActive,
  resolveActiveWorkspace,
} from './workspace-config';
import { WorkspaceSwitcher } from './workspace-switcher';

export function Sidebar() {
  const pathname = usePathname();
  const { user } = useAuth();

  if (!user) return null;

  const extUser = user as ExtendedUserProfile;
  const activeWs = resolveActiveWorkspace(pathname, extUser);
  const onLegacyRoute = !isEnterpriseRoute(pathname);

  const visibleLegacyItems = onLegacyRoute
    ? filterNavItemsForUser(SIDEBAR_NAV_ITEMS, user.roles, user.permissions)
    : [];

  const legacySections: Array<'Operations' | 'Governance' | 'Account'> = [
    'Operations',
    'Governance',
    'Account',
  ];

  return (
    <aside className="flex h-screen w-64 shrink-0 flex-col border-r border-slate-800 bg-slate-950 text-slate-100">
      {/* Brand Header */}
      <div className="flex flex-col justify-center gap-1 px-4 pt-3.5 pb-2">
        <Link href={activeWs.defaultHref} className="inline-flex items-center">
          <CodeGymLogo variant="dark" size="sm" />
        </Link>
        <p className="truncate text-[10px] font-medium tracking-wider text-slate-400">
          SEC-OPS • 6-Dept GitOps & GRC Control
        </p>
      </div>

      {/* GitHub-Style Top-Left Corporate Workspace Switcher */}
      <WorkspaceSwitcher />

      <Separator className="bg-slate-800" />

      <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
        {/* Active Department Workspace Navigation */}
        <div className="space-y-1">
          <div className="flex items-center justify-between px-3 pb-1">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              {activeWs.code} Workspace
            </p>
            <span className="font-mono text-[10px] text-slate-500">/{activeWs.slug}</span>
          </div>
          {activeWs.screens.map((item) => {
            const Icon = item.icon;
            const active = isWorkspaceScreenActive(pathname, item);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                  active
                    ? 'bg-blue-600/20 text-blue-300 ring-1 ring-blue-500/30'
                    : 'text-slate-300 hover:bg-slate-900 hover:text-white',
                )}
              >
                <Icon className={cn('h-4 w-4 shrink-0', active ? 'text-blue-400' : 'text-slate-400')} />
                <span className="truncate">{item.title}</span>
              </Link>
            );
          })}
        </div>

        {/* Global Enterprise Shared Shell Links */}
        <div className="space-y-1">
          <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Global Shared Shell
          </p>
          {GLOBAL_SHARED_NAV.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href || pathname?.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                  active
                    ? 'bg-blue-600/20 text-blue-300 ring-1 ring-blue-500/30'
                    : 'text-slate-300 hover:bg-slate-900 hover:text-white',
                )}
              >
                <Icon className={cn('h-4 w-4 shrink-0', active ? 'text-blue-400' : 'text-slate-400')} />
                <span className="truncate">{item.title}</span>
              </Link>
            );
          })}
        </div>

        {/* Backward-Compatible Legacy Navigation when visiting legacy routes */}
        {onLegacyRoute &&
          legacySections.map((section) => {
            const group = visibleLegacyItems.filter((i) => i.section === section);
            if (group.length === 0) return null;
            return (
              <div key={section} className="space-y-1 border-t border-slate-900 pt-3">
                <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  {section}
                </p>
                {group.map((item) => {
                  const Icon = item.icon;
                  const active =
                    pathname === item.href ||
                    (item.href !== '/dashboard' && pathname?.startsWith(`${item.href}/`));
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={cn(
                        'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                        active
                          ? 'bg-blue-600/20 text-blue-300 ring-1 ring-blue-500/30'
                          : 'text-slate-300 hover:bg-slate-900 hover:text-white',
                      )}
                    >
                      <Icon className={cn('h-4 w-4', active ? 'text-blue-400' : 'text-slate-400')} />
                      <span className="truncate">{item.title}</span>
                    </Link>
                  );
                })}
              </div>
            );
          })}
      </nav>

      {/* Signed-in Identity Card */}
      <div className="border-t border-slate-800 p-3.5">
        <div className="rounded-lg bg-slate-900/90 p-3">
          <p className="truncate text-xs font-semibold text-white">{user.fullName}</p>
          <p className="truncate text-[11px] text-slate-400">{user.email}</p>
          {extUser.giteaUsername && (
            <p className="mt-1 inline-flex items-center gap-1 font-mono text-[10px] text-emerald-400">
              <GitFork className="h-3 w-3" />@{extUser.giteaUsername}
            </p>
          )}
          <div className="mt-2 flex flex-wrap gap-1">
            {extUser.primaryDepartmentCode && (
              <Badge
                variant="outline"
                className="border-emerald-500/40 bg-emerald-500/10 px-1.5 py-0 font-mono text-[10px] text-emerald-300"
              >
                {extUser.primaryDepartmentCode}
              </Badge>
            )}
            {user.roles.map((role) => (
              <Badge
                key={role}
                variant="outline"
                className="border-blue-500/40 bg-blue-500/10 px-1.5 py-0 text-[10px] text-blue-300"
              >
                {role}
              </Badge>
            ))}
          </div>
        </div>
      </div>
    </aside>
  );
}
