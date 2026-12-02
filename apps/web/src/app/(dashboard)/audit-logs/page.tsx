'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  FileDiff,
  Filter,
  Loader2,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/context/auth-context';
import { ApiError, apiFetch } from '@/lib/api-client';
import { cn } from '@/lib/utils';
import {
  AuditDiffModal,
  AuditLogEntry,
  summarizeAuditDiff,
} from './json-diff-viewer';

interface AuditListResponse {
  items: AuditLogEntry[];
  total: number;
  limit: number;
  offset: number;
}

const ENTITY_TYPES = [
  'ALL',
  'AUTH',
  'USER',
  'SESSION',
  'ROLE',
  'RESOURCE_ACL',
  'APPROVAL_REQUEST',
  'PROJECT',
  'VULNERABILITY',
  'DOCUMENT',
  'FOLDER',
  'JOB',
  'CANDIDATE',
  'OFFER',
  'STORAGE',
];

const PAGE_SIZE = 25;

export default function AuditLogsPage() {
  const { hasPermission } = useAuth();
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [entityType, setEntityType] = useState('ALL');
  const [actionFilter, setActionFilter] = useState('');
  const [appliedAction, setAppliedAction] = useState('');
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [selectedLog, setSelectedLog] = useState<AuditLogEntry | null>(null);

  const canReadAudit = hasPermission('audit:read');

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const params = new URLSearchParams();
      params.set('limit', String(PAGE_SIZE));
      params.set('offset', String(offset));
      if (entityType !== 'ALL') params.set('entityType', entityType);
      if (appliedAction.trim()) params.set('action', appliedAction.trim());

      const res = await apiFetch<AuditListResponse>(`/audit-logs?${params.toString()}`);
      setLogs(res.items ?? []);
      setTotal(res.total ?? 0);
    } catch (err) {
      if (err instanceof ApiError && err.status === 403) {
        setErrorMsg('Access Denied (403): Your role does not include the `audit:read` permission.');
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Failed to load audit records.');
      }
      setLogs([]);
    } finally {
      setLoading(false);
    }
  }, [offset, entityType, appliedAction]);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  const handleApplySearch = (e: React.FormEvent) => {
    e.preventDefault();
    setOffset(0);
    setAppliedAction(actionFilter);
  };

  const handleResetFilters = () => {
    setEntityType('ALL');
    setActionFilter('');
    setAppliedAction('');
    setOffset(0);
  };

  const redactedEventsCount = logs.filter(
    (l) => summarizeAuditDiff(l.oldValue, l.newValue).redacted > 0,
  ).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight">Global Immutable Audit Trail</h1>
            <Badge variant="success" className="gap-1">
              <ShieldCheck className="h-3 w-3" />
              Auto-Redaction Active
            </Badge>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Every mutating <code className="font-mono text-xs">POST / PUT / PATCH / DELETE</code> API transaction is recorded with <code className="font-mono text-xs">oldValue</code> vs <code className="font-mono text-xs">newValue</code> JSON snapshots.
          </p>
        </div>

        <Button variant="outline" size="sm" onClick={fetchLogs} disabled={loading}>
          <RefreshCw className={cn('h-3.5 w-3.5', loading && 'animate-spin')} />
          Refresh Feed
        </Button>
      </div>

      {/* Summary Strip */}
      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Matching Audit Records
              </p>
              <p className="mt-1 text-2xl font-bold">{total.toLocaleString()}</p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400">
              <FileDiff className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Redacted Payloads (Page)
              </p>
              <p className="mt-1 text-2xl font-bold">{redactedEventsCount}</p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-purple-500/10 text-purple-600 dark:text-purple-400">
              <ShieldAlert className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Active Entity Filter
              </p>
              <p className="mt-1 font-mono text-lg font-bold">{entityType}</p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <Filter className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="p-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <form onSubmit={handleApplySearch} className="flex flex-1 items-center gap-2">
              <div className="relative flex-1 max-w-md">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  value={actionFilter}
                  onChange={(e) => setActionFilter(e.target.value)}
                  placeholder="Filter by action or endpoint (e.g. AUTH_LOGIN, APPROVAL, /vulns)..."
                  className="pl-9 text-xs"
                />
              </div>
              <Button type="submit" size="sm">
                Apply
              </Button>
              {(entityType !== 'ALL' || appliedAction) && (
                <Button type="button" variant="ghost" size="sm" onClick={handleResetFilters}>
                  Reset
                </Button>
              )}
            </form>

            <div className="flex flex-wrap items-center gap-1.5">
              {ENTITY_TYPES.slice(0, 9).map((et) => (
                <button
                  key={et}
                  type="button"
                  onClick={() => {
                    setEntityType(et);
                    setOffset(0);
                  }}
                  className={cn(
                    'rounded-md border px-2.5 py-1 font-mono text-[11px] font-medium transition-colors',
                    entityType === et
                      ? 'border-blue-600 bg-blue-600 text-white'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300',
                  )}
                >
                  {et}
                </button>
              ))}
              <select
                aria-label="More entity types"
                value={ENTITY_TYPES.slice(9).includes(entityType) ? entityType : ''}
                onChange={(e) => {
                  if (e.target.value) {
                    setEntityType(e.target.value);
                    setOffset(0);
                  }
                }}
                className="h-7 rounded-md border border-slate-200 bg-white px-2 font-mono text-[11px] text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
              >
                <option value="">More entities...</option>
                {ENTITY_TYPES.slice(9).map((et) => (
                  <option key={et} value={et}>
                    {et}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Audit Table */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-3">
          <div>
            <CardTitle className="text-base">Immutable Security & Mutation Events</CardTitle>
            <CardDescription>
              Click any row or <strong>Inspect Diff</strong> to compare <code className="font-mono">oldValue</code> vs{' '}
              <code className="font-mono">newValue</code> side-by-side.
            </CardDescription>
          </div>
          {total > 0 && (
            <span className="text-xs text-muted-foreground">
              Showing {offset + 1}–{Math.min(offset + logs.length, total)} of {total}
            </span>
          )}
        </CardHeader>
        <CardContent>
          {!canReadAudit && errorMsg ? (
            <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-6 text-sm text-rose-700 dark:text-rose-300">
              {errorMsg}
            </div>
          ) : loading ? (
            <div className="flex items-center gap-2 py-10 justify-center text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Loading immutable audit trail...
            </div>
          ) : errorMsg ? (
            <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-6 text-sm text-amber-700 dark:text-amber-300">
              {errorMsg}
            </div>
          ) : logs.length === 0 ? (
            <div className="py-10 text-center text-sm text-muted-foreground">
              No audit events matched your current filter criteria.
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b text-[11px] uppercase tracking-wider text-muted-foreground">
                    <tr>
                      <th className="py-2.5 pr-4">Timestamp</th>
                      <th className="py-2.5 pr-4">Method</th>
                      <th className="py-2.5 pr-4">Action / Endpoint</th>
                      <th className="py-2.5 pr-4">Entity</th>
                      <th className="py-2.5 pr-4">Actor</th>
                      <th className="py-2.5 pr-4">IP</th>
                      <th className="py-2.5 pr-4">Payload Diff</th>
                      <th className="py-2.5 text-right">Inspector</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {logs.map((log) => {
                      const diff = summarizeAuditDiff(log.oldValue, log.newValue);
                      return (
                        <tr
                          key={log.id}
                          onClick={() => setSelectedLog(log)}
                          className="cursor-pointer transition-colors hover:bg-slate-50 dark:hover:bg-slate-900/60"
                        >
                          <td className="whitespace-nowrap py-3 pr-4 font-mono text-[11px] text-muted-foreground">
                            {new Date(log.createdAt).toLocaleString()}
                          </td>
                          <td className="whitespace-nowrap py-3 pr-4">
                            <span
                              className={cn(
                                'inline-flex items-center rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold',
                                log.method === 'DELETE'
                                  ? 'border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400'
                                  : log.method === 'POST'
                                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                                    : 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300',
                              )}
                            >
                              {log.method || 'EVT'} {log.statusCode ?? ''}
                            </span>
                          </td>
                          <td className="py-3 pr-4">
                            <div className="font-mono font-medium text-slate-900 dark:text-slate-100">
                              {log.action}
                            </div>
                            {log.path && log.path !== log.action && (
                              <div className="truncate max-w-[240px] font-mono text-[10px] text-muted-foreground">
                                {log.path}
                              </div>
                            )}
                          </td>
                          <td className="whitespace-nowrap py-3 pr-4">
                            <Badge variant="secondary" className="font-mono text-[10px]">
                              {log.entityType}
                            </Badge>
                            {log.entityId && (
                              <span className="ml-1.5 font-mono text-[10px] text-muted-foreground">
                                #{log.entityId.slice(0, 8)}
                              </span>
                            )}
                          </td>
                          <td className="py-3 pr-4">
                            <div className="font-medium">
                              {log.actor?.fullName || log.actor?.email || 'System / Anonymous'}
                            </div>
                            {log.actor?.email && (
                              <div className="font-mono text-[10px] text-muted-foreground">
                                {log.actor.email}
                              </div>
                            )}
                          </td>
                          <td className="whitespace-nowrap py-3 pr-4 font-mono text-[11px] text-muted-foreground">
                            {log.ip || '—'}
                          </td>
                          <td className="whitespace-nowrap py-3 pr-4">
                            <div className="flex items-center gap-1 font-mono text-[10px]">
                              {diff.added > 0 && (
                                <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 font-semibold text-emerald-700 dark:text-emerald-300">
                                  +{diff.added}
                                </span>
                              )}
                              {diff.changed > 0 && (
                                <span className="rounded bg-amber-500/15 px-1.5 py-0.5 font-semibold text-amber-700 dark:text-amber-300">
                                  ~{diff.changed}
                                </span>
                              )}
                              {diff.removed > 0 && (
                                <span className="rounded bg-rose-500/15 px-1.5 py-0.5 font-semibold text-rose-700 dark:text-rose-300">
                                  -{diff.removed}
                                </span>
                              )}
                              {diff.redacted > 0 && (
                                <span className="rounded bg-purple-500/15 px-1.5 py-0.5 font-semibold text-purple-700 dark:text-purple-300">
                                  REDACTED
                                </span>
                              )}
                              {diff.added === 0 && diff.changed === 0 && diff.removed === 0 && (
                                <span className="text-muted-foreground">Snapshot</span>
                              )}
                            </div>
                          </td>
                          <td className="whitespace-nowrap py-3 text-right">
                            <Button
                              variant="outline"
                              size="sm"
                              className="h-7 px-2.5 text-[11px]"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedLog(log);
                              }}
                            >
                              <FileDiff className="h-3 w-3" />
                              Inspect Diff
                            </Button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Pagination */}
              <div className="mt-4 flex items-center justify-between border-t pt-4">
                <p className="text-xs text-muted-foreground">
                  Page {Math.floor(offset / PAGE_SIZE) + 1} of {Math.max(1, Math.ceil(total / PAGE_SIZE))}
                </p>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={offset === 0}
                    onClick={() => setOffset((prev) => Math.max(0, prev - PAGE_SIZE))}
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    Previous
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={offset + PAGE_SIZE >= total}
                    onClick={() => setOffset((prev) => prev + PAGE_SIZE)}
                  >
                    Next
                    <ChevronRight className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      <AuditDiffModal log={selectedLog} onClose={() => setSelectedLog(null)} />
    </div>
  );
}
