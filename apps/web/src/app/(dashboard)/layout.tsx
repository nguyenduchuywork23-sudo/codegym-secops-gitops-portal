import React from 'react';
import { ProtectedShell } from '@/components/layout/protected-shell';

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return <ProtectedShell>{children}</ProtectedShell>;
}
