import React from 'react';
import { CodeGymLogo } from '@/components/brand/codegym-logo';

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-950 px-4 py-12 text-slate-100">
      <div className="mb-8 flex flex-col items-center gap-2.5 text-center">
        <CodeGymLogo variant="dark" size="lg" />
        <div>
          <h1 className="text-xl font-bold tracking-tight text-white">
            SEC-OPS & Compliance Portal
          </h1>
          <p className="text-xs text-slate-400">
            Zero-Trust IAM • Dynamic RBAC • Audit Governance
          </p>
        </div>
      </div>
      <div className="w-full max-w-md">{children}</div>
    </div>
  );
}
