'use client';

import React, { useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Check, ChevronsUpDown, GitFork, Lock } from 'lucide-react';
import { useAuth } from '@/context/auth-context';
import { cn } from '@/lib/utils';
import {
  CORPORATE_WORKSPACES,
  ExtendedUserProfile,
  getUserWorkspaceAccess,
  resolveActiveWorkspace,
} from './workspace-config';

export function WorkspaceSwitcher() {
  const router = useRouter();
  const pathname = usePathname();
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const extUser = user as ExtendedUserProfile | null;
  const activeWs = resolveActiveWorkspace(pathname, extUser);
  const ActiveIcon = activeWs.icon;

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [open]);

  if (!extUser) return null;

  return (
    <div ref={containerRef} className="relative px-3 py-3">
      <button
        type="button"
        data-testid="workspace-switcher-trigger"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-2.5 rounded-xl border border-slate-800 bg-slate-900/90 px-3 py-2.5 text-left transition hover:border-slate-700 hover:bg-slate-900"
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <div
            className={cn(
              'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-white shadow',
              activeWs.accentBg,
            )}
          >
            <ActiveIcon className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="font-mono text-xs font-bold tracking-wide text-white">
                {activeWs.code}
              </span>
              <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-slate-300">
                @{activeWs.giteaOrg}
              </span>
            </div>
            <p className="truncate text-[11px] text-slate-400">{activeWs.shortName}</p>
          </div>
        </div>
        <ChevronsUpDown className="h-4 w-4 shrink-0 text-slate-400" />
      </button>

      {open && (
        <div
          role="listbox"
          data-testid="workspace-switcher-menu"
          className="absolute left-3 right-3 top-full z-50 mt-1.5 rounded-xl border border-slate-700 bg-slate-950 p-1.5 shadow-2xl ring-1 ring-black/50"
        >
          <div className="px-2.5 py-1.5">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              Switch Corporate Department (6 Orgs)
            </p>
          </div>

          <div className="max-h-80 space-y-0.5 overflow-y-auto">
            {CORPORATE_WORKSPACES.map((ws) => {
              const Icon = ws.icon;
              const isSelected = ws.code === activeWs.code && pathname?.startsWith(`/ws/${ws.slug}`);
              const access = getUserWorkspaceAccess(extUser, ws.code);

              return (
                <button
                  key={ws.code}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  data-testid={`workspace-option-${ws.code}`}
                  onClick={() => {
                    setOpen(false);
                    router.push(ws.defaultHref);
                  }}
                  className={cn(
                    'flex w-full items-start justify-between gap-2 rounded-lg px-2.5 py-2 text-left transition',
                    isSelected
                      ? 'bg-blue-600/20 text-white ring-1 ring-blue-500/40'
                      : 'text-slate-200 hover:bg-slate-900',
                  )}
                >
                  <div className="flex min-w-0 items-start gap-2.5">
                    <div
                      className={cn(
                        'mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-white',
                        ws.accentBg,
                        !access.allowed && 'opacity-60',
                      )}
                    >
                      <Icon className="h-3.5 w-3.5" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-xs font-bold text-white">{ws.code}</span>
                        <span className="inline-flex items-center gap-0.5 rounded bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] text-slate-400 ring-1 ring-slate-800">
                          <GitFork className="h-2.5 w-2.5" />
                          {ws.giteaOrg}
                        </span>
                      </div>
                      <p className="truncate text-[11px] text-slate-400">{ws.shortName}</p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5 pt-0.5">
                    {access.allowed ? (
                      <span
                        className={cn(
                          'rounded px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase',
                          access.badgeLabel === 'Admin'
                            ? 'bg-emerald-500/15 text-emerald-300'
                            : access.badgeLabel === 'Auditor'
                              ? 'bg-sky-500/15 text-sky-300'
                              : 'bg-blue-500/15 text-blue-300',
                        )}
                      >
                        {access.badgeLabel}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-0.5 rounded bg-amber-500/10 px-1.5 py-0.5 font-mono text-[9px] text-amber-300">
                        <Lock className="h-2.5 w-2.5" />
                        Scoped
                      </span>
                    )}
                    {isSelected && <Check className="h-3.5 w-3.5 text-blue-400" />}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
