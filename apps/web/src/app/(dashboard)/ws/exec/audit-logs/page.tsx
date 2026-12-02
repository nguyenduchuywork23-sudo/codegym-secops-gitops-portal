'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  FileDiff,
  Filter,
  Loader2,
  Lock,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import {
  AuditDiffModal,
  AuditLogEntry,
  summarizeAuditDiff,
} from '@/app/(dashboard)/audit-logs/json-diff-viewer';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { ApiError, apiFetch } from '@/lib/api-client';
import { cn } from '@/lib/utils';

type ExecAuditEntry = AuditLogEntry & {
  department?: {
    id: string;
    code: string;
    name: string;
    slug: string;
  } | null;
};

interface ExecAuditListResponse {
  items: ExecAuditEntry[];
  total: number;
  limit: number;
  offset: number;
}

const ENTITY_TYPES = [
  'ALL',
  'ROLE',
  'RESOURCE_ACL',
  'APPROVAL_REQUEST',
  'VULNERABILITY',
  'DOCUMENT',
  'CANDIDATE',
  'OFFER',
  'AUTH',
  'SESSION',
  'NOTIFICATION',
];

const HTTP_METHODS = ['ALL', 'POST', 'PUT', 'PATCH', 'DELETE'];

const DEPARTMENT_CODES = [
  'ALL',
  'EXEC-GRC',
  'ENG-PROD',
  'CYBER-SEC',
  'INFRA-SRE',
  'QA-REL',
  'PEOPLE-OPS',
];

const PAGE_SIZE = 25;

export default function ExecImmutableAuditLogsPage() {
  const [logs, setLogs] = useState<ExecAuditEntry[]>([]);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);

  const [entityType, setEntityType] = useState('ALL');
  const [methodFilter, setMethodFilter] = useState('ALL');
  const [departmentCode, setDepartmentCode] = useState('ALL');
  const [searchInput, setSearchInput] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');

  const [loading, setLoading] = useState(true);
  const [forbiddenMsg, setForbiddenMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [selectedLog, setSelectedLog] = useState<ExecAuditEntry | null>(null);

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    setForbiddenMsg(null);
    setErrorMsg(null);
    try {
      const params = new URLSearchParams();
      params.set('limit', String(PAGE_SIZE));
      params.set('offset', String(offset));
      if (entityType !== 'ALL') params.set('entityType', entityType);
      if (methodFilter !== 'ALL') params.set('method', methodFilter);
      if (departmentCode !== 'ALL') params.set('departmentCode', departmentCode);
      if (appliedSearch.trim()) params.set('search', appliedSearch.trim());

      const res = await apiFetch<ExecAuditListResponse>(
        `/exec/audit-logs?${params.toString()}`,
      );
      setLogs(res.items ?? []);
      setTotal(res.total ?? 0);
    } catch (err: any) {
      if (err instanceof ApiError && err.status === 403) {
        setForbiddenMsg(
          err.message ||
            'Access restricted to EXEC-GRC department members, EXEC_AUDITOR, and Enterprise Administrators.',
        );
      } else {
        setErrorMsg(err?.message || 'Failed to query immutable audit trail.');
      }
      setLogs([]);
    } finally {
      setLoading(false);
    }
  }, [offset, entityType, methodFilter, departmentCode, appliedSearch]);

  useEffect(() => {
    void fetchLogs();
  }, [fetchLogs]);

  const handleApplySearch = (e: React.FormEvent) => {
    e.preventDefault();
    setOffset(0);
    setAppliedSearch(searchInput);
  };

  const handleResetFilters = () => {
    setEntityType('ALL');
    setMethodFilter('ALL');
    setDepartmentCode('ALL');
    setSearchInput('');
    setAppliedSearch('');
    setOffset(0);
  };

  if (forbiddenMsg) {
    return (
      <div className="mx-auto max-w-3xl space-y-4 py-8">
        <Alert variant="destructive">
          <Lock className="h-4 w-4" />
          <AlertTitle>HTTP 403 Forbidden — Cross-Department Boundary Enforced</AlertTitle>
          <AlertDescription>{forbiddenMsg}</AlertDescription>
        </Alert>
      </div>
    );
  }

  const redactedCount = logs.filter(
    (l) => summarizeAuditDiff(l.oldValue, l.newValue).redacted > 0,
  ).length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge className="bg-blue-600 font-mono text-xs text-white">EXEC-GRC</Badge>
            <h1 className="text-2xl font-bold tracking-tight">
              Immutable Enterprise Audit Trail & JSON Diff Inspector
            </h1>
            <Badge variant="success" className="gap-1">
              <ShieldCheck className="h-3 w-3" />
              Sensitive Keys Redacted
            </Badge>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Global NestJS interceptor logs every `POST / PUT / PATCH / DELETE` mutation into `audit_logs` with side-by-side `old_data` vs `new_data` snapshots.
          </p>
        </div>

        <Button variant="outline" size="sm" onClick={() => void fetchLogs()} disabled={loading}>
          <RefreshCw className={cn('h-4 w-4', loading && 'animate-spin')} />
          Refresh Feed
        </Button>
      </div>

      {/* KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Matching Audit Records</p>
              <p className="mt-1 font-mono text-2xl font-bold">{total.toLocaleString()}</p>
            </div>
            <div className="rounded-lg bg-blue-500/10 p-2.5 text-blue-600 dark:text-blue-400">
              <FileDiff className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Redacted Payloads (Page)</p>
              <p className="mt-1 font-mono text-2xl font-bold">{redactedCount}</p>
            </div>
            <div className="rounded-lg bg-purple-500/10 p-2.5 text-purple-600 dark:text-purple-400">
              <ShieldAlert className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Active Filter Scope</p>
              <p className="mt-1 font-mono text-sm font-bold">
                {departmentCode} • {methodFilter} • {entityType}
              </p>
            </div>
            <div className="rounded-lg bg-emerald-500/10 p-2.5 text-emerald-600 dark:text-emerald-400">
              <Filter className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Filter Controls */}
      <Card>
        <CardContent className="space-y-3 p-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
            <form onSubmit={handleApplySearch} className="flex flex-1 items-center gap-2">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Search action, endpoint path, actor email, or entity ID..."
                  className="pl-9 text-xs"
                />
              </div>
              <Button type="submit" size="sm">
                Search
              </Button>
              {(entityType !== 'ALL' ||
                methodFilter !== 'ALL' ||
                departmentCode !== 'ALL' ||
                appliedSearch) && (
                <Button type="button" variant="ghost" size="sm" onClick={handleResetFilters}>
                  Reset
                </Button>
              )}
            </form>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filter by Department"
                value={departmentCode}
                onChange={(e) => {
                  setDepartmentCode(e.target.value);
                  setOffset(0);
                }}
                className="h-9 rounded-md border border-input bg-background px-2.5 font-mono text-xs"
              >
                {DEPARTMENT_CODES.map((code) => (
                  <option key={code} value={code}>
                    {code === 'ALL' ? 'All Departments' : code}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter by HTTP Method"
                value={methodFilter}
                onChange={(e) => {
                  setMethodFilter(e.target.value);
                  setOffset(0);
                }}
                className="h-9 rounded-md border border-input bg-background px-2.5 font-mono text-xs"
              >
                {HTTP_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {m === 'ALL' ? 'All HTTP Methods' : m}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {ENTITY_TYPES.map((et) => (
              <button
                key={et}
                type="button"
                onClick={() => {
                  setEntityType(et);
                  setOffset(0);
                }}
                className={cn(
                  'rounded-md border px-2.5 py-1 font-mono text-[11px] font-medium transition',
                  entityType === et
                    ? 'border-blue-600 bg-blue-600 text-white'
                    : 'border-border bg-background text-muted-foreground hover:bg-muted',
                )}
              >
                {et}
              </button>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Audit Records Table */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-3">
          <div>
            <CardTitle className="text-base">Immutable Mutation Log</CardTitle>
            <CardDescription>
              Click any row or <strong>Inspect Diff</strong> to view side-by-side `old_data` vs `new_data` JSON differences.
            </CardDescription>
          </div>
          {total > 0 && (
            <span className="font-mono text-xs text-muted-foreground">
              {offset + 1}–{Math.min(offset + logs.length, total)} of {total}
            </span>
          )}
        </CardHeader>

        <CardContent>
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-12 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Querying immutable audit trail...
            </div>
          ) : errorMsg ? (
            <Alert variant="destructive">
              <AlertDescription>{errorMsg}</AlertDescription>
            </Alert>
          ) : logs.length === 0 ? (
            <div className="rounded-xl border border-dashed py-12 text-center text-sm text-muted-foreground">
              No audit records matched your filter criteria.
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b text-[11px] uppercase tracking-wider text-muted-foreground">
                    <tr>
                      <th className="py-2.5 pr-4">Timestamp</th>
                      <th className="py-2.5 pr-4">Method</th>
                      <th className="py-2.5 pr-4">Action & Endpoint</th>
                      <th className="py-2.5 pr-4">Entity</th>
                      <th className="py-2.5 pr-4">Actor</th>
                      <th className="py-2.5 pr-4">Diff Summary</th>
                      <th className="py-2.5 text-right">JSON Diff</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {logs.map((log) => {
                      const diff = summarizeAuditDiff(log.oldValue, log.newValue);
                      return (
                        <tr
                          key={log.id}
                          onClick={() => setSelectedLog(log)}
                          className="cursor-pointer transition hover:bg-muted/40"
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
                            <div className="font-mono font-semibold">{log.action}</div>
                            {log.path && (
                              <div className="max-w-[240px] truncate font-mono text-[10px] text-muted-foreground">
                                {log.path}
                              </div>
                            )}
                          </td>
                          <td className="whitespace-nowrap py-3 pr-4">
                            <Badge variant="secondary" className="font-mono text-[10px]">
                              {log.entityType}
                            </Badge>
                            {log.department && (
                              <Badge variant="outline" className="ml-1 font-mono text-[10px]">
                                {log.department.code}
                              </Badge>
                            )}
                          </td>
                          <td className="py-3 pr-4">
                            <div className="font-medium">
                              {log.actor?.fullName || log.actor?.email || 'System'}
                            </div>
                            {log.ip && (
                              <div className="font-mono text-[10px] text-muted-foreground">
                                {log.ip}
                              </div>
                            )}
                          </td>
                          <td className="whitespace-nowrap py-3 pr-4 font-mono text-[11px]">
                            <span className="text-emerald-600 dark:text-emerald-400">
                              +{diff.added}
                            </span>{' '}
                            /{' '}
                            <span className="text-amber-600 dark:text-amber-400">
                              ~{diff.changed}
                            </span>{' '}
                            /{' '}
                            <span className="text-rose-600 dark:text-rose-400">
                              -{diff.removed}
                            </span>
                          </td>
                          <td className="whitespace-nowrap py-3 text-right">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedLog(log);
                              }}
                            >
                              <FileDiff className="h-3.5 w-3.5" />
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
              {total > PAGE_SIZE && (
                <div className="mt-4 flex items-center justify-between border-t pt-4">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={offset === 0 || loading}
                    onClick={() => setOffset((p) => Math.max(0, p - PAGE_SIZE))}
                  >
                    <ChevronLeft className="h-4 w-4" />
                    Previous
                  </Button>
                  <span className="font-mono text-xs text-muted-foreground">
                    Page {Math.floor(offset / PAGE_SIZE) + 1} of {Math.ceil(total / PAGE_SIZE)}
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={offset + PAGE_SIZE >= total || loading}
                    onClick={() => setOffset((p) => p + PAGE_SIZE)}
                  >
                    Next
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>

      <AuditDiffModal log={selectedLog} onClose={() => setSelectedLog(null)} />
    </div>
  );
}
