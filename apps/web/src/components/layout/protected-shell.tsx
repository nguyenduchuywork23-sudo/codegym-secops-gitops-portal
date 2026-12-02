'use client';

import React, { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { CodeGymLogo } from '@/components/brand/codegym-logo';
import { useAuth } from '@/context/auth-context';
import { Sidebar } from './sidebar';
import { Topbar } from './topbar';
import { isEnterpriseRoute } from './workspace-config';

export function ProtectedShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { isAuthenticated, isLoading } = useAuth();

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.replace(isEnterpriseRoute(pathname) ? '/auth/login' : '/login');
    }
  }, [isLoading, isAuthenticated, pathname, router]);

  if (isLoading || !isAuthenticated) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 text-slate-200">
        <div className="flex flex-col items-center gap-4">
          <div className="flex animate-pulse items-center justify-center rounded-2xl bg-[#282781]/25 px-5 py-3.5 ring-1 ring-[#EA5323]/40">
            <CodeGymLogo variant="dark" size="md" />
          </div>
          <p className="text-sm font-medium text-slate-400">
            Verifying session, Corporate Department scope & RBAC permissions...
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-screen overflow-hidden bg-slate-50 dark:bg-slate-900">
      <Sidebar />
      <div className="flex flex-1 flex-col overflow-hidden">
        <Topbar />
        <main className="flex-1 overflow-y-auto p-6">{children}</main>
      </div>
    </div>
  );
}
