'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardCheck,
  GitCommit,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  Rocket,
  Save,
  Server,
  ShieldCheck,
  Unlock,
  X,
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
import { Label } from '@/components/ui/label';
import { useAuth } from '@/context/auth-context';
import { apiFetch } from '@/lib/api-client';
import { cn } from '@/lib/utils';
import {
  QaCatalogResponse,
  QaChecklistItem,
  QaSignOffItem,
  shortSha,
} from '../qa-types';

export default function QaReleaseSignOffConsolePage() {
  const { hasPermission } = useAuth();
  const canWriteQa = hasPermission('qa:write');
  const canSignOff = hasPermission('qa:signoff');

  const [signOffs, setSignOffs] = useState<QaSignOffItem[]>([]);
  const [catalog, setCatalog] = useState<QaCatalogResponse | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const [checklist, setChecklist] = useState<QaChecklistItem[]>([]);
  const [decisionNotes, setDecisionNotes] = useState('');

  const [loading, setLoading] = useState(true);
  const [savingDraft, setSavingDraft] = useState(false);
  const [approving, setApproving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Create Sign-Off Checklist Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [newReleaseTrainId, setNewReleaseTrainId] = useState('');
  const [creating, setCreating] = useState(false);

  const syncEditorFromItem = useCallback((item: QaSignOffItem | null) => {
    if (!item) {
      setChecklist([]);
      setDecisionNotes('');
      return;
    }
    const items = Array.isArray(item.checklistItems) ? item.checklistItems : [];
    setChecklist(items.map((c) => ({ ...c })));
    setDecisionNotes(item.decisionNotes || '');
  }, []);

  const loadData = useCallback(
    async (preferredId?: string) => {
      setLoading(true);
      setError(null);
      try {
        const [signOffData, catalogData] = await Promise.all([
          apiFetch<QaSignOffItem[]>('/qa/sign-offs'),
          apiFetch<QaCatalogResponse>('/qa/catalog').catch(() => null),
        ]);
        const list = Array.isArray(signOffData) ? signOffData : [];
        setSignOffs(list);
        if (catalogData) {
          setCatalog(catalogData);
          const defaultTrain = catalogData.releaseTrains[0];
          if (defaultTrain) {
            setNewReleaseTrainId((prev) => prev || defaultTrain.id);
          }
        }

        if (list.length > 0) {
          setSelectedId((prev) => {
            const targetId = preferredId ?? prev;
            const current =
              (targetId ? list.find((s) => s.id === targetId) : undefined) ||
              list[0]!;
            syncEditorFromItem(current);
            return current.id;
          });
        } else {
          setSelectedId(null);
          syncEditorFromItem(null);
        }
      } catch (err: any) {
        setError(err?.message || 'Failed to load QA Release Sign-Off checklists.');
      } finally {
        setLoading(false);
      }
    },
    [syncEditorFromItem],
  );

  useEffect(() => {
    loadData();
  }, [loadData]);

  const activeSignOff = useMemo(
    () => signOffs.find((s) => s.id === selectedId) || null,
    [signOffs, selectedId],
  );

  const allChecked = useMemo(
    () => checklist.length > 0 && checklist.every((item) => item.checked === true),
    [checklist],
  );

  const checkedCount = useMemo(
    () => checklist.filter((item) => item.checked).length,
    [checklist],
  );

  const handleSelectSignOff = (item: QaSignOffItem) => {
    setSelectedId(item.id);
    setSuccessMsg(null);
    setError(null);
    syncEditorFromItem(item);
  };

  const handleToggleItem = (key: string) => {
    setChecklist((prev) =>
      prev.map((item) =>
        item.key === key ? { ...item, checked: !item.checked } : item,
      ),
    );
  };

  const handleSaveDraft = async () => {
    if (!activeSignOff) return;
    setSavingDraft(true);
    setError(null);
    setSuccessMsg(null);
    try {
      await apiFetch(`/qa/sign-offs/${activeSignOff.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          checklistItems: checklist,
          decisionNotes,
        }),
      });
      setSuccessMsg(`Saved verification checklist state for ${activeSignOff.code}.`);
      await loadData();
    } catch (err: any) {
      setError(err?.message || 'Failed to save QA checklist state.');
    } finally {
      setSavingDraft(false);
    }
  };

  const handleApproveSignOff = async () => {
    if (!activeSignOff) return;
    setApproving(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const updated = await apiFetch<QaSignOffItem>(
        `/qa/sign-offs/${activeSignOff.id}/approve`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            checklistItems: checklist,
            decisionNotes:
              decisionNotes.trim() ||
              'All mandatory QA release checks verified for Production CD rollout.',
          }),
        },
      );
      setSuccessMsg(
        `QA Sign-Off ${updated.code} APPROVED! Release Train ${updated.releaseTrain?.code || ''} is now READY_FOR_DEPLOY for INFRA-SRE Production CD.`,
      );
      await loadData();
    } catch (err: any) {
      setError(err?.message || 'QA Sign-Off approval blocked.');
    } finally {
      setApproving(false);
    }
  };

  const handleCreateChecklist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newReleaseTrainId) return;
    setCreating(true);
    setError(null);
    try {
      const created = await apiFetch<QaSignOffItem>('/qa/sign-offs', {
        method: 'POST',
        body: JSON.stringify({ releaseTrainId: newReleaseTrainId }),
      });
      setCreateOpen(false);
      await loadData(created.id);
    } catch (err: any) {
      setError(err?.message || 'Failed to initialize QA Sign-Off checklist.');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Badge variant="outline" className="font-mono text-xs">
              QA-REL · MANDATORY PRODUCTION GATE
            </Badge>
          </div>
          <h1 className="mt-1 text-2xl font-bold tracking-tight">
            Mandatory QA Release Sign-Off Console
          </h1>
          <p className="text-sm text-muted-foreground">
            Verify all E2E regression, zero-critical vulnerability, and 1-click rollback checks to unlock Production CD in INFRA-SRE.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => loadData()}
            disabled={loading}
          >
            <RefreshCw className={cn('h-4 w-4', loading && 'animate-spin')} />
            Refresh
          </Button>
          <Button variant="outline" size="sm" asChild>
            <Link href="/ws/qa/releases">
              <Rocket className="h-4 w-4" />
              Release Trains
            </Link>
          </Button>
          {canWriteQa && (
            <Button size="sm" onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" />
              New Sign-Off Checklist
            </Button>
          )}
        </div>
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>QA Sign-Off Gate Validation</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {successMsg && (
        <Alert className="border-emerald-500/40 bg-emerald-500/10">
          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          <AlertTitle>QA Governance Gate Updated</AlertTitle>
          <AlertDescription>{successMsg}</AlertDescription>
        </Alert>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-20 text-muted-foreground">
          <Loader2 className="mr-2 h-5 w-5 animate-spin" />
          Loading mandatory QA Sign-Off checklists...
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Left Selector List */}
          <Card className="lg:col-span-4">
            <CardHeader className="border-b px-4 py-3">
              <CardTitle className="text-sm font-semibold">
                Release Sign-Off Records ({signOffs.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="divide-y p-0">
              {signOffs.length === 0 ? (
                <div className="p-6 text-center text-xs text-muted-foreground">
                  No sign-off checklists initialized yet.
                </div>
              ) : (
                signOffs.map((item) => {
                  const selected = item.id === selectedId;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelectSignOff(item)}
                      className={cn(
                        'w-full p-4 text-left transition-colors hover:bg-muted/40',
                        selected && 'bg-primary/10 border-l-2 border-l-primary',
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-bold text-primary">
                          {item.code}
                        </span>
                        <Badge
                          variant={
                            item.status === 'APPROVED'
                              ? 'success'
                              : item.status === 'REJECTED'
                                ? 'destructive'
                                : 'warning'
                          }
                        >
                          {item.status}
                        </Badge>
                      </div>
                      <p className="mt-1 text-sm font-semibold">
                        {item.releaseTrain?.code} — {item.releaseTrain?.versionTag}
                      </p>
                      <p className="mt-0.5 truncate text-xs text-muted-foreground">
                        {item.releaseTrain?.name}
                      </p>
                      <div className="mt-2 flex items-center justify-between font-mono text-[11px] text-muted-foreground">
                        <span>{item.targetSystem?.code || 'SYS-PROD'}</span>
                        <span>SHA {shortSha(item.commitSha)}</span>
                      </div>
                    </button>
                  );
                })
              )}
            </CardContent>
          </Card>

          {/* Right Interactive Checklist & Sign-Off Console */}
          <div className="lg:col-span-8 space-y-4">
            {!activeSignOff ? (
              <Card>
                <CardContent className="py-16 text-center text-sm text-muted-foreground">
                  Select a QA Release Sign-Off record or initialize a new checklist.
                </CardContent>
              </Card>
            ) : (
              <Card>
                <CardHeader className="border-b">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="outline" className="font-mono">
                          {activeSignOff.code}
                        </Badge>
                        <Badge
                          variant={
                            activeSignOff.status === 'APPROVED'
                              ? 'success'
                              : 'warning'
                          }
                        >
                          {activeSignOff.status === 'APPROVED' ? (
                            <>
                              <Unlock className="mr-1 h-3 w-3" />
                              PRODUCTION CD UNLOCKED
                            </>
                          ) : (
                            <>
                              <Lock className="mr-1 h-3 w-3" />
                              AWAITING QA SIGN-OFF
                            </>
                          )}
                        </Badge>
                      </div>
                      <CardTitle className="mt-2 text-lg">
                        {activeSignOff.releaseTrain?.code}:{' '}
                        {activeSignOff.releaseTrain?.name}
                      </CardTitle>
                      <CardDescription className="mt-1 flex flex-wrap items-center gap-3 text-xs">
                        <span className="inline-flex items-center gap-1">
                          <Server className="h-3.5 w-3.5" />
                          Target:{' '}
                          <strong>
                            {activeSignOff.targetSystem?.code || 'SYS-PAY-PROD'}
                          </strong>
                        </span>
                        <span>·</span>
                        <span className="inline-flex items-center gap-1 font-mono">
                          <GitCommit className="h-3.5 w-3.5" />
                          Candidate SHA: {shortSha(activeSignOff.commitSha)}
                        </span>
                        {activeSignOff.signedOffBy && (
                          <>
                            <span>·</span>
                            <span>
                              Signed by{' '}
                              <strong>{activeSignOff.signedOffBy.fullName}</strong>
                            </span>
                          </>
                        )}
                      </CardDescription>
                    </div>

                    <div className="text-right">
                      <span className="font-mono text-sm font-bold">
                        {checkedCount} / {checklist.length} Verified
                      </span>
                      <p className="text-[11px] text-muted-foreground">
                        Mandatory Gates
                      </p>
                    </div>
                  </div>
                </CardHeader>

                <CardContent className="space-y-5 p-6">
                  {/* Interactive Verification Checkboxes */}
                  <div className="space-y-2.5">
                    <Label className="text-xs uppercase tracking-wider text-muted-foreground">
                      Mandatory Pre-Production Verification Items
                    </Label>
                    {checklist.map((item) => (
                      <label
                        key={item.key}
                        className={cn(
                          'flex cursor-pointer items-start gap-3 rounded-lg border p-3.5 transition-colors',
                          item.checked
                            ? 'border-emerald-500/40 bg-emerald-500/10'
                            : 'hover:bg-muted/40',
                        )}
                      >
                        <input
                          type="checkbox"
                          checked={item.checked}
                          disabled={!canWriteQa && !canSignOff}
                          onChange={() => handleToggleItem(item.key)}
                          className="mt-0.5 h-4 w-4 rounded border-input accent-emerald-600"
                        />
                        <div className="flex-1">
                          <p className="text-sm font-medium">{item.label}</p>
                          <p className="font-mono text-[11px] text-muted-foreground">
                            Gate Key: {item.key}
                          </p>
                        </div>
                        {item.checked ? (
                          <Badge variant="success">Verified</Badge>
                        ) : (
                          <Badge variant="warning">Pending</Badge>
                        )}
                      </label>
                    ))}
                  </div>

                  {/* Decision Notes */}
                  <div className="space-y-1.5">
                    <Label htmlFor="qaso-notes">
                      QA Release Sign-Off Decision Notes
                    </Label>
                    <textarea
                      id="qaso-notes"
                      rows={3}
                      value={decisionNotes}
                      disabled={!canWriteQa && !canSignOff}
                      onChange={(e) => setDecisionNotes(e.target.value)}
                      placeholder="Document E2E test run codes (e.g. TRUN-2026-001), PR #1 verification, and rollback readiness..."
                      className="w-full rounded-md border border-input bg-background p-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                    />
                  </div>

                  {/* Gate Action Footer */}
                  <div className="flex flex-col gap-3 rounded-lg border bg-muted/25 p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-center gap-2.5 text-xs">
                      <ShieldCheck
                        className={cn(
                          'h-5 w-5 shrink-0',
                          allChecked ? 'text-emerald-600' : 'text-amber-500',
                        )}
                      />
                      <span>
                        {allChecked
                          ? 'All mandatory QA verification gates are checked. Ready to sign off for Production CD.'
                          : 'Check every mandatory verification item above before signing off for Production CD.'}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {canWriteQa && (
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={savingDraft}
                          onClick={handleSaveDraft}
                        >
                          {savingDraft ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Save className="h-4 w-4" />
                          )}
                          Save Checklist
                        </Button>
                      )}
                      {canSignOff && (
                        <Button
                          size="sm"
                          disabled={!allChecked || approving}
                          onClick={handleApproveSignOff}
                        >
                          {approving ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <ClipboardCheck className="h-4 w-4" />
                          )}
                          Sign Off Release for Production CD
                        </Button>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      )}

      {/* Initialize Sign-Off Checklist Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4">
          <div className="w-full max-w-md rounded-xl border bg-background p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-semibold">
                  Initialize QA Release Checklist
                </h2>
                <p className="text-xs text-muted-foreground">
                  Creates a mandatory pre-production verification checklist for a Release Train.
                </p>
              </div>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setCreateOpen(false)}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>

            <form onSubmit={handleCreateChecklist} className="mt-4 space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="new-qaso-rel">Select Release Train *</Label>
                <select
                  id="new-qaso-rel"
                  value={newReleaseTrainId}
                  onChange={(e) => setNewReleaseTrainId(e.target.value)}
                  className="h-9 w-full rounded-md border bg-background px-3 text-xs"
                >
                  {(catalog?.releaseTrains || []).map((rt) => (
                    <option key={rt.id} value={rt.id}>
                      {rt.code} — {rt.name} ({rt.versionTag})
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setCreateOpen(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={creating || !newReleaseTrainId}>
                  {creating && <Loader2 className="h-4 w-4 animate-spin" />}
                  Create Checklist
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
