'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  AlertTriangle,
  Bell,
  Building2,
  KeyRound,
  LogOut,
  ShieldCheck,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/context/auth-context';
import { apiFetch } from '@/lib/api-client';
import {
  ExtendedUserProfile,
  isEnterpriseRoute,
  resolveActiveWorkspace,
} from './workspace-config';

export function Topbar() {
  const router = useRouter();
  const pathname = usePathname();
  const { user, logout } = useAuth();
  const [unreadCount, setUnreadCount] = useState<number>(0);

  const extUser = user as ExtendedUserProfile | null;
  const enterpriseMode = isEnterpriseRoute(pathname);
  const activeWs = resolveActiveWorkspace(pathname, extUser);
  const securityHref = enterpriseMode ? '/settings/security' : '/settings/sessions';

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    apiFetch<{ unreadCount?: number }>('/exec/notifications?limit=5')
      .then((res) => {
        if (!cancelled && typeof res?.unreadCount === 'number') {
          setUnreadCount(res.unreadCount);
        }
      })
      .catch(() => {
        // Gracefully ignore if notification feed is not loaded yet
      });
    return () => {
      cancelled = true;
    };
  }, [user, pathname]);

  if (!user) return null;

  const handleLogout = async () => {
    await logout();
    router.replace(enterpriseMode ? '/auth/login' : '/login');
  };

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b bg-white/90 px-6 backdrop-blur dark:bg-slate-950/90">
      <div className="flex items-center gap-3">
        <Badge variant="outline" className="hidden font-mono text-[11px] sm:inline-flex">
          {activeWs.code} • @{activeWs.giteaOrg}
        </Badge>

        {user.totpEnabled ? (
          <Badge variant="success" className="gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5" />
            2FA Protected
          </Badge>
        ) : user.totpSetupRecommended ? (
          <Link href={securityHref}>
            <Badge variant="warning" className="cursor-pointer gap-1.5 hover:opacity-90">
              <AlertTriangle className="h-3.5 w-3.5" />
              Privileged Role: Enable TOTP 2FA
            </Badge>
          </Link>
        ) : (
          <Badge variant="secondary">Standard Session</Badge>
        )}

        {user.department && (
          <span className="hidden text-xs text-muted-foreground lg:inline">
            {user.department} {user.jobTitle ? `• ${user.jobTitle}` : ''}
          </span>
        )}
      </div>

      <div className="flex items-center gap-2">
        <Button variant="ghost" size="sm" asChild className="hidden md:inline-flex">
          <Link href="/directory">
            <Building2 className="h-4 w-4" />
            <span>Directory</span>
          </Link>
        </Button>

        <Button
          variant="outline"
          size="sm"
          asChild
          className="relative"
          data-testid="topbar-notifications-bell"
        >
          <Link href="/notifications" aria-label="Notifications">
            <Bell className="h-4 w-4" />
            <span className="hidden sm:inline">Alerts</span>
            {unreadCount > 0 && (
              <span className="ml-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 font-mono text-[10px] font-bold text-white">
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            )}
          </Link>
        </Button>

        <Button variant="outline" size="sm" asChild>
          <Link href={securityHref}>
            <KeyRound className="h-4 w-4" />
            <span className="hidden sm:inline">
              {enterpriseMode ? 'Security & PATs' : 'Sessions & 2FA'}
            </span>
          </Link>
        </Button>

        <Button variant="ghost" size="sm" onClick={handleLogout}>
          <LogOut className="h-4 w-4" />
          <span>Sign out</span>
        </Button>
      </div>
    </header>
  );
}
