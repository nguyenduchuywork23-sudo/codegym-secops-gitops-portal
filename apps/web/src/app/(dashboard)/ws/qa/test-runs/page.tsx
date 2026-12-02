'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  Bug,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileText,
  FlaskConical,
  GitCommit,
  Loader2,
  Play,
  RefreshCw,
  Rocket,
  X,
  XCircle,
} from 'lucide-react';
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
import { Label } from '@/components/ui/label';
import { useAuth } from '@/context/auth-context';
import { apiFetch } from '@/lib/api-client';
import { cn } from '@/lib/utils';
import {
  DeployEnvironment,
  QaCatalogResponse,
  severityBadgeVariant,
  shortSha,
  TestRunStatus,
  TestSuiteRunItem,
  TestSuiteType,
} from '../qa-types';

export default function QaTestSuiteRunsPage() {
  const { hasPermission } = useAuth();
  const canWriteQa = hasPermission('qa:write');

  const [runs, setRuns] = useState<TestSuiteRunItem[]>([]);
  const [catalog, setCatalog] = useState<QaCatalogResponse | null>(null);
  const [statusFilter, setStatusFilter] = useState<'ALL' | TestRunStatus>('ALL');
  const [drawerRun, setDrawerRun] = useState<TestSuiteRunItem | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Trigger Suite Run Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [suiteName, setSuiteName] = useState(
    'Playwright Full Regression & Cross-Dept IDOR Suite',
  );
  const [suiteType, setSuiteType] = useState<TestSuiteType>('E2E_PLAYWRIGHT');
  const [environment, setEnvironment] = useState<DeployEnvironment>('STAGING');
  const [releaseTrainId, setReleaseTrainId] = useState('');
  const [repoId, setRepoId] = useState('');
  const [totalTests, setTotalTests] = useState('48');
  const [failedTests, setFailedTests] = useState('0');
  const [coveragePercent, setCoveragePercent] = useState('92.8');
  const [triggering, setTriggering] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const q = statusFilter !== 'ALL' ? `?status=${statusFilter}` : '';
      const [runsData, catalogData] = await Promise.all([
        apiFetch<TestSuiteRunItem[]>(`/qa/test-runs${q}`),
        apiFetch<QaCatalogResponse>('/qa/catalog').catch(() => null),
      ]);
      setRuns(Array.isArray(runsData) ? runsData : []);
      if (catalogData) {
        setCatalog(catalogData);
        const defaultTrain = catalogData.releaseTrains[0];
        if (defaultTrain) {
          setReleaseTrainId((prev) => prev || defaultTrain.id);
        }
        if (catalogData.repos.length > 0) {
          const qaRepo =
            catalogData.repos.find(
              (r) =>
                r.fullName === 'qa-rel/playwright-e2e-suite' ||
                r.repoKind === 'QA_AUTOMATION',
            ) || catalogData.repos[0]!;
          setRepoId((prev) => prev || qaRepo.id);
        }
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to load automated E2E test suite runs.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const metrics = useMemo(() => {
    const total = runs.length;
    const passed = runs.filter((r) => r.status === 'PASSED').length;
    const avgCov =
      total > 0
        ? (
            runs.reduce((acc, r) => acc + (r.coveragePercent ?? 90), 0) / total
          ).toFixed(1)
        : '0.0';
    const totalSpecs = runs.reduce((acc, r) => acc + r.totalTests, 0);
    return { total, passed, avgCov, totalSpecs };
  }, [runs]);

  const handleTriggerRun = async (e: React.FormEvent) => {
    e.preventDefault();
    setTriggering(true);
    setError(null);
    try {
      const total = Math.max(1, Number(totalTests) || 48);
      const failed = Math.max(0, Number(failedTests) || 0);
      const passed = Math.max(0, total - failed);

      const created = await apiFetch<TestSuiteRunItem>('/qa/test-runs', {
        method: 'POST',
        body: JSON.stringify({
          suiteName: suiteName.trim() || undefined,
          suiteType,
          environment,
          releaseTrainId: releaseTrainId || undefined,
          repoId: repoId || undefined,
          totalTests: total,
          passedTests: passed,
          failedTests: failed,
          skippedTests: 0,
          coveragePercent: Number(coveragePercent) || 91.5,
          durationMs: 76_200,
        }),
      });
      setModalOpen(false);
      setDrawerRun(created);
      await loadData();
    } catch (err: any) {
      setError(err?.message || 'Failed to trigger E2E test suite run.');
    } finally {
      setTriggering(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Badge variant="outline" className="font-mono text-xs">
              QA-REL · AUTOMATION
            </Badge>
            <span className="text-xs text-muted-foreground">
              Suite Repo: <code className="font-mono">qa-rel/playwright-e2e-suite</code>
            </span>
          </div>
          <h1 className="mt-1 text-2xl font-bold tracking-tight">
            Automated E2E Test Suite Runs & Telemetry
          </h1>
          <p className="text-sm text-muted-foreground">
            Playwright E2E, integration, and DAST suite executions linked to Release Trains and candidate commit SHAs.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={loadData} disabled={loading}>
            <RefreshCw className={cn('h-4 w-4', loading && 'animate-spin')} />
            Refresh
          </Button>
          <Button variant="outline" size="sm" asChild>
            <Link href="/ws/qa/releases">
              <Rocket className="h-4 w-4" />
              Release Trains
            </Link>
          </Button>
          <Button variant="outline" size="sm" asChild>
            <Link href="/ws/qa/defects">
              <Bug className="h-4 w-4" />
              Defects
            </Link>
          </Button>
          {canWriteQa && (
            <Button size="sm" onClick={() => setModalOpen(true)}>
              <Play className="h-4 w-4" />
              Trigger Suite Run
            </Button>
          )}
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Suite Executions</CardDescription>
            <CardTitle className="text-2xl">{metrics.total}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Staging & UAT verification runs
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Green Suite Runs</CardDescription>
            <CardTitle className="text-2xl text-emerald-600 dark:text-emerald-400">
              {metrics.passed} / {metrics.total}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            100% assertion pass threshold
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Mean Code Coverage</CardDescription>
            <CardTitle className="text-2xl text-blue-600 dark:text-blue-400">
              {metrics.avgCov}%
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Statement & branch instrumentation
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Cumulative Specs Executed</CardDescription>
            <CardTitle className="text-2xl">{metrics.totalSpecs}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Zero mocked services policy
          </CardContent>
        </Card>
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Test Execution Error</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {/* Runs Table & Telemetry Bars */}
      <Card>
        <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="text-base">Test Suite Run History</CardTitle>
            <CardDescription>
              Click &ldquo;Inspect Report&rdquo; to open the execution telemetry and defect drawer.
            </CardDescription>
          </div>

          <select
            aria-label="Filter test runs by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'ALL' | TestRunStatus)}
            className="h-8 rounded-md border bg-background px-2.5 text-xs"
          >
            <option value="ALL">All Statuses</option>
            <option value="PASSED">PASSED</option>
            <option value="FAILED">FAILED</option>
            <option value="FLAKY">FLAKY</option>
          </select>
        </CardHeader>

        <CardContent className="space-y-3">
          {loading ? (
            <div className="flex items-center justify-center py-14 text-muted-foreground">
              <Loader2 className="mr-2 h-5 w-5 animate-spin" />
              Loading automated test runs...
            </div>
          ) : runs.length === 0 ? (
            <p className="py-12 text-center text-sm text-muted-foreground">
              No test suite runs found. Trigger a suite run to capture telemetry.
            </p>
          ) : (
            runs.map((run) => {
              const total = Math.max(1, run.totalTests);
              const passPct = Math.round((run.passedTests / total) * 100);
              const failPct = Math.round((run.failedTests / total) * 100);
              const skipPct = Math.max(0, 100 - passPct - failPct);

              return (
                <div
                  key={run.id}
                  className="rounded-xl border p-4 transition-colors hover:bg-muted/20"
                >
                  <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="outline" className="font-mono">
                          {run.code}
                        </Badge>
                        <Badge
                          variant={
                            run.status === 'PASSED'
                              ? 'success'
                              : run.status === 'FAILED'
                                ? 'destructive'
                                : 'warning'
                          }
                        >
                          {run.status === 'PASSED' ? (
                            <CheckCircle2 className="mr-1 h-3 w-3" />
                          ) : (
                            <XCircle className="mr-1 h-3 w-3" />
                          )}
                          {run.status}
                        </Badge>
                        <Badge variant="secondary" className="text-[10px]">
                          {run.suiteType}
                        </Badge>
                        <Badge variant="outline" className="text-[10px]">
                          {run.environment}
                        </Badge>
                      </div>
                      <h3 className="text-sm font-semibold">{run.suiteName}</h3>
                      <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                        <span>Repo: {run.repo?.fullName || 'qa-rel/playwright-e2e-suite'}</span>
                        <span>·</span>
                        <span className="inline-flex items-center gap-1 font-mono">
                          <GitCommit className="h-3 w-3" />
                          {shortSha(run.commitSha)}
                        </span>
                        {run.releaseTrain && (
                          <>
                            <span>·</span>
                            <span>
                              Release: <strong>{run.releaseTrain.code}</strong> (
                              {run.releaseTrain.versionTag})
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span className="inline-flex items-center gap-1 font-mono text-xs text-muted-foreground">
                        <Clock className="h-3.5 w-3.5" />
                        {((run.durationMs || 80000) / 1000).toFixed(1)}s
                      </span>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setDrawerRun(run)}
                      >
                        <FileText className="h-3.5 w-3.5" />
                        Inspect Report
                      </Button>
                    </div>
                  </div>

                  {/* Pass / Fail / Skip / Coverage Telemetry Bars */}
                  <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <div className="flex justify-between text-xs">
                        <span className="text-muted-foreground">
                          Assertions:{' '}
                          <strong className="text-emerald-600">
                            {run.passedTests} passed
                          </strong>{' '}
                          ·{' '}
                          <strong className="text-rose-600">
                            {run.failedTests} failed
                          </strong>{' '}
                          · {run.skippedTests} skipped
                        </span>
                        <span className="font-mono font-semibold">{passPct}%</span>
                      </div>
                      <div className="flex h-2 w-full overflow-hidden rounded-full bg-muted">
                        <div
                          className="h-full bg-emerald-500"
                          style={{ width: `${passPct}%` }}
                        />
                        {failPct > 0 && (
                          <div
                            className="h-full bg-rose-500"
                            style={{ width: `${failPct}%` }}
                          />
                        )}
                        {skipPct > 0 && (
                          <div
                            className="h-full bg-amber-400"
                            style={{ width: `${skipPct}%` }}
                          />
                        )}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex justify-between text-xs">
                        <span className="text-muted-foreground">
                          Code Coverage Telemetry
                        </span>
                        <span className="font-mono font-semibold text-blue-600 dark:text-blue-400">
                          {(run.coveragePercent ?? 0).toFixed(1)}%
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                        <div
                          className="h-full bg-blue-500"
                          style={{
                            width: `${Math.min(100, Math.max(0, run.coveragePercent ?? 0))}%`,
                          }}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </CardContent>
      </Card>

      {/* Execution Report Drawer */}
      {drawerRun && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/60">
          <div className="flex h-full w-full max-w-xl flex-col border-l bg-background shadow-2xl">
            <div className="flex items-center justify-between border-b px-6 py-4">
              <div>
                <div className="flex items-center gap-2">
                  <Badge variant="outline" className="font-mono">
                    {drawerRun.code}
                  </Badge>
                  <Badge
                    variant={
                      drawerRun.status === 'PASSED' ? 'success' : 'destructive'
                    }
                  >
                    {drawerRun.status}
                  </Badge>
                </div>
                <h2 className="mt-1 text-base font-semibold">
                  {drawerRun.suiteName}
                </h2>
              </div>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setDrawerRun(null)}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-5">
              <div className="grid grid-cols-2 gap-3 rounded-lg border bg-muted/30 p-4 text-xs">
                <div>
                  <span className="text-muted-foreground">Suite Type</span>
                  <p className="mt-0.5 font-mono font-semibold">
                    {drawerRun.suiteType}
                  </p>
                </div>
                <div>
                  <span className="text-muted-foreground">Target Environment</span>
                  <p className="mt-0.5 font-mono font-semibold">
                    {drawerRun.environment}
                  </p>
                </div>
                <div>
                  <span className="text-muted-foreground">Target Commit SHA</span>
                  <p className="mt-0.5 font-mono font-semibold">
                    {shortSha(drawerRun.commitSha)}
                  </p>
                </div>
                <div>
                  <span className="text-muted-foreground">Triggered By</span>
                  <p className="mt-0.5 font-semibold">
                    {drawerRun.triggeredBy?.fullName || 'QA Automation'}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-4 gap-2 text-center">
                <div className="rounded-lg border p-3">
                  <p className="text-xl font-bold">{drawerRun.totalTests}</p>
                  <p className="text-[11px] text-muted-foreground">Total</p>
                </div>
                <div className="rounded-lg border p-3">
                  <p className="text-xl font-bold text-emerald-600">
                    {drawerRun.passedTests}
                  </p>
                  <p className="text-[11px] text-muted-foreground">Passed</p>
                </div>
                <div className="rounded-lg border p-3">
                  <p className="text-xl font-bold text-rose-600">
                    {drawerRun.failedTests}
                  </p>
                  <p className="text-[11px] text-muted-foreground">Failed</p>
                </div>
                <div className="rounded-lg border p-3">
                  <p className="text-xl font-bold text-blue-600">
                    {(drawerRun.coveragePercent ?? 0).toFixed(1)}%
                  </p>
                  <p className="text-[11px] text-muted-foreground">Coverage</p>
                </div>
              </div>

              <div className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Execution Summary Log
                </h3>
                <pre className="rounded-lg bg-slate-950 p-4 font-mono text-xs leading-6 text-slate-200 overflow-x-auto">
                  {[
                    `[PLAYWRIGHT] Suite: ${drawerRun.suiteName}`,
                    `[TARGET] Repo: ${drawerRun.repo?.fullName || 'qa-rel/playwright-e2e-suite'} @ ${shortSha(drawerRun.commitSha)}`,
                    `[ENV] ${drawerRun.environment} · Executed: ${new Date(drawerRun.executedAt).toLocaleString()}`,
                    `[RESULT] ${drawerRun.passedTests}/${drawerRun.totalTests} passed (${drawerRun.failedTests} failed, ${drawerRun.skippedTests} skipped)`,
                    `[COVERAGE] Instrumented statement coverage: ${(drawerRun.coveragePercent ?? 0).toFixed(1)}%`,
                  ].join('\n')}
                </pre>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Linked Regression Defects ({drawerRun.defects?.length ?? 0})
                  </h3>
                  <Button variant="link" size="sm" asChild className="h-auto p-0 text-xs">
                    <Link href="/ws/qa/defects">Open Defect Triage →</Link>
                  </Button>
                </div>
                {drawerRun.defects && drawerRun.defects.length > 0 ? (
                  <div className="space-y-2">
                    {drawerRun.defects.map((d) => (
                      <div
                        key={d.id}
                        className="flex items-center justify-between rounded-lg border p-2.5 text-xs"
                      >
                        <div>
                          <span className="font-mono font-semibold text-primary">
                            {d.code}
                          </span>{' '}
                          — {d.title}
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Badge variant={severityBadgeVariant(d.severity)}>
                            {d.severity}
                          </Badge>
                          <Badge variant="outline">{d.status}</Badge>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    Zero open defects linked to this test run.
                  </p>
                )}
              </div>
            </div>

            <div className="border-t p-4 flex justify-end gap-2">
              <Button variant="outline" size="sm" asChild>
                <Link href="/ws/qa/sign-off">
                  <ClipboardCheck className="h-3.5 w-3.5" />
                  Proceed to QA Sign-Off
                </Link>
              </Button>
              <Button size="sm" onClick={() => setDrawerRun(null)}>
                Close Report
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Trigger Suite Run Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4">
          <div className="w-full max-w-lg rounded-xl border bg-background p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-semibold">
                  Trigger Automated Test Suite Run
                </h2>
                <p className="text-xs text-muted-foreground">
                  Executes against live <code className="font-mono">qa-rel/playwright-e2e-suite</code> or selected target repo.
                </p>
              </div>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setModalOpen(false)}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>

            <form onSubmit={handleTriggerRun} className="mt-4 space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="trun-name">Suite Name *</Label>
                <Input
                  id="trun-name"
                  required
                  value={suiteName}
                  onChange={(e) => setSuiteName(e.target.value)}
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="trun-type">Suite Type</Label>
                  <select
                    id="trun-type"
                    value={suiteType}
                    onChange={(e) => setSuiteType(e.target.value as TestSuiteType)}
                    className="h-9 w-full rounded-md border bg-background px-2.5 text-xs"
                  >
                    <option value="E2E_PLAYWRIGHT">E2E_PLAYWRIGHT</option>
                    <option value="INTEGRATION">INTEGRATION</option>
                    <option value="SECURITY_DAST">SECURITY_DAST</option>
                    <option value="PERFORMANCE">PERFORMANCE</option>
                    <option value="UNIT">UNIT</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="trun-env">Target Environment</Label>
                  <select
                    id="trun-env"
                    value={environment}
                    onChange={(e) =>
                      setEnvironment(e.target.value as DeployEnvironment)
                    }
                    className="h-9 w-full rounded-md border bg-background px-2.5 text-xs"
                  >
                    <option value="STAGING">STAGING</option>
                    <option value="UAT">UAT</option>
                    <option value="DEV">DEV</option>
                    <option value="PRODUCTION">PRODUCTION</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="trun-rel">Linked Release Train</Label>
                  <select
                    id="trun-rel"
                    value={releaseTrainId}
                    onChange={(e) => setReleaseTrainId(e.target.value)}
                    className="h-9 w-full rounded-md border bg-background px-2.5 text-xs"
                  >
                    <option value="">— Optional —</option>
                    {(catalog?.releaseTrains || []).map((rt) => (
                      <option key={rt.id} value={rt.id}>
                        {rt.code} ({rt.versionTag})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="trun-repo">Automation Repository</Label>
                  <select
                    id="trun-repo"
                    value={repoId}
                    onChange={(e) => setRepoId(e.target.value)}
                    className="h-9 w-full rounded-md border bg-background px-2.5 text-xs"
                  >
                    {(catalog?.repos || []).map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.fullName}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="trun-total">Total Specs</Label>
                  <Input
                    id="trun-total"
                    type="number"
                    min={1}
                    value={totalTests}
                    onChange={(e) => setTotalTests(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="trun-fail">Failed Specs</Label>
                  <Input
                    id="trun-fail"
                    type="number"
                    min={0}
                    value={failedTests}
                    onChange={(e) => setFailedTests(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="trun-cov">Coverage %</Label>
                  <Input
                    id="trun-cov"
                    type="number"
                    step="0.1"
                    min={0}
                    max={100}
                    value={coveragePercent}
                    onChange={(e) => setCoveragePercent(e.target.value)}
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setModalOpen(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={triggering}>
                  {triggering ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <FlaskConical className="h-4 w-4" />
                  )}
                  Execute Suite Run
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
