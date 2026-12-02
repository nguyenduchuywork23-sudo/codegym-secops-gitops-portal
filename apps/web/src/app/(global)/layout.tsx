'use client';

import React from 'react';
import { usePathname } from 'next/navigation';
import { CodeGymLogo } from '@/components/brand/codegym-logo';
import { ProtectedShell } from '@/components/layout/protected-shell';

export default function GlobalShellLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isAuthPage = pathname?.startsWith('/auth');

  if (isAuthPage) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-950 px-4 py-10 text-slate-100">
        <div className="mb-7 flex flex-col items-center gap-2.5 text-center">
          <CodeGymLogo variant="dark" size="lg" />
          <div>
            <p className="text-lg font-bold tracking-tight text-white">
              Enterprise SEC-OPS, GitOps & GRC Portal
            </p>
            <p className="text-xs text-slate-400">
              6-Department Zero-Trust IAM • RFC 6238 2FA • Live Gitea & MinIO Control Plane
            </p>
          </div>
        </div>
        <div className="w-full max-w-lg">{children}</div>
      </div>
    );
  }

  return <ProtectedShell>{children}</ProtectedShell>;
}
