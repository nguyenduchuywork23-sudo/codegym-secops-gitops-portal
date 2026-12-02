'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Calculator,
  CheckCircle2,
  Download,
  FileCode2,
  FileUp,
  GitCommit,
  Lock,
  MessageSquare,
  Paperclip,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldQuestion,
  X,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { apiFetch, ApiError } from '@/lib/api-client';
import { cn } from '@/lib/utils';
import {
  computeCvss31,
  CvssMetricState,
  DepartmentAccessDenied,
  formatSlaCountdown,
  parseCvssVectorSafe,
  SecWorkspaceHeader,
  severityBadgeClass,
  statusBadgeClass,
  VulnSeverity,
  VulnStatus,
} from '../sec-shared';

interface SecVulnItem {
  id: string;
  projectId: string;
  repoId: string | null;
  commitSha: string | null;
  filePath: string | null;
  code: string;
  title: string;
  description: string;
  impact: string | null;
  remediation: string | null;
  references: string | null;
  affectedAsset: string | null;
  cweId: string | null;
  owaspCategory: string | null;
  cvssVector: string | null;
  cvssScore: number;
  severity: VulnSeverity;
  status: VulnStatus;
  slaDeadline: string | null;
  riskJustification: string | null;
  approvalRequestId: string | null;
  createdAt: string;
  project: { id: string; code: string; name: string };
  repo: {
    id: string;
    name: string;
    fullName: string;
    orgName: string;
    latestCommitSha: string | null;
  } | null;
  reportedBy: { id: string; email: string; fullName: string };
  assignedTo: { id: string; email: string; fullName: string } | null;
  approvalRequest: {
    id: string;
    status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';
    currentStep: number;
    totalSteps: number;
    summary: string | null;
    decidedAt: string | null;
  } | null;
  pocFiles: Array<{
    id: string;
    fileId: string;
    caption: string | null;
    createdAt: string;
    downloadUrl: string | null;
    fileName: string;
    mimeType: string;
    sizeBytes: number;
    uploadedBy: { fullName: string; email: string };
  }>;
  comments: Array<{
    id: string;
    content: string;
    isInternal: boolean;
    createdAt: string;
    author: { fullName: string; email: string; jobTitle: string | null };
  }>;
  pocCount: number;
  commentCount: number;
}

interface SecCatalog {
  projects: Array<{ id: string; code: string; name: string; repoId: string | null }>;
  repositories: Array<{
    id: string;
    name: string;
    fullName: string;
    orgName: string;
    repoKind: string;
    latestCommitSha: string | null;
  }>;
  users: Array<{ id: string; fullName: string; email: string; department: string | null }>;
}

const CVSS_METRIC_CONFIG: Array<{
  key: keyof CvssMetricState;
  label: string;
  options: Array<{ value: string; text: string }>;
}> = [
  {
    key: 'AV',
    label: 'Attack Vector (AV)',
    options: [
      { value: 'N', text: 'Network (N)' },
      { value: 'A', text: 'Adjacent (A)' },
      { value: 'L', text: 'Local (L)' },
      { value: 'P', text: 'Physical (P)' },
    ],
  },
  {
    key: 'AC',
    label: 'Attack Complexity (AC)',
    options: [
      { value: 'L', text: 'Low (L)' },
      { value: 'H', text: 'High (H)' },
    ],
  },
  {
    key: 'PR',
    label: 'Privileges Required (PR)',
    options: [
      { value: 'N', text: 'None (N)' },
      { value: 'L', text: 'Low (L)' },
      { value: 'H', text: 'High (H)' },
    ],
  },
  {
    key: 'UI',
    label: 'User Interaction (UI)',
    options: [
      { value: 'N', text: 'None (N)' },
      { value: 'R', text: 'Required (R)' },
    ],
  },
  {
    key: 'S',
    label: 'Scope (S)',
    options: [
      { value: 'U', text: 'Unchanged (U)' },
      { value: 'C', text: 'Changed (C)' },
    ],
  },
  {
    key: 'C',
    label: 'Confidentiality (C)',
    options: [
      { value: 'N', text: 'None (N)' },
      { value: 'L', text: 'Low (L)' },
      { value: 'H', text: 'High (H)' },
    ],
  },
  {
    key: 'I',
    label: 'Integrity (I)',
    options: [
      { value: 'N', text: 'None (N)' },
      { value: 'L', text: 'Low (L)' },
      { value: 'H', text: 'High (H)' },
    ],
  },
  {
    key: 'A',
    label: 'Availability (A)',
    options: [
      { value: 'N', text: 'None (N)' },
      { value: 'L', text: 'Low (L)' },
      { value: 'H', text: 'High (H)' },
    ],
  },
];

const LIFECYCLE_STEPS: VulnStatus[] = [
  'DRAFT',
  'OPEN',
  'IN_PROGRESS',
  'READY_FOR_RETEST',
  'CLOSED',
  'RISK_ACCEPTED',
];

export default function CyberSecVulnerabilitiesPage() {
  const [items, setItems] = useState<SecVulnItem[]>([]);
  const [catalog, setCatalog] = useState<SecCatalog>({
    projects: [],
    repositories: [],
    users: [],
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ status?: number; message: string } | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null,
  );

  // Filters
  const [search, setSearch] = useState('');
  const [severityFilter, setSeverityFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [repoFilter, setRepoFilter] = useState<string>('ALL');

  // Detail & Modals
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showExceptionModal, setShowExceptionModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Create Form State
  const [cvssMetrics, setCvssMetrics] = useState<CvssMetricState>(() =>
    parseCvssVectorSafe('CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:U/C:H/I:L/A:N'),
  );
  const [formProjectId, setFormProjectId] = useState('');
  const [formRepoId, setFormRepoId] = useState('');
  const [formCommitSha, setFormCommitSha] = useState('');
  const [formFilePath, setFormFilePath] = useState('');
  const [formTitle, setFormTitle] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formImpact, setFormImpact] = useState('');
  const [formRemediation, setFormRemediation] = useState('');
  const [formAffectedAsset, setFormAffectedAsset] = useState('');
  const [formCweId, setFormCweId] = useState('CWE-639');
  const [formOwasp, setFormOwasp] = useState('API1:2023 - Broken Object Level Authorization');
  const [formAssigneeId, setFormAssigneeId] = useState('');
  const [formInitialStatus, setFormInitialStatus] = useState<VulnStatus>('OPEN');

  // PoC Upload State
  const [pocCaption, setPocCaption] = useState('');
  const [pocTextSnippet, setPocTextSnippet] = useState('');
  const [pocFileName, setPocFileName] = useState('poc-evidence.txt');

  // Exception Modal State
  const [excJustification, setExcJustification] = useState('');
  const [excControls, setExcControls] = useState('');

  // Comment State
  const [newComment, setNewComment] = useState('');

  const computedCvss = useMemo(() => computeCvss31(cvssMetrics), [cvssMetrics]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [vulnList, cat] = await Promise.all([
        apiFetch<SecVulnItem[]>('/sec/vulnerabilities'),
        apiFetch<SecCatalog>('/sec/catalog'),
      ]);
      setItems(vulnList);
      setCatalog(cat);
      if (!formProjectId && cat.projects[0]) {
        setFormProjectId(cat.projects[0].id);
      }
      if (!formRepoId && cat.repositories[0]) {
        const defaultRepo =
          cat.repositories.find((r) => r.fullName === 'eng-prod/core-payment-gateway') ??
          cat.repositories[0];
        setFormRepoId(defaultRepo.id);
        setFormCommitSha(defaultRepo.latestCommitSha ?? '');
      }
    } catch (err) {
      if (err instanceof ApiError) {
        setError({ status: err.status, message: err.message });
      } else {
        setError({ message: (err as Error).message || 'Failed to load vulnerabilities' });
      }
    } finally {
      setLoading(false);
    }
  }, [formProjectId, formRepoId]);

  useEffect(() => {
    loadData();
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const rId = params.get('repoId');
      const vId = params.get('vulnId');
      if (rId) setRepoFilter(rId);
      if (vId) setSelectedId(vId);
    }
  }, [loadData]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((v) => {
      if (severityFilter !== 'ALL' && v.severity !== severityFilter) return false;
      if (statusFilter !== 'ALL' && v.status !== statusFilter) return false;
      if (repoFilter !== 'ALL' && v.repoId !== repoFilter) return false;
      if (q) {
        const hay = [
          v.code,
          v.title,
          v.cweId,
          v.filePath,
          v.commitSha,
          v.affectedAsset,
          v.repo?.fullName,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, search, severityFilter, statusFilter, repoFilter]);

  const selectedVuln = useMemo(
    () => items.find((i) => i.id === selectedId) ?? null,
    [items, selectedId],
  );

  const handleRepoSelectChange = (repoId: string) => {
    setFormRepoId(repoId);
    const repo = catalog.repositories.find((r) => r.id === repoId);
    if (repo?.latestCommitSha) {
      setFormCommitSha(repo.latestCommitSha);
    }
  };

  const handleCreateVulnerability = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setFeedback(null);
    try {
      const created = await apiFetch<SecVulnItem>('/sec/vulnerabilities', {
        method: 'POST',
        body: JSON.stringify({
          projectId: formProjectId || undefined,
          repoId: formRepoId || undefined,
          commitSha: formCommitSha || undefined,
          filePath: formFilePath || undefined,
          title: formTitle,
          description: formDescription,
          impact: formImpact || undefined,
          remediation: formRemediation || undefined,
          affectedAsset: formAffectedAsset || undefined,
          cweId: formCweId || undefined,
          owaspCategory: formOwasp || undefined,
          cvssVector: computedCvss.vector,
          cvssScore: computedCvss.score,
          severity: computedCvss.severity,
          status: formInitialStatus,
          assignedToId: formAssigneeId || undefined,
        }),
      });
      setShowCreateModal(false);
      setFormTitle('');
      setFormDescription('');
      setFormImpact('');
      setFormRemediation('');
      setFormFilePath('');
      setFeedback({
        type: 'success',
        text: `Logged vulnerability ${created.code} (${created.severity} • CVSS ${created.cvssScore.toFixed(1)}).`,
      });
      await loadData();
      setSelectedId(created.id);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: (err as Error).message || 'Failed to create vulnerability',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleStatusTransition = async (vulnId: string, nextStatus: VulnStatus) => {
    setSubmitting(true);
    setFeedback(null);
    try {
      await apiFetch(`/sec/vulnerabilities/${vulnId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      setFeedback({
        type: 'success',
        text: `Transitioned finding status to ${nextStatus.replace(/_/g, ' ')}.`,
      });
      await loadData();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: (err as Error).message || 'Lifecycle transition rejected',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleFilePocUpload = async (
    vulnId: string,
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      const base64Content = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed reading file'));
        reader.readAsDataURL(file);
      });
      await apiFetch(`/sec/vulnerabilities/${vulnId}/pocs`, {
        method: 'POST',
        body: JSON.stringify({
          fileName: file.name,
          mimeType: file.type || 'application/octet-stream',
          base64Content,
          caption: pocCaption || `Uploaded PoC artifact ${file.name}`,
        }),
      });
      setPocCaption('');
      setFeedback({
        type: 'success',
        text: `Uploaded PoC evidence "${file.name}" to MinIO and attached to ${selectedVuln?.code}.`,
      });
      await loadData();
    } catch (err) {
      setFeedback({ type: 'error', text: (err as Error).message });
    } finally {
      setSubmitting(false);
      e.target.value = '';
    }
  };

  const handleInlinePocUpload = async (vulnId: string, e: React.FormEvent) => {
    e.preventDefault();
    if (!pocTextSnippet.trim()) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      await apiFetch(`/sec/vulnerabilities/${vulnId}/pocs`, {
        method: 'POST',
        body: JSON.stringify({
          fileName: pocFileName || 'poc-http-trace.txt',
          mimeType: 'text/plain',
          content: pocTextSnippet,
          caption: pocCaption || 'HTTP exploit trace & reproduction evidence',
        }),
      });
      setPocTextSnippet('');
      setPocCaption('');
      setFeedback({
        type: 'success',
        text: 'Stored inline PoC evidence in MinIO and linked to vulnerability.',
      });
      await loadData();
    } catch (err) {
      setFeedback({ type: 'error', text: (err as Error).message });
    } finally {
      setSubmitting(false);
    }
  };

  const handleRequestException = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedVuln || !excJustification.trim()) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      await apiFetch(`/sec/vulnerabilities/${selectedVuln.id}/request-exception`, {
        method: 'POST',
        body: JSON.stringify({
          justification: excJustification,
          compensatingControls: excControls || undefined,
        }),
      });
      setShowExceptionModal(false);
      setExcJustification('');
      setExcControls('');
      setFeedback({
        type: 'success',
        text: `Submitted polymorphic VULN_EXCEPTION approval request for ${selectedVuln.code}.`,
      });
      await loadData();
    } catch (err) {
      setFeedback({ type: 'error', text: (err as Error).message });
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedVuln || !newComment.trim()) return;
    setSubmitting(true);
    try {
      await apiFetch(`/sec/vulnerabilities/${selectedVuln.id}/comments`, {
        method: 'POST',
        body: JSON.stringify({ content: newComment }),
      });
      setNewComment('');
      await loadData();
    } catch (err) {
      setFeedback({ type: 'error', text: (err as Error).message });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <SecWorkspaceHeader
        title="Vulnerability Lifecycle & Source-Bound Triage"
        subtitle="Track findings across DRAFT -> OPEN -> IN_PROGRESS -> READY_FOR_RETEST -> CLOSED | RISK_ACCEPTED with Git SHA binding and PoC evidence."
        actions={
          <>
            <Button variant="outline" size="sm" onClick={loadData} disabled={loading}>
              <RefreshCw className={cn('h-3.5 w-3.5', loading && 'animate-spin')} />
              Sync
            </Button>
            <Button size="sm" onClick={() => setShowCreateModal(true)}>
              <Plus className="h-3.5 w-3.5" />
              Log Vulnerability
            </Button>
          </>
        }
      />

      {feedback && (
        <div
          className={cn(
            'flex items-center justify-between rounded-xl border px-4 py-3 text-xs font-medium',
            feedback.type === 'success'
              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
              : 'border-destructive/40 bg-destructive/10 text-destructive',
          )}
        >
          <span>{feedback.text}</span>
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
      ) : (
        <div className="grid gap-6 xl:grid-cols-12">
          {/* Left / Main Table */}
          <div className={cn('space-y-4', selectedVuln ? 'xl:col-span-7' : 'xl:col-span-12')}>
            <Card>
              <CardContent className="p-4">
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                    <Input
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Search code, file, SHA, CWE..."
                      className="pl-8 text-xs"
                    />
                  </div>
                  <select
                    value={severityFilter}
                    onChange={(e) => setSeverityFilter(e.target.value)}
                    className="h-9 rounded-md border border-input bg-background px-3 text-xs"
                  >
                    <option value="ALL">All Severities</option>
                    <option value="CRITICAL">CRITICAL (9.0+)</option>
                    <option value="HIGH">HIGH (7.0-8.9)</option>
                    <option value="MEDIUM">MEDIUM (4.0-6.9)</option>
                    <option value="LOW">LOW (0.1-3.9)</option>
                    <option value="INFO">INFO</option>
                  </select>
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="h-9 rounded-md border border-input bg-background px-3 text-xs"
                  >
                    <option value="ALL">All Lifecycle States</option>
                    {LIFECYCLE_STEPS.map((s) => (
                      <option key={s} value={s}>
                        {s.replace(/_/g, ' ')}
                      </option>
                    ))}
                  </select>
                  <select
                    value={repoFilter}
                    onChange={(e) => setRepoFilter(e.target.value)}
                    className="h-9 rounded-md border border-input bg-background px-3 text-xs"
                  >
                    <option value="ALL">All Git Repositories</option>
                    {catalog.repositories.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.fullName}
                      </option>
                    ))}
                  </select>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">
                  Logged Findings ({filteredItems.length})
                </CardTitle>
                <CardDescription>
                  Select any row to manage lifecycle transitions, upload MinIO PoCs, or trigger a
                  polymorphic VULN_EXCEPTION workflow.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b text-muted-foreground">
                        <th className="pb-2.5 font-medium">Finding</th>
                        <th className="pb-2.5 font-medium">CVSS v3.1</th>
                        <th className="pb-2.5 font-medium">Status</th>
                        <th className="pb-2.5 font-medium">Git Repo / Commit / File</th>
                        <th className="pb-2.5 font-medium">SLA</th>
                        <th className="pb-2.5 text-right font-medium">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {filteredItems.map((v) => {
                        const sla = formatSlaCountdown(v.slaDeadline, v.status);
                        const isSelected = v.id === selectedId;
                        return (
                          <tr
                            key={v.id}
                            onClick={() => setSelectedId(v.id)}
                            className={cn(
                              'cursor-pointer transition-colors hover:bg-muted/40',
                              isSelected && 'bg-primary/5',
                            )}
                          >
                            <td className="py-3 pr-3">
                              <div className="flex items-center gap-1.5">
                                <span className="font-mono font-semibold text-primary">
                                  {v.code}
                                </span>
                                {v.cweId && (
                                  <Badge variant="outline" className="px-1.5 py-0 text-[10px]">
                                    {v.cweId}
                                  </Badge>
                                )}
                              </div>
                              <div className="mt-0.5 font-medium text-foreground">{v.title}</div>
                              <div className="mt-0.5 flex items-center gap-2 text-[11px] text-muted-foreground">
                                <span>{v.project.code}</span>
                                <span>• {v.pocCount} PoC</span>
                                {v.approvalRequest && (
                                  <Badge variant="outline" className="px-1.5 py-0 text-[10px]">
                                    Exception: {v.approvalRequest.status}
                                  </Badge>
                                )}
                              </div>
                            </td>
                            <td className="py-3 pr-3">
                              <Badge className={severityBadgeClass(v.severity)}>
                                {v.cvssScore.toFixed(1)} • {v.severity}
                              </Badge>
                            </td>
                            <td className="py-3 pr-3">
                              <Badge className={statusBadgeClass(v.status)}>
                                {v.status.replace(/_/g, ' ')}
                              </Badge>
                            </td>
                            <td className="py-3 pr-3">
                              {v.repo ? (
                                <div className="space-y-0.5">
                                  <div className="font-medium text-foreground">
                                    {v.repo.fullName}
                                  </div>
                                  <div className="font-mono text-[11px] text-muted-foreground">
                                    {v.filePath || '—'}
                                    {v.commitSha ? ` @ ${v.commitSha.slice(0, 8)}` : ''}
                                  </div>
                                </div>
                              ) : (
                                <span className="text-muted-foreground">Unbound</span>
                              )}
                            </td>
                            <td className="py-3 pr-3">
                              <Badge className={sla.className}>{sla.label}</Badge>
                            </td>
                            <td className="py-3 text-right">
                              <Button
                                size="sm"
                                variant={isSelected ? 'default' : 'outline'}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedId(v.id);
                                }}
                              >
                                Triage
                              </Button>
                            </td>
                          </tr>
                        );
                      })}
                      {!loading && filteredItems.length === 0 && (
                        <tr>
                          <td colSpan={6} className="py-8 text-center text-muted-foreground">
                            No vulnerabilities match current filters.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Right Detail Drawer */}
          {selectedVuln && (
            <div className="xl:col-span-5">
              <Card className="sticky top-4 border-primary/30 shadow-md">
                <CardHeader className="border-b pb-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-primary">
                          {selectedVuln.code}
                        </span>
                        <Badge className={severityBadgeClass(selectedVuln.severity)}>
                          CVSS {selectedVuln.cvssScore.toFixed(1)} • {selectedVuln.severity}
                        </Badge>
                        <Badge className={statusBadgeClass(selectedVuln.status)}>
                          {selectedVuln.status.replace(/_/g, ' ')}
                        </Badge>
                      </div>
                      <CardTitle className="text-base leading-snug">
                        {selectedVuln.title}
                      </CardTitle>
                    </div>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-7 w-7"
                      onClick={() => setSelectedId(null)}
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                  {selectedVuln.cvssVector && (
                    <div className="mt-2 rounded bg-muted px-2.5 py-1 font-mono text-[11px] text-foreground">
                      {selectedVuln.cvssVector}
                    </div>
                  )}
                </CardHeader>

                <CardContent className="max-h-[75vh] space-y-5 overflow-y-auto pt-4 text-xs">
                  {/* Git Code Binding */}
                  <div className="rounded-lg border bg-muted/25 p-3">
                    <div className="mb-1.5 flex items-center gap-1.5 font-semibold text-foreground">
                      <FileCode2 className="h-3.5 w-3.5 text-primary" />
                      Git Source Binding
                    </div>
                    <div className="grid gap-1 text-muted-foreground">
                      <div>
                        Repository:{' '}
                        <span className="font-medium text-foreground">
                          {selectedVuln.repo?.fullName || 'Not bound'}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <GitCommit className="h-3 w-3" />
                        Commit SHA:{' '}
                        <code className="rounded bg-background px-1.5 py-0.5 font-mono text-[11px] text-foreground">
                          {selectedVuln.commitSha || 'HEAD'}
                        </code>
                      </div>
                      <div>
                        File Path:{' '}
                        <code className="rounded bg-background px-1.5 py-0.5 font-mono text-[11px] text-foreground">
                          {selectedVuln.filePath || 'N/A'}
                        </code>
                      </div>
                    </div>
                  </div>

                  {/* Lifecycle State Machine Controls */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-foreground">
                        Lifecycle State Transitions
                      </span>
                      {selectedVuln.status !== 'RISK_ACCEPTED' && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 text-xs"
                          onClick={() => setShowExceptionModal(true)}
                        >
                          <ShieldQuestion className="h-3.5 w-3.5 text-amber-500" />
                          Request VULN_EXCEPTION
                        </Button>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {LIFECYCLE_STEPS.map((st) => {
                        const isCurrent = selectedVuln.status === st;
                        const isExceptionLocked =
                          st === 'RISK_ACCEPTED' &&
                          selectedVuln.approvalRequest?.status !== 'APPROVED';
                        return (
                          <Button
                            key={st}
                            size="sm"
                            variant={isCurrent ? 'default' : 'outline'}
                            disabled={submitting || isCurrent}
                            onClick={() => handleStatusTransition(selectedVuln.id, st)}
                            className="h-7 px-2.5 text-[11px]"
                            title={
                              isExceptionLocked
                                ? 'Requires APPROVED VULN_EXCEPTION request from Approval Engine'
                                : `Transition to ${st}`
                            }
                          >
                            {st === 'RISK_ACCEPTED' && isExceptionLocked && (
                              <Lock className="h-3 w-3 text-amber-500" />
                            )}
                            {st.replace(/_/g, ' ')}
                          </Button>
                        );
                      })}
                    </div>

                    {selectedVuln.approvalRequest && (
                      <div className="rounded-lg border border-amber-500/35 bg-amber-500/10 p-2.5">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-amber-800 dark:text-amber-200">
                            VULN_EXCEPTION Approval: {selectedVuln.approvalRequest.status}
                          </span>
                          <span className="font-mono text-[11px]">
                            Step {selectedVuln.approvalRequest.currentStep}/
                            {selectedVuln.approvalRequest.totalSteps}
                          </span>
                        </div>
                        {selectedVuln.approvalRequest.summary && (
                          <p className="mt-1 text-muted-foreground">
                            {selectedVuln.approvalRequest.summary}
                          </p>
                        )}
                        <Link
                          href="/ws/exec/approvals"
                          className="mt-1 inline-block font-medium text-primary hover:underline"
                        >
                          View in Unified Approval Inbox &rarr;
                        </Link>
                      </div>
                    )}
                  </div>

                  {/* Description & Remediation */}
                  <div className="space-y-2 border-t pt-3">
                    <div>
                      <span className="font-semibold text-foreground">Technical Description</span>
                      <p className="mt-1 leading-relaxed text-muted-foreground">
                        {selectedVuln.description}
                      </p>
                    </div>
                    {selectedVuln.remediation && (
                      <div>
                        <span className="font-semibold text-foreground">Remediation Guidance</span>
                        <p className="mt-1 leading-relaxed text-muted-foreground">
                          {selectedVuln.remediation}
                        </p>
                      </div>
                    )}
                  </div>

                  {/* PoC Evidence Upload & Download */}
                  <div className="space-y-3 border-t pt-3">
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-1.5 font-semibold text-foreground">
                        <Paperclip className="h-3.5 w-3.5 text-primary" />
                        Proof-of-Concept (PoC) Evidence ({selectedVuln.pocFiles.length})
                      </span>
                      <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border bg-background px-2.5 py-1 text-[11px] font-medium hover:bg-accent">
                        <FileUp className="h-3.5 w-3.5" />
                        Upload File
                        <input
                          type="file"
                          className="hidden"
                          onChange={(e) => handleFilePocUpload(selectedVuln.id, e)}
                        />
                      </label>
                    </div>

                    {selectedVuln.pocFiles.length > 0 && (
                      <div className="space-y-1.5">
                        {selectedVuln.pocFiles.map((poc) => (
                          <div
                            key={poc.id}
                            className="flex items-center justify-between rounded-md border bg-muted/20 px-2.5 py-1.5"
                          >
                            <div className="min-w-0 flex-1 pr-2">
                              <div className="truncate font-mono font-medium text-foreground">
                                {poc.fileName}
                              </div>
                              <div className="text-[10px] text-muted-foreground">
                                {(poc.sizeBytes / 1024).toFixed(1)} KB • {poc.uploadedBy.fullName}
                                {poc.caption ? ` — ${poc.caption}` : ''}
                              </div>
                            </div>
                            {poc.downloadUrl && (
                              <a
                                href={poc.downloadUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 rounded border bg-background px-2 py-1 text-[11px] font-medium text-primary hover:bg-accent"
                              >
                                <Download className="h-3 w-3" />
                                Download
                              </a>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    <form
                      onSubmit={(e) => handleInlinePocUpload(selectedVuln.id, e)}
                      className="space-y-2 rounded-lg border bg-muted/15 p-2.5"
                    >
                      <div className="grid grid-cols-2 gap-2">
                        <Input
                          value={pocFileName}
                          onChange={(e) => setPocFileName(e.target.value)}
                          placeholder="poc-trace.txt"
                          className="h-7 text-xs"
                        />
                        <Input
                          value={pocCaption}
                          onChange={(e) => setPocCaption(e.target.value)}
                          placeholder="Caption (optional)"
                          className="h-7 text-xs"
                        />
                      </div>
                      <textarea
                        value={pocTextSnippet}
                        onChange={(e) => setPocTextSnippet(e.target.value)}
                        rows={2}
                        placeholder="Paste HTTP request/response or curl exploit reproduction..."
                        className="w-full rounded-md border border-input bg-background p-2 font-mono text-[11px]"
                      />
                      <Button
                        type="submit"
                        size="sm"
                        variant="secondary"
                        disabled={submitting || !pocTextSnippet.trim()}
                        className="h-7 text-xs"
                      >
                        Attach PoC Trace to MinIO
                      </Button>
                    </form>
                  </div>

                  {/* Triage Comments */}
                  <div className="space-y-2 border-t pt-3">
                    <span className="flex items-center gap-1.5 font-semibold text-foreground">
                      <MessageSquare className="h-3.5 w-3.5 text-primary" />
                      Remediation Notes ({selectedVuln.comments.length})
                    </span>
                    <div className="space-y-1.5">
                      {selectedVuln.comments.map((c) => (
                        <div key={c.id} className="rounded-md border bg-muted/20 p-2">
                          <div className="flex justify-between text-[10px] text-muted-foreground">
                            <span className="font-semibold text-foreground">
                              {c.author.fullName}
                            </span>
                            <span>{new Date(c.createdAt).toLocaleString()}</span>
                          </div>
                          <p className="mt-1 text-foreground/90">{c.content}</p>
                        </div>
                      ))}
                    </div>
                    <form onSubmit={handleAddComment} className="flex gap-2">
                      <Input
                        value={newComment}
                        onChange={(e) => setNewComment(e.target.value)}
                        placeholder="Add remediation or verification comment..."
                        className="h-8 text-xs"
                      />
                      <Button type="submit" size="sm" disabled={submitting || !newComment.trim()}>
                        Post
                      </Button>
                    </form>
                  </div>
                </CardContent>
              </Card>
            </div>
          )}
        </div>
      )}

      {/* Modal 1: Create Vulnerability + Interactive CVSS v3.1 Calculator */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-xl border bg-card p-6 shadow-xl">
            <div className="flex items-center justify-between border-b pb-3">
              <div>
                <h2 className="text-lg font-bold">
                  Log New Security Finding (Git-Bound + CVSS v3.1)
                </h2>
                <p className="text-xs text-muted-foreground">
                  Bind directly to repository, commit SHA, and source file path.
                </p>
              </div>
              <Button variant="ghost" size="icon" onClick={() => setShowCreateModal(false)}>
                <X className="h-4 w-4" />
              </Button>
            </div>

            <form onSubmit={handleCreateVulnerability} className="mt-4 space-y-4 text-xs">
              {/* Interactive CVSS v3.1 Calculator */}
              <div className="space-y-3 rounded-xl border bg-muted/25 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-semibold text-foreground">
                    <Calculator className="h-4 w-4 text-primary" />
                    Interactive CVSS v3.1 Base Score Calculator
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge className={severityBadgeClass(computedCvss.severity)}>
                      {computedCvss.score.toFixed(1)} • {computedCvss.severity}
                    </Badge>
                    {computedCvss.slaDays && (
                      <span className="text-muted-foreground">
                        Auto SLA: +{computedCvss.slaDays} days
                      </span>
                    )}
                  </div>
                </div>
                <div className="rounded border bg-background px-3 py-1.5 font-mono text-xs">
                  {computedCvss.vector}
                </div>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {CVSS_METRIC_CONFIG.map((group) => (
                    <div key={group.key} className="space-y-1">
                      <span className="text-[11px] font-medium text-muted-foreground">
                        {group.label}
                      </span>
                      <div className="flex flex-wrap gap-1">
                        {group.options.map((opt) => {
                          const active = cvssMetrics[group.key] === opt.value;
                          return (
                            <button
                              key={opt.value}
                              type="button"
                              onClick={() =>
                                setCvssMetrics((prev) => ({
                                  ...prev,
                                  [group.key]: opt.value as any,
                                }))
                              }
                              className={cn(
                                'rounded border px-2 py-1 text-[11px] font-medium transition-colors',
                                active
                                  ? 'border-primary bg-primary text-primary-foreground'
                                  : 'border-border bg-background text-muted-foreground hover:bg-accent',
                              )}
                            >
                              {opt.text}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label className="text-xs">Pentest Project</Label>
                  <select
                    value={formProjectId}
                    onChange={(e) => setFormProjectId(e.target.value)}
                    className="h-9 w-full rounded-md border border-input bg-background px-3 text-xs"
                  >
                    {catalog.projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.code} — {p.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Target Git Repository</Label>
                  <select
                    value={formRepoId}
                    onChange={(e) => handleRepoSelectChange(e.target.value)}
                    className="h-9 w-full rounded-md border border-input bg-background px-3 text-xs"
                  >
                    <option value="">— Unbound —</option>
                    {catalog.repositories.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.fullName}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Git Commit SHA</Label>
                  <Input
                    value={formCommitSha}
                    onChange={(e) => setFormCommitSha(e.target.value)}
                    placeholder="HEAD commit SHA"
                    className="font-mono text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Source File Path</Label>
                  <Input
                    value={formFilePath}
                    onChange={(e) => setFormFilePath(e.target.value)}
                    placeholder="src/invoices/invoices.controller.ts"
                    className="font-mono text-xs"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <Label className="text-xs">Vulnerability Title *</Label>
                <Input
                  required
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  placeholder="e.g., Missing Tenant ResourceAcl Check on Settlement Export"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-1">
                  <Label className="text-xs">CWE ID</Label>
                  <Input value={formCweId} onChange={(e) => setFormCweId(e.target.value)} />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Affected Route / Asset</Label>
                  <Input
                    value={formAffectedAsset}
                    onChange={(e) => setFormAffectedAsset(e.target.value)}
                    placeholder="GET /v1/invoices/export"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Assign Remediation To</Label>
                  <select
                    value={formAssigneeId}
                    onChange={(e) => setFormAssigneeId(e.target.value)}
                    className="h-9 w-full rounded-md border border-input bg-background px-3 text-xs"
                  >
                    <option value="">— Unassigned —</option>
                    {catalog.users.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.fullName} ({u.email})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label className="text-xs">Initial Lifecycle Status</Label>
                  <select
                    value={formInitialStatus}
                    onChange={(e) => setFormInitialStatus(e.target.value as VulnStatus)}
                    className="h-9 w-full rounded-md border border-input bg-background px-3 text-xs"
                  >
                    <option value="DRAFT">DRAFT</option>
                    <option value="OPEN">OPEN</option>
                    <option value="IN_PROGRESS">IN_PROGRESS</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">OWASP Category</Label>
                  <Input value={formOwasp} onChange={(e) => setFormOwasp(e.target.value)} />
                </div>
              </div>

              <div className="space-y-1">
                <Label className="text-xs">Technical Description &amp; Reproduction *</Label>
                <textarea
                  required
                  rows={3}
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  className="w-full rounded-md border border-input bg-background p-2.5 text-xs"
                  placeholder="Describe vulnerable code path, exploitability, and verification steps..."
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label className="text-xs">Business Impact</Label>
                  <textarea
                    rows={2}
                    value={formImpact}
                    onChange={(e) => setFormImpact(e.target.value)}
                    className="w-full rounded-md border border-input bg-background p-2.5 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Recommended Remediation</Label>
                  <textarea
                    rows={2}
                    value={formRemediation}
                    onChange={(e) => setFormRemediation(e.target.value)}
                    className="w-full rounded-md border border-input bg-background p-2.5 text-xs"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 border-t pt-3">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowCreateModal(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={submitting}>
                  <CheckCircle2 className="h-4 w-4" />
                  Create Finding ({computedCvss.severity})
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal 2: Request Polymorphic VULN_EXCEPTION Approval */}
      {showExceptionModal && selectedVuln && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-lg rounded-xl border bg-card p-6 shadow-xl">
            <div className="flex items-center justify-between border-b pb-3">
              <div className="flex items-center gap-2">
                <ShieldAlert className="h-5 w-5 text-amber-500" />
                <div>
                  <h2 className="text-base font-bold">
                    Request VULN_EXCEPTION Approval ({selectedVuln.code})
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    Submits a 2-step risk acceptance request (SECURITY_LEAD &rarr; ADMIN) to the
                    Approval Engine.
                  </p>
                </div>
              </div>
              <Button variant="ghost" size="icon" onClick={() => setShowExceptionModal(false)}>
                <X className="h-4 w-4" />
              </Button>
            </div>

            <form onSubmit={handleRequestException} className="mt-4 space-y-4 text-xs">
              <div className="space-y-1.5">
                <Label className="text-xs">Business &amp; Technical Risk Justification *</Label>
                <textarea
                  required
                  rows={3}
                  value={excJustification}
                  onChange={(e) => setExcJustification(e.target.value)}
                  placeholder="Explain why immediate code remediation is deferred and acceptable risk window..."
                  className="w-full rounded-md border border-input bg-background p-2.5 text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Compensating Security Controls</Label>
                <textarea
                  rows={2}
                  value={excControls}
                  onChange={(e) => setExcControls(e.target.value)}
                  placeholder="e.g., Strict mTLS mesh policy + WAF virtual patch rule #9042"
                  className="w-full rounded-md border border-input bg-background p-2.5 text-xs"
                />
              </div>
              <div className="flex justify-end gap-2 border-t pt-3">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowExceptionModal(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={submitting || !excJustification.trim()}>
                  Submit VULN_EXCEPTION Request
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
