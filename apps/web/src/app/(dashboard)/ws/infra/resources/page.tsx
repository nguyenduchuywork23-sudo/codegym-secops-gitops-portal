'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Cpu,
  Database,
  GitBranch,
  HardDrive,
  RefreshCw,
  Workflow,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { apiFetch, ApiError } from '@/lib/api-client';
import { cn } from '@/lib/utils';
import { formatBytes, InfraAccessDenied, InfraWorkspaceHeader } from '../infra-shared';

interface InfraResourcesData {
  capturedAt: string;
  minio: {
    status: 'up' | 'down';
    primaryBucket: string;
    totalBuckets: number;
    totalTrackedFiles: number;
    totalBytes: number;
    buckets: Array<{
      name: string;
      existsInMinio: boolean;
      createdAt: string | null;
      physicalObjects: number;
      physicalBytes: number;
      trackedDbFiles: number;
      trackedDbBytes: number;
      effectiveObjects: number;
      effectiveBytes: number;
      quotaBytes: number;
      utilizationPercent: number;
    }>;
  };
  redis: {
    status: 'up' | 'fallback';
    ping: string;
    version: string;
    uptimeSeconds: number;
    connectedClients: number;
    usedMemoryBytes: number;
    usedMemoryHuman: string;
    usedMemoryPeakHuman: string;
    totalKeys: number;
    opsPerSec: number;
    totalCommandsProcessed: number;
    keyspaceHits: number;
    keyspaceMisses: number;
    activeAuthSessions: number;
    queuedPipelineJobs: number;
  };
  gitea: {
    status: 'up' | 'down';
    url: string;
    version?: string;
    synchronizedRepositories: number;
    openPullRequests: number;
  };
  cicdRunners: {
    totalPipelines: number;
    statusCounts: Record<string, number>;
    passRatePercent: number;
    avgDurationSeconds: number;
    totalSecurityFindings: number;
    recentPipelines: Array<{
      id: string;
      code: string;
      repoFullName: string;
      departmentCode: string;
      branch: string;
      commitSha: string;
      status: string;
      durationSeconds: number | null;
      securityFindingsCount: number;
      createdAt: string;
    }>;
  };
}

export default function InfraResourcesPage() {
  const [data, setData] = useState<InfraResourcesData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ status?: number; message: string } | null>(null);

  const loadResources = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<InfraResourcesData>('/infra/resources');
      setData(res);
    } catch (err) {
      if (err instanceof ApiError) {
        setError({ status: err.status, message: err.message });
      } else {
        setError({ message: (err as Error).message || 'Failed to query live resources' });
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadResources();
  }, [loadResources]);

  return (
    <div className="space-y-6">
      <InfraWorkspaceHeader
        title="Live Infrastructure & Storage Resource Monitor"
        subtitle="Real-time telemetry from MinIO S3 object storage buckets, Redis 7 session/job memory, Gitea Git engine, and CI/CD runner throughput."
        actions={
          <Button variant="outline" size="sm" onClick={loadResources} disabled={loading}>
            <RefreshCw className={cn('h-3.5 w-3.5', loading && 'animate-spin')} />
            Poll Live Telemetry
          </Button>
        }
      />

      {error?.status === 403 ? (
        <InfraAccessDenied message={error.message} />
      ) : error ? (
        <div className="rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive">
          {error.message}
        </div>
      ) : data ? (
        <>
          {/* Engine Health Strip */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardHeader className="pb-2">
                <CardDescription className="flex items-center justify-between">
                  <span>MinIO S3 Object Storage</span>
                  <HardDrive className="h-4 w-4 text-primary" />
                </CardDescription>
                <div className="flex items-center justify-between">
                  <CardTitle className="text-2xl font-bold">
                    {data.minio.totalBuckets} Buckets
                  </CardTitle>
                  <Badge variant={data.minio.status === 'up' ? 'success' : 'destructive'}>
                    {data.minio.status.toUpperCase()}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">
                {data.minio.totalTrackedFiles} versioned artifacts •{' '}
                {formatBytes(data.minio.totalBytes)} physical S3
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardDescription className="flex items-center justify-between">
                  <span>Redis 7 Cache &amp; Queues</span>
                  <Database className="h-4 w-4 text-rose-500" />
                </CardDescription>
                <div className="flex items-center justify-between">
                  <CardTitle className="text-2xl font-bold">
                    {data.redis.usedMemoryHuman}
                  </CardTitle>
                  <Badge variant={data.redis.status === 'up' ? 'success' : 'warning'}>
                    {data.redis.ping}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">
                v{data.redis.version} • {data.redis.totalKeys} keys •{' '}
                {data.redis.activeAuthSessions} active sessions
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardDescription className="flex items-center justify-between">
                  <span>Gitea Git Engine (:3002)</span>
                  <GitBranch className="h-4 w-4 text-emerald-500" />
                </CardDescription>
                <div className="flex items-center justify-between">
                  <CardTitle className="text-2xl font-bold">
                    {data.gitea.synchronizedRepositories} Repos
                  </CardTitle>
                  <Badge variant={data.gitea.status === 'up' ? 'success' : 'destructive'}>
                    {data.gitea.status.toUpperCase()}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">
                v{data.gitea.version || '1.22'} • {data.gitea.openPullRequests} open PR(s)
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardDescription className="flex items-center justify-between">
                  <span>CI/CD Runner Fleet</span>
                  <Cpu className="h-4 w-4 text-cyan-500" />
                </CardDescription>
                <div className="flex items-center justify-between">
                  <CardTitle className="text-2xl font-bold">
                    {data.cicdRunners.passRatePercent}% Pass
                  </CardTitle>
                  <Badge variant="outline">
                    Avg {data.cicdRunners.avgDurationSeconds}s
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">
                {data.cicdRunners.totalPipelines} pipeline runs •{' '}
                {data.cicdRunners.totalSecurityFindings} SAST findings caught
              </CardContent>
            </Card>
          </div>

          {/* MinIO 5-Bucket Quota Breakdown + Redis INFO */}
          <div className="grid gap-6 lg:grid-cols-12">
            <Card className="lg:col-span-7">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <HardDrive className="h-4 w-4 text-primary" />
                  MinIO S3 Bucket Usage &amp; Quotas ({data.minio.buckets.length} Buckets)
                </CardTitle>
                <CardDescription>
                  Live S3 bucket inventory across secops-files, dms-files, vuln-pocs, ci-artifacts,
                  and ats-cvs
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {data.minio.buckets.map((b) => (
                  <div key={b.name} className="space-y-1.5 rounded-lg border p-3 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-foreground">{b.name}</span>
                        {b.existsInMinio ? (
                          <Badge variant="success" className="gap-1 px-2 py-0 text-[10px]">
                            <CheckCircle2 className="h-2.5 w-2.5" />
                            Provisioned
                          </Badge>
                        ) : (
                          <Badge variant="warning" className="px-2 py-0 text-[10px]">
                            Pending
                          </Badge>
                        )}
                      </div>
                      <span className="font-mono text-muted-foreground">
                        <strong className="text-foreground">
                          {formatBytes(b.effectiveBytes)}
                        </strong>{' '}
                        / {formatBytes(b.quotaBytes)} ({b.effectiveObjects} objects)
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-primary transition-all"
                        style={{
                          width: `${Math.min(100, Math.max(b.effectiveBytes > 0 ? 4 : 1, b.utilizationPercent))}%`,
                        }}
                      />
                    </div>
                    <div className="flex justify-between text-[11px] text-muted-foreground">
                      <span>Physical S3 Objects: {b.physicalObjects}</span>
                      <span>Tracked Versioned DB Files: {b.trackedDbFiles}</span>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>

            <Card className="lg:col-span-5">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Activity className="h-4 w-4 text-primary" />
                  Live Redis 7 Memory &amp; Queue Telemetry
                </CardTitle>
                <CardDescription>
                  Queried directly via Redis INFO &amp; DBSIZE
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-2.5 text-xs">
                {[
                  { label: 'Engine Version', value: `Redis ${data.redis.version}` },
                  { label: 'Used Memory (RSS)', value: data.redis.usedMemoryHuman },
                  { label: 'Peak Memory', value: data.redis.usedMemoryPeakHuman },
                  { label: 'Keyspace DBSIZE', value: `${data.redis.totalKeys} keys` },
                  { label: 'Connected Clients', value: String(data.redis.connectedClients) },
                  { label: 'Instantaneous Ops/sec', value: `${data.redis.opsPerSec} ops/s` },
                  {
                    label: 'Total Commands Processed',
                    value: data.redis.totalCommandsProcessed.toLocaleString(),
                  },
                  {
                    label: 'Keyspace Hits / Misses',
                    value: `${data.redis.keyspaceHits} / ${data.redis.keyspaceMisses}`,
                  },
                  {
                    label: 'Active JWT Refresh Sessions',
                    value: String(data.redis.activeAuthSessions),
                  },
                  {
                    label: 'Queued / Running CI Jobs',
                    value: String(data.redis.queuedPipelineJobs),
                  },
                  {
                    label: 'Server Uptime',
                    value: `${Math.floor(data.redis.uptimeSeconds / 60)}m ${data.redis.uptimeSeconds % 60}s`,
                  },
                ].map((row) => (
                  <div
                    key={row.label}
                    className="flex items-center justify-between border-b pb-2 last:border-0 last:pb-0"
                  >
                    <span className="text-muted-foreground">{row.label}</span>
                    <span className="font-mono font-semibold text-foreground">{row.value}</span>
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>

          {/* CI/CD Runner Throughput Table */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Workflow className="h-4 w-4 text-primary" />
                CI/CD Runner Throughput &amp; Recent Execution Telemetry
              </CardTitle>
              <CardDescription>
                SUCCESS: {data.cicdRunners.statusCounts.SUCCESS ?? 0} • FAILED:{' '}
                {data.cicdRunners.statusCounts.FAILED ?? 0} • QUEUED/RUNNING:{' '}
                {(data.cicdRunners.statusCounts.QUEUED ?? 0) +
                  (data.cicdRunners.statusCounts.RUNNING ?? 0)}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b text-muted-foreground">
                      <th className="pb-2.5 font-medium">Pipeline Code</th>
                      <th className="pb-2.5 font-medium">Repository</th>
                      <th className="pb-2.5 font-medium">Branch &amp; Commit</th>
                      <th className="pb-2.5 font-medium">Status</th>
                      <th className="pb-2.5 font-medium">Duration</th>
                      <th className="pb-2.5 text-right font-medium">SAST Findings</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {data.cicdRunners.recentPipelines.map((p) => (
                      <tr key={p.id} className="hover:bg-muted/30">
                        <td className="py-2.5 pr-3 font-mono font-semibold text-primary">
                          {p.code}
                        </td>
                        <td className="py-2.5 pr-3 font-medium text-foreground">
                          {p.repoFullName}
                        </td>
                        <td className="py-2.5 pr-3 font-mono text-[11px] text-muted-foreground">
                          {p.branch} @ {p.commitSha.slice(0, 8)}
                        </td>
                        <td className="py-2.5 pr-3">
                          <Badge
                            variant={
                              p.status === 'SUCCESS'
                                ? 'success'
                                : p.status === 'FAILED'
                                  ? 'destructive'
                                  : 'warning'
                            }
                          >
                            {p.status}
                          </Badge>
                        </td>
                        <td className="py-2.5 pr-3 font-mono text-muted-foreground">
                          {p.durationSeconds ? `${p.durationSeconds}s` : '—'}
                        </td>
                        <td className="py-2.5 text-right font-mono font-semibold">
                          {p.securityFindingsCount}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </>
      ) : null}
    </div>
  );
}
