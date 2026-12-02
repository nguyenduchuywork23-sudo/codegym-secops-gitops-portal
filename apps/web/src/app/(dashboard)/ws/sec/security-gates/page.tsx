'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Code2,
  Edit3,
  FileCode,
  GitCommit,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  X,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { apiFetch, ApiError } from '@/lib/api-client';
import { cn } from '@/lib/utils';
import { DepartmentAccessDenied, SecWorkspaceHeader } from '../sec-shared';

interface GatePolicyItem {
  id: string;
  code: string;
  name: string;
  description: string | null;
  ruleRepoId: string | null;
  maxCriticalVulns: number;
  maxHighVulns: number;
  blockPrMerge: boolean;
  blockProdDeploy: boolean;
  requireSastPass: boolean;
  isActive: boolean;
  ruleRepo: { id: string; name: string; fullName: string; orgName: string } | null;
  createdBy: { fullName: string; email: string };
}

interface RuleRepoItem {
  id: string;
  name: string;
  fullName: string;
  orgName: string;
  description: string | null;
  latestCommitSha: string | null;
  liveTreeSha: string | null;
  ruleFiles: Array<{
    path: string;
    name: string;
    sha: string;
    size: number;
    content: string;
    isRuleYaml: boolean;
  }>;
  recentCommits: Array<{
    sha: string;
    message: string;
    authorName: string;
    date: string | null;
  }>;
}

interface RepoGateEvaluation {
  repoId: string;
  name: string;
  fullName: string;
  orgName: string;
  latestCommitSha: string | null;
  latestBuildStatus: string;
  openCriticalVulns: number;
  openHighVulns: number;
  totalOpenVulns: number;
  prMergeAllowed: boolean;
  prodDeployAllowed: boolean;
  prBlockingReasons: string[];
  cdBlockingReasons: string[];
}

interface SecurityGatesPayload {
  policies: GatePolicyItem[];
  ruleRepositories: RuleRepoItem[];
  evaluations: RepoGateEvaluation[];
}

export default function CyberSecSecurityGatesPage() {
  const [data, setData] = useState<SecurityGatesPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ status?: number; message: string } | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [selectedRulePath, setSelectedRulePath] = useState<string>('');
  const [showPolicyModal, setShowPolicyModal] = useState(false);
  const [editingPolicy, setEditingPolicy] = useState<GatePolicyItem | null>(null);
  const [saving, setSaving] = useState(false);

  // Form fields
  const [polCode, setPolCode] = useState('');
  const [polName, setPolName] = useState('');
  const [polDescription, setPolDescription] = useState('');
  const [polMaxCrit, setPolMaxCrit] = useState(0);
  const [polMaxHigh, setPolMaxHigh] = useState(2);
  const [polBlockPr, setPolBlockPr] = useState(true);
  const [polBlockProd, setPolBlockProd] = useState(true);
  const [polRequireSast, setPolRequireSast] = useState(true);
  const [polActive, setPolActive] = useState(true);

  const loadGates = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<SecurityGatesPayload>('/sec/security-gates');
      setData(res);
      const firstRepo = res.ruleRepositories[0];
      if (firstRepo && firstRepo.ruleFiles.length > 0 && !selectedRulePath) {
        const yamlRule =
          firstRepo.ruleFiles.find((f) => f.isRuleYaml) ?? firstRepo.ruleFiles[0];
        setSelectedRulePath(yamlRule.path);
      }
    } catch (err) {
      if (err instanceof ApiError) {
        setError({ status: err.status, message: err.message });
      } else {
        setError({ message: (err as Error).message || 'Failed to load security gates' });
      }
    } finally {
      setLoading(false);
    }
  }, [selectedRulePath]);

  useEffect(() => {
    loadGates();
  }, [loadGates]);

  const openCreateModal = () => {
    setEditingPolicy(null);
    setPolCode('');
    setPolName('');
    setPolDescription('');
    setPolMaxCrit(0);
    setPolMaxHigh(0);
    setPolBlockPr(true);
    setPolBlockProd(true);
    setPolRequireSast(true);
    setPolActive(true);
    setShowPolicyModal(true);
  };

  const openEditModal = (p: GatePolicyItem) => {
    setEditingPolicy(p);
    setPolCode(p.code);
    setPolName(p.name);
    setPolDescription(p.description ?? '');
    setPolMaxCrit(p.maxCriticalVulns);
    setPolMaxHigh(p.maxHighVulns);
    setPolBlockPr(p.blockPrMerge);
    setPolBlockProd(p.blockProdDeploy);
    setPolRequireSast(p.requireSastPass);
    setPolActive(p.isActive);
    setShowPolicyModal(true);
  };

  const handleTogglePolicy = async (p: GatePolicyItem) => {
    setSaving(true);
    try {
      await apiFetch(`/sec/security-gates/${p.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !p.isActive }),
      });
      setFeedback(`Policy ${p.code} ${!p.isActive ? 'activated' : 'disabled'}.`);
      await loadGates();
    } catch (err) {
      setFeedback((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleSavePolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editingPolicy) {
        await apiFetch(`/sec/security-gates/${editingPolicy.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            name: polName,
            description: polDescription,
            maxCriticalVulns: Number(polMaxCrit),
            maxHighVulns: Number(polMaxHigh),
            blockPrMerge: polBlockPr,
            blockProdDeploy: polBlockProd,
            requireSastPass: polRequireSast,
            isActive: polActive,
          }),
        });
        setFeedback(`Updated Security Gate Policy ${editingPolicy.code}.`);
      } else {
        const created = await apiFetch<GatePolicyItem>('/sec/security-gates', {
          method: 'POST',
          body: JSON.stringify({
            code: polCode || undefined,
            name: polName,
            description: polDescription || undefined,
            maxCriticalVulns: Number(polMaxCrit),
            maxHighVulns: Number(polMaxHigh),
            blockPrMerge: polBlockPr,
            blockProdDeploy: polBlockProd,
            requireSastPass: polRequireSast,
            isActive: polActive,
          }),
        });
        setFeedback(`Created Security Gate Policy ${created.code}.`);
      }
      setShowPolicyModal(false);
      await loadGates();
    } catch (err) {
      setFeedback((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleReEvaluate = async (repoFullName: string) => {
    setSaving(true);
    try {
      const res = await apiFetch<RepoGateEvaluation>(
        `/sec/security-gates/evaluate?repo=${encodeURIComponent(repoFullName)}`,
      );
      setFeedback(
        `Gate check for ${res.fullName}: PR Merge ${res.prMergeAllowed ? 'ALLOWED' : 'BLOCKED'} • Prod CD ${res.prodDeployAllowed ? 'ALLOWED' : 'BLOCKED'} (${res.openCriticalVulns} Critical, ${res.openHighVulns} High).`,
      );
      await loadGates();
    } catch (err) {
      setFeedback((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const primaryRuleRepo = data?.ruleRepositories[0] ?? null;
  const activeRuleFile =
    primaryRuleRepo?.ruleFiles.find((f) => f.path === selectedRulePath) ??
    primaryRuleRepo?.ruleFiles[0] ??
    null;

  return (
    <div className="space-y-6">
      <SecWorkspaceHeader
        title="CI/CD Security Gate Policies & Live Semgrep SAST Rules"
        subtitle="Enforce automated PR merge blocks and Zero-Critical Production CD deployment gates backed by cyber-sec/semgrep-security-rules."
        actions={
          <>
            <Button variant="outline" size="sm" onClick={loadGates} disabled={loading}>
              <RefreshCw className={cn('h-3.5 w-3.5', loading && 'animate-spin')} />
              Refresh Gates
            </Button>
            <Button size="sm" onClick={openCreateModal}>
              <Plus className="h-3.5 w-3.5" />
              New Gate Policy
            </Button>
          </>
        }
      />

      {feedback && (
        <div className="flex items-center justify-between rounded-xl border border-primary/30 bg-primary/5 px-4 py-2.5 text-xs font-medium text-foreground">
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback(null)}>
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {error?.status === 403 ? (
        <DepartmentAccessDenied departmentCode="CYBER-SEC" message={error.message} />
      ) : error ? (
        <div className="rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive">
          {error.message}
        </div>
      ) : data ? (
        <>
          {/* Gate Policies Cards */}
          <div className="grid gap-4 md:grid-cols-2">
            {data.policies.map((pol) => (
              <Card
                key={pol.id}
                className={cn(
                  'transition-all',
                  pol.isActive ? 'border-primary/35' : 'opacity-70',
                )}
              >
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-primary">
                          {pol.code}
                        </span>
                        <Badge variant={pol.isActive ? 'success' : 'secondary'}>
                          {pol.isActive ? 'ACTIVE ENFORCED' : 'DISABLED'}
                        </Badge>
                      </div>
                      <CardTitle className="text-base">{pol.name}</CardTitle>
                      {pol.description && (
                        <CardDescription className="text-xs">
                          {pol.description}
                        </CardDescription>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 px-2.5 text-xs"
                        onClick={() => openEditModal(pol)}
                      >
                        <Edit3 className="h-3 w-3" />
                        Configure
                      </Button>
                      <Button
                        size="sm"
                        variant={pol.isActive ? 'secondary' : 'default'}
                        className="h-7 px-2.5 text-xs"
                        disabled={saving}
                        onClick={() => handleTogglePolicy(pol)}
                      >
                        {pol.isActive ? 'Disable' : 'Enable'}
                      </Button>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3 text-xs">
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    <div className="rounded-lg border bg-muted/25 p-2">
                      <div className="text-[10px] text-muted-foreground">Max CRITICAL</div>
                      <div className="mt-0.5 font-mono text-sm font-bold text-red-600 dark:text-red-400">
                        &le; {pol.maxCriticalVulns}
                      </div>
                    </div>
                    <div className="rounded-lg border bg-muted/25 p-2">
                      <div className="text-[10px] text-muted-foreground">Max HIGH</div>
                      <div className="mt-0.5 font-mono text-sm font-bold text-orange-600 dark:text-orange-400">
                        &le; {pol.maxHighVulns}
                      </div>
                    </div>
                    <div className="rounded-lg border bg-muted/25 p-2">
                      <div className="text-[10px] text-muted-foreground">Block PR Merge</div>
                      <div className="mt-0.5 font-semibold">
                        {pol.blockPrMerge ? 'Enforced' : 'Advisory'}
                      </div>
                    </div>
                    <div className="rounded-lg border bg-muted/25 p-2">
                      <div className="text-[10px] text-muted-foreground">Block Prod CD</div>
                      <div className="mt-0.5 font-semibold">
                        {pol.blockProdDeploy ? 'Enforced' : 'Advisory'}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
                    <span>
                      Rule Pack:{' '}
                      <strong className="font-mono text-foreground">
                        {pol.ruleRepo?.fullName || 'cyber-sec/semgrep-security-rules'}
                      </strong>
                    </span>
                    <span>SAST Required: {pol.requireSastPass ? 'Yes' : 'No'}</span>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>

          {/* Live Repository Gate Evaluation Table */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <Sliders className="h-4 w-4 text-primary" />
                Live Application Repository Gate Evaluation
              </CardTitle>
              <CardDescription>
                Real-time verification of PR Merge &amp; Production CD unlock status against active
                SecurityGatePolicy thresholds
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b text-muted-foreground">
                      <th className="pb-2.5 font-medium">Application Repository</th>
                      <th className="pb-2.5 font-medium">HEAD Commit</th>
                      <th className="pb-2.5 text-center font-medium">Open CRITICAL</th>
                      <th className="pb-2.5 text-center font-medium">Open HIGH</th>
                      <th className="pb-2.5 font-medium">PR Merge Gate</th>
                      <th className="pb-2.5 font-medium">Prod CD Gate</th>
                      <th className="pb-2.5 text-right font-medium">Evaluate</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {data.evaluations.map((ev) => (
                      <tr key={ev.repoId} className="hover:bg-muted/30">
                        <td className="py-3 pr-3 font-medium text-foreground">{ev.fullName}</td>
                        <td className="py-3 pr-3 font-mono text-[11px] text-muted-foreground">
                          {ev.latestCommitSha ? ev.latestCommitSha.slice(0, 8) : '—'}
                        </td>
                        <td className="py-3 text-center font-mono font-bold text-red-600 dark:text-red-400">
                          {ev.openCriticalVulns}
                        </td>
                        <td className="py-3 text-center font-mono font-bold text-orange-600 dark:text-orange-400">
                          {ev.openHighVulns}
                        </td>
                        <td className="py-3 pr-3">
                          {ev.prMergeAllowed ? (
                            <Badge variant="success" className="gap-1">
                              <CheckCircle2 className="h-3 w-3" />
                              PASSED
                            </Badge>
                          ) : (
                            <Badge variant="destructive" className="gap-1">
                              <ShieldAlert className="h-3 w-3" />
                              BLOCKED
                            </Badge>
                          )}
                        </td>
                        <td className="py-3 pr-3">
                          {ev.prodDeployAllowed ? (
                            <Badge variant="success" className="gap-1">
                              <ShieldCheck className="h-3 w-3" />
                              UNLOCKED
                            </Badge>
                          ) : (
                            <Badge variant="destructive" className="gap-1">
                              <ShieldAlert className="h-3 w-3" />
                              BLOCKED
                            </Badge>
                          )}
                        </td>
                        <td className="py-3 text-right">
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 text-xs"
                            disabled={saving}
                            onClick={() => handleReEvaluate(ev.fullName)}
                          >
                            Run Gate Check
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>

          {/* Live Semgrep Rule Repository Explorer */}
          {primaryRuleRepo && (
            <Card>
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <CardTitle className="flex items-center gap-2 text-base">
                      <Code2 className="h-4 w-4 text-primary" />
                      Live SAST Rule Pack — {primaryRuleRepo.fullName}
                    </CardTitle>
                    <CardDescription>
                      Fetched live from Gitea ({primaryRuleRepo.description})
                    </CardDescription>
                  </div>
                  <Badge variant="outline" className="gap-1.5 font-mono text-xs">
                    <GitCommit className="h-3.5 w-3.5" />
                    {(primaryRuleRepo.liveTreeSha || primaryRuleRepo.latestCommitSha || '').slice(
                      0,
                      10,
                    )}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="grid gap-4 lg:grid-cols-12">
                <div className="space-y-3 lg:col-span-4">
                  <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Repository Files ({primaryRuleRepo.ruleFiles.length})
                  </div>
                  <div className="space-y-1">
                    {primaryRuleRepo.ruleFiles.map((file) => {
                      const active = activeRuleFile?.path === file.path;
                      return (
                        <button
                          key={file.path}
                          type="button"
                          onClick={() => setSelectedRulePath(file.path)}
                          className={cn(
                            'flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left text-xs transition-colors',
                            active
                              ? 'border-primary bg-primary/10 font-semibold text-primary'
                              : 'border-border bg-background text-foreground hover:bg-muted/50',
                          )}
                        >
                          <span className="flex items-center gap-2 truncate font-mono">
                            <FileCode className="h-3.5 w-3.5 shrink-0" />
                            {file.path}
                          </span>
                          <span className="text-[10px] text-muted-foreground">{file.size}B</span>
                        </button>
                      );
                    })}
                  </div>

                  {primaryRuleRepo.recentCommits.length > 0 && (
                    <div className="space-y-1.5 border-t pt-3">
                      <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        Recent Rule Commits
                      </div>
                      {primaryRuleRepo.recentCommits.map((c) => (
                        <div key={c.sha} className="rounded-md border bg-muted/20 p-2 text-xs">
                          <div className="font-mono text-[11px] font-semibold text-primary">
                            {c.sha.slice(0, 8)}
                          </div>
                          <div className="mt-0.5 text-foreground">{c.message}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="lg:col-span-8">
                  {activeRuleFile ? (
                    <div className="overflow-hidden rounded-xl border bg-slate-950 text-slate-100">
                      <div className="flex items-center justify-between border-b border-slate-800 bg-slate-900 px-4 py-2 font-mono text-xs">
                        <span>{activeRuleFile.path}</span>
                        <span className="text-slate-400">
                          blob {activeRuleFile.sha.slice(0, 8)}
                        </span>
                      </div>
                      <pre className="max-h-[420px] overflow-auto p-4 font-mono text-xs leading-relaxed">
                        <code>{activeRuleFile.content}</code>
                      </pre>
                    </div>
                  ) : (
                    <div className="rounded-xl border p-8 text-center text-sm text-muted-foreground">
                      No rule files found in {primaryRuleRepo.fullName}.
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          )}
        </>
      ) : null}

      {/* Create / Edit Gate Policy Modal */}
      {showPolicyModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-lg rounded-xl border bg-card p-6 shadow-xl">
            <div className="flex items-center justify-between border-b pb-3">
              <h2 className="text-base font-bold">
                {editingPolicy
                  ? `Configure Security Gate (${editingPolicy.code})`
                  : 'Create CI/CD Security Gate Policy'}
              </h2>
              <Button variant="ghost" size="icon" onClick={() => setShowPolicyModal(false)}>
                <X className="h-4 w-4" />
              </Button>
            </div>

            <form onSubmit={handleSavePolicy} className="mt-4 space-y-4 text-xs">
              {!editingPolicy && (
                <div className="space-y-1">
                  <Label className="text-xs">Policy Code (optional)</Label>
                  <Input
                    value={polCode}
                    onChange={(e) => setPolCode(e.target.value)}
                    placeholder="GATE-SEC-CRIT-02"
                    className="font-mono text-xs"
                  />
                </div>
              )}

              <div className="space-y-1">
                <Label className="text-xs">Policy Name *</Label>
                <Input
                  required
                  value={polName}
                  onChange={(e) => setPolName(e.target.value)}
                  placeholder="Zero-Critical PR & Production CD Gate"
                />
              </div>

              <div className="space-y-1">
                <Label className="text-xs">Description</Label>
                <textarea
                  rows={2}
                  value={polDescription}
                  onChange={(e) => setPolDescription(e.target.value)}
                  className="w-full rounded-md border border-input bg-background p-2 text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs">Max Open CRITICAL Vulns</Label>
                  <Input
                    type="number"
                    min={0}
                    value={polMaxCrit}
                    onChange={(e) => setPolMaxCrit(Number(e.target.value))}
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Max Open HIGH Vulns</Label>
                  <Input
                    type="number"
                    min={0}
                    value={polMaxHigh}
                    onChange={(e) => setPolMaxHigh(Number(e.target.value))}
                  />
                </div>
              </div>

              <div className="space-y-2 rounded-lg border bg-muted/20 p-3">
                <label className="flex items-center gap-2 font-medium">
                  <input
                    type="checkbox"
                    checked={polBlockPr}
                    onChange={(e) => setPolBlockPr(e.target.checked)}
                  />
                  Block Pull Request merge when thresholds are exceeded
                </label>
                <label className="flex items-center gap-2 font-medium">
                  <input
                    type="checkbox"
                    checked={polBlockProd}
                    onChange={(e) => setPolBlockProd(e.target.checked)}
                  />
                  Block Production CD Sync on open CRITICAL vulnerabilities
                </label>
                <label className="flex items-center gap-2 font-medium">
                  <input
                    type="checkbox"
                    checked={polRequireSast}
                    onChange={(e) => setPolRequireSast(e.target.checked)}
                  />
                  Require Semgrep SAST stage pass
                </label>
                <label className="flex items-center gap-2 font-medium">
                  <input
                    type="checkbox"
                    checked={polActive}
                    onChange={(e) => setPolActive(e.target.checked)}
                  />
                  Policy Active
                </label>
              </div>

              <div className="flex justify-end gap-2 border-t pt-3">
                <Button type="button" variant="outline" onClick={() => setShowPolicyModal(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={saving}>
                  Save Gate Policy
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
