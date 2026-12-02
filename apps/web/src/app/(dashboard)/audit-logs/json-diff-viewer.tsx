'use client';

import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  Copy,
  Eye,
  EyeOff,
  FileDiff,
  Globe,
  Layers,
  ShieldAlert,
  Terminal,
  User,
  X,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export interface AuditLogEntry {
  id: string;
  actorId?: string | null;
  ip?: string | null;
  userAgent?: string | null;
  method?: string | null;
  path?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  statusCode?: number | null;
  oldValue?: any;
  newValue?: any;
  createdAt: string;
  actor?: {
    id: string;
    email: string;
    fullName: string;
  } | null;
}

export type DiffChangeKind = 'added' | 'removed' | 'changed' | 'unchanged';

export interface DiffEntry {
  path: string;
  kind: DiffChangeKind;
  oldVal: unknown;
  newVal: unknown;
  isRedacted: boolean;
}

function isPlainObject(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

function flattenObject(obj: unknown, prefix = '', out: Record<string, unknown> = {}): Record<string, unknown> {
  if (obj === null || obj === undefined) {
    if (prefix) out[prefix] = obj;
    return out;
  }

  if (!isPlainObject(obj)) {
    out[prefix || '(root)'] = obj;
    return out;
  }

  const entries = Object.entries(obj);
  if (entries.length === 0 && prefix) {
    out[prefix] = {};
    return out;
  }

  for (const [key, val] of entries) {
    const nextKey = prefix ? `${prefix}.${key}` : key;
    if (isPlainObject(val) && Object.keys(val).length > 0 && nextKey.split('.').length <= 4) {
      flattenObject(val, nextKey, out);
    } else {
      out[nextKey] = val;
    }
  }

  return out;
}

function valuesEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  return JSON.stringify(a) === JSON.stringify(b);
}

export function computeJsonDiff(oldValue: unknown, newValue: unknown): DiffEntry[] {
  const hasOld = oldValue !== null && oldValue !== undefined;
  const hasNew = newValue !== null && newValue !== undefined;

  if (!hasOld && !hasNew) return [];

  const flatOld = hasOld ? flattenObject(oldValue) : {};
  const flatNew = hasNew ? flattenObject(newValue) : {};

  const allKeys = Array.from(new Set([...Object.keys(flatOld), ...Object.keys(flatNew)])).sort();

  return allKeys.map((path) => {
    const inOld = Object.prototype.hasOwnProperty.call(flatOld, path);
    const inNew = Object.prototype.hasOwnProperty.call(flatNew, path);
    const oldVal = flatOld[path];
    const newVal = flatNew[path];

    let kind: DiffChangeKind = 'unchanged';
    if (!inOld && inNew) {
      kind = 'added';
    } else if (inOld && !inNew) {
      kind = 'removed';
    } else if (!valuesEqual(oldVal, newVal)) {
      kind = 'changed';
    }

    const isRedacted =
      oldVal === '[REDACTED]' ||
      newVal === '[REDACTED]' ||
      JSON.stringify(newVal ?? '').includes('[REDACTED]');

    return { path, kind, oldVal, newVal, isRedacted };
  });
}

export function summarizeAuditDiff(oldValue: unknown, newValue: unknown) {
  const entries = computeJsonDiff(oldValue, newValue);
  let added = 0;
  let removed = 0;
  let changed = 0;
  let redacted = 0;

  for (const e of entries) {
    if (e.kind === 'added') added += 1;
    else if (e.kind === 'removed') removed += 1;
    else if (e.kind === 'changed') changed += 1;
    if (e.isRedacted) redacted += 1;
  }

  return { added, removed, changed, redacted, total: entries.length };
}

function formatInlineValue(val: unknown): string {
  if (val === undefined) return '—';
  if (val === null) return 'null';
  if (typeof val === 'string') return val.length > 180 ? `${val.slice(0, 177)}...` : val;
  if (typeof val === 'number' || typeof val === 'boolean') return String(val);
  try {
    const s = JSON.stringify(val);
    return s.length > 180 ? `${s.slice(0, 177)}...` : s;
  } catch {
    return String(val);
  }
}

function prettyJsonLines(val: unknown): string[] {
  if (val === null || val === undefined) {
    return ['// No snapshot recorded (null)'];
  }
  try {
    return JSON.stringify(val, null, 2).split('\n');
  } catch {
    return [String(val)];
  }
}

interface AuditDiffModalProps {
  log: AuditLogEntry | null;
  onClose: () => void;
}

export function AuditDiffModal({ log, onClose }: AuditDiffModalProps) {
  const [activeTab, setActiveTab] = useState<'highlighted' | 'side-by-side' | 'metadata'>('highlighted');
  const [showUnchanged, setShowUnchanged] = useState(false);
  const [copied, setCopied] = useState(false);

  const diffEntries = useMemo(
    () => (log ? computeJsonDiff(log.oldValue, log.newValue) : []),
    [log],
  );

  const summary = useMemo(
    () => (log ? summarizeAuditDiff(log.oldValue, log.newValue) : { added: 0, removed: 0, changed: 0, redacted: 0, total: 0 }),
    [log],
  );

  const oldLines = useMemo(() => (log ? prettyJsonLines(log.oldValue) : []), [log]);
  const newLines = useMemo(() => (log ? prettyJsonLines(log.newValue) : []), [log]);

  const changedTopKeys = useMemo(() => {
    const set = new Set<string>();
    for (const d of diffEntries) {
      if (d.kind !== 'unchanged') {
        const leaf = d.path.split('.').pop();
        if (leaf) set.add(`"${leaf}"`);
      }
    }
    return set;
  }, [diffEntries]);

  if (!log) return null;

  const visibleDiffs = showUnchanged
    ? diffEntries
    : diffEntries.filter((d) => d.kind !== 'unchanged');

  const handleCopyJson = () => {
    const payload = JSON.stringify(
      {
        id: log.id,
        timestamp: log.createdAt,
        action: log.action,
        entityType: log.entityType,
        entityId: log.entityId,
        actor: log.actor ?? log.actorId,
        ip: log.ip,
        oldValue: log.oldValue,
        newValue: log.newValue,
      },
      null,
      2,
    );
    navigator.clipboard?.writeText(payload);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-end bg-slate-950/60 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="flex h-full w-full max-w-4xl flex-col border-l border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-950"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between border-b border-slate-200 bg-slate-50/80 px-6 py-4 dark:border-slate-800 dark:bg-slate-900/70">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex h-7 w-7 items-center justify-center rounded-md bg-blue-600/10 text-blue-600 dark:text-blue-400">
                <FileDiff className="h-4 w-4" />
              </div>
              <h2 className="text-base font-bold tracking-tight text-slate-900 dark:text-slate-100">
                Audit Mutation Inspector
              </h2>
              <Badge variant="secondary" className="font-mono text-[11px]">
                {log.entityType}
              </Badge>
              {log.method && (
                <Badge
                  variant="outline"
                  className={cn(
                    'font-mono text-[10px]',
                    log.method === 'DELETE'
                      ? 'border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-400'
                      : log.method === 'POST'
                        ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                        : 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300',
                  )}
                >
                  {log.method} {log.statusCode ?? 200}
                </Badge>
              )}
            </div>
            <p className="font-mono text-xs text-slate-600 dark:text-slate-400">
              {log.action} {log.entityId ? `• ID: ${log.entityId}` : ''}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={handleCopyJson}>
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Copied' : 'Copy JSON'}
            </Button>
            <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close diff viewer">
              <X className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {/* Summary & View Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-6 py-3 dark:border-slate-800">
          <div className="flex items-center gap-1.5 rounded-lg bg-slate-100 p-1 dark:bg-slate-900">
            <button
              type="button"
              onClick={() => setActiveTab('highlighted')}
              className={cn(
                'rounded-md px-3 py-1.5 text-xs font-medium transition-colors',
                activeTab === 'highlighted'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white',
              )}
            >
              Highlighted Changes ({summary.added + summary.changed + summary.removed})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('side-by-side')}
              className={cn(
                'rounded-md px-3 py-1.5 text-xs font-medium transition-colors',
                activeTab === 'side-by-side'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white',
              )}
            >
              Side-by-Side JSON
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('metadata')}
              className={cn(
                'rounded-md px-3 py-1.5 text-xs font-medium transition-colors',
                activeTab === 'metadata'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white',
              )}
            >
              Context & Metadata
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            {summary.added > 0 && (
              <span className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 font-mono font-semibold text-emerald-700 dark:text-emerald-300">
                +{summary.added} added
              </span>
            )}
            {summary.changed > 0 && (
              <span className="rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 font-mono font-semibold text-amber-700 dark:text-amber-300">
                ~{summary.changed} modified
              </span>
            )}
            {summary.removed > 0 && (
              <span className="rounded-md border border-rose-500/30 bg-rose-500/10 px-2 py-0.5 font-mono font-semibold text-rose-700 dark:text-rose-300">
                -{summary.removed} removed
              </span>
            )}
            {summary.redacted > 0 && (
              <span className="inline-flex items-center gap-1 rounded-md border border-purple-500/30 bg-purple-500/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-purple-700 dark:text-purple-300">
                <ShieldAlert className="h-3 w-3" />
                {summary.redacted} redacted
              </span>
            )}
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6">
          {activeTab === 'highlighted' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <p className="text-xs text-muted-foreground">
                  Comparing <code className="rounded bg-slate-100 px-1 py-0.5 dark:bg-slate-800">oldValue</code> before mutation against{' '}
                  <code className="rounded bg-slate-100 px-1 py-0.5 dark:bg-slate-800">newValue</code> after mutation.
                </p>
                {diffEntries.some((d) => d.kind === 'unchanged') && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setShowUnchanged((prev) => !prev)}
                    className="h-7 text-xs"
                  >
                    {showUnchanged ? (
                      <>
                        <EyeOff className="h-3.5 w-3.5" />
                        Hide unchanged
                      </>
                    ) : (
                      <>
                        <Eye className="h-3.5 w-3.5" />
                        Show unchanged ({diffEntries.filter((d) => d.kind === 'unchanged').length})
                      </>
                    )}
                  </Button>
                )}
              </div>

              {visibleDiffs.length === 0 ? (
                <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
                  No field-level differences detected between <code className="font-mono">oldValue</code> and{' '}
                  <code className="font-mono">newValue</code>. Switch to <strong>Side-by-Side JSON</strong> to inspect raw payloads.
                </div>
              ) : (
                <div className="divide-y rounded-lg border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                  {visibleDiffs.map((entry) => (
                    <div
                      key={entry.path}
                      className={cn(
                        'grid gap-2 px-4 py-3 text-xs md:grid-cols-12 md:items-center',
                        entry.kind === 'added' && 'bg-emerald-500/[0.05]',
                        entry.kind === 'removed' && 'bg-rose-500/[0.05]',
                        entry.kind === 'changed' && 'bg-amber-500/[0.06]',
                      )}
                    >
                      <div className="flex items-center gap-2 md:col-span-4">
                        <span
                          className={cn(
                            'inline-flex h-5 w-5 shrink-0 items-center justify-center rounded font-mono text-[11px] font-bold',
                            entry.kind === 'added' &&
                              'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300',
                            entry.kind === 'removed' &&
                              'bg-rose-500/20 text-rose-700 dark:text-rose-300',
                            entry.kind === 'changed' &&
                              'bg-amber-500/20 text-amber-700 dark:text-amber-300',
                            entry.kind === 'unchanged' &&
                              'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400',
                          )}
                        >
                          {entry.kind === 'added'
                            ? '+'
                            : entry.kind === 'removed'
                              ? '−'
                              : entry.kind === 'changed'
                                ? '~'
                                : '='}
                        </span>
                        <span className="break-all font-mono font-semibold text-slate-800 dark:text-slate-200">
                          {entry.path}
                        </span>
                      </div>

                      <div className="md:col-span-8">
                        {entry.kind === 'changed' ? (
                          <div className="grid gap-2 sm:grid-cols-[1fr_auto_1fr] sm:items-center">
                            <div className="break-all rounded border border-rose-500/25 bg-rose-500/10 px-2.5 py-1.5 font-mono text-[11px] text-rose-800 dark:text-rose-200">
                              {formatInlineValue(entry.oldVal)}
                            </div>
                            <ArrowRight className="hidden h-3.5 w-3.5 text-slate-400 sm:block" />
                            <div className="break-all rounded border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-1.5 font-mono text-[11px] text-emerald-800 dark:text-emerald-200">
                              {formatInlineValue(entry.newVal)}
                            </div>
                          </div>
                        ) : entry.kind === 'added' ? (
                          <div
                            className={cn(
                              'break-all rounded border px-2.5 py-1.5 font-mono text-[11px]',
                              entry.isRedacted
                                ? 'border-purple-500/30 bg-purple-500/10 text-purple-800 dark:text-purple-200'
                                : 'border-emerald-500/25 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200',
                            )}
                          >
                            {formatInlineValue(entry.newVal)}
                          </div>
                        ) : entry.kind === 'removed' ? (
                          <div className="break-all rounded border border-rose-500/25 bg-rose-500/10 px-2.5 py-1.5 font-mono text-[11px] line-through text-rose-800 dark:text-rose-200">
                            {formatInlineValue(entry.oldVal)}
                          </div>
                        ) : (
                          <div className="break-all rounded bg-slate-100 px-2.5 py-1.5 font-mono text-[11px] text-slate-600 dark:bg-slate-900 dark:text-slate-400">
                            {formatInlineValue(entry.newVal)}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'side-by-side' && (
            <div className="grid gap-4 lg:grid-cols-2">
              <div className="flex flex-col overflow-hidden rounded-lg border border-slate-200 dark:border-slate-800">
                <div className="flex items-center justify-between border-b border-slate-200 bg-rose-500/10 px-3 py-2 dark:border-slate-800">
                  <span className="font-mono text-xs font-semibold text-rose-800 dark:text-rose-300">
                    oldValue (Previous State)
                  </span>
                  <span className="font-mono text-[10px] text-muted-foreground">
                    {oldLines.length} lines
                  </span>
                </div>
                <pre className="max-h-[520px] overflow-auto bg-slate-950 p-3 font-mono text-[11px] leading-relaxed text-slate-200">
                  {oldLines.map((line, idx) => {
                    const isModifiedLine = Array.from(changedTopKeys).some((k) => line.includes(k));
                    return (
                      <div
                        key={idx}
                        className={cn(
                          ' flex px-1',
                          isModifiedLine && log.oldValue !== null && 'bg-rose-500/20 text-rose-200',
                        )}
                      >
                        <span className="mr-3 w-7 shrink-0 select-none text-right text-slate-600">
                          {idx + 1}
                        </span>
                        <span className="whitespace-pre-wrap break-all">{line}</span>
                      </div>
                    );
                  })}
                </pre>
              </div>

              <div className="flex flex-col overflow-hidden rounded-lg border border-slate-200 dark:border-slate-800">
                <div className="flex items-center justify-between border-b border-slate-200 bg-emerald-500/10 px-3 py-2 dark:border-slate-800">
                  <span className="font-mono text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                    newValue (Mutated State)
                  </span>
                  <span className="font-mono text-[10px] text-muted-foreground">
                    {newLines.length} lines
                  </span>
                </div>
                <pre className="max-h-[520px] overflow-auto bg-slate-950 p-3 font-mono text-[11px] leading-relaxed text-slate-200">
                  {newLines.map((line, idx) => {
                    const isRedactedLine = line.includes('[REDACTED]');
                    const isModifiedLine = Array.from(changedTopKeys).some((k) => line.includes(k));
                    return (
                      <div
                        key={idx}
                        className={cn(
                          'flex px-1',
                          isRedactedLine
                            ? 'bg-purple-500/25 text-purple-200'
                            : isModifiedLine && log.newValue !== null && 'bg-emerald-500/20 text-emerald-200',
                        )}
                      >
                        <span className="mr-3 w-7 shrink-0 select-none text-right text-slate-600">
                          {idx + 1}
                        </span>
                        <span className="whitespace-pre-wrap break-all">{line}</span>
                      </div>
                    );
                  })}
                </pre>
              </div>
            </div>
          )}

          {activeTab === 'metadata' && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="rounded-lg border p-4 space-y-2">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  <User className="h-3.5 w-3.5" />
                  Actor Identity
                </div>
                <p className="text-sm font-semibold">
                  {log.actor?.fullName || 'System / Unauthenticated Actor'}
                </p>
                <p className="font-mono text-xs text-muted-foreground">
                  {log.actor?.email || log.actorId || '—'}
                </p>
              </div>

              <div className="rounded-lg border p-4 space-y-2">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  <Globe className="h-3.5 w-3.5" />
                  Network & Client Origin
                </div>
                <p className="font-mono text-sm font-semibold">IP: {log.ip || '—'}</p>
                <p className="break-all text-xs text-muted-foreground">
                  {log.userAgent || 'No User-Agent header recorded'}
                </p>
              </div>

              <div className="rounded-lg border p-4 space-y-2">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  <Terminal className="h-3.5 w-3.5" />
                  HTTP Route & Status
                </div>
                <p className="font-mono text-sm font-semibold">
                  {log.method || 'MUTATION'} {log.path || log.action}
                </p>
                <p className="text-xs text-muted-foreground">
                  HTTP Status Code: <span className="font-mono font-semibold">{log.statusCode ?? 200}</span>
                </p>
              </div>

              <div className="rounded-lg border p-4 space-y-2">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  <Layers className="h-3.5 w-3.5" />
                  Target Entity & Audit Record
                </div>
                <p className="font-mono text-sm font-semibold">
                  {log.entityType} {log.entityId ? `(${log.entityId})` : ''}
                </p>
                <p className="text-xs text-muted-foreground">
                  Recorded at {new Date(log.createdAt).toLocaleString()} • Audit ID: {log.id.slice(0, 8)}
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
