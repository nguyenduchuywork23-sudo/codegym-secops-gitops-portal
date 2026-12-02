'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Download,
  Edit3,
  ExternalLink,
  FileWarning,
  Loader2,
  Lock,
  MessageSquare,
  Paperclip,
  Send,
  ShieldCheck,
  Upload,
  X,
} from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { apiFetch } from '@/lib/api-client';
import { cn } from '@/lib/utils';
import {
  AccessLevel,
  computeSlaCountdown,
  formatStatusLabel,
  severityBadgeClass,
  statusBadgeClass,
  VulnerabilityDetail,
  VulnStatus,
} from './vuln-types';

interface VulnDetailDrawerProps {
  vulnId: string | null;
  projectAccessLevel: AccessLevel;
  canWriteVuln: boolean;
  nowMs: number;
  onClose: () => void;
  onEditClick: (detail: VulnerabilityDetail) => void;
  onChanged: () => Promise<void>;
}

const LIFECYCLE_STEPS: VulnStatus[] = [
  'DRAFT',
  'OPEN',
  'IN_PROGRESS',
  'READY_FOR_RETEST',
  'CLOSED',
];

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read selected file'));
    reader.readAsDataURL(file);
  });
}

function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function VulnDetailDrawer({
  vulnId,
  projectAccessLevel,
  canWriteVuln,
  nowMs,
  onClose,
  onEditClick,
  onChanged,
}: VulnDetailDrawerProps) {
  const [detail, setDetail] = useState<VulnerabilityDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [transitioningStatus, setTransitioningStatus] = useState<VulnStatus | null>(null);

  // Risk Acceptance Exception Modal state
  const [exceptionModalOpen, setExceptionModalOpen] = useState(false);
  const [justification, setJustification] = useState('');
  const [compensatingControls, setCompensatingControls] = useState('');
  const [submittingException, setSubmittingException] = useState(false);

  // PoC upload state
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [pocCaption, setPocCaption] = useState('');
  const [uploadingPoc, setUploadingPoc] = useState(false);

  // Comment state
  const [commentText, setCommentText] = useState('');
  const [isInternalComment, setIsInternalComment] = useState(false);
  const [postingComment, setPostingComment] = useState(false);

  const loadDetail = useCallback(async () => {
    if (!vulnId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<VulnerabilityDetail>(`/vulns/${vulnId}`);
      setDetail(res);
    } catch (err: any) {
      setError(err.message || 'Failed to load vulnerability details');
    } finally {
      setLoading(false);
    }
  }, [vulnId]);

  useEffect(() => {
    if (vulnId) {
      setNotice(null);
      void loadDetail();
    } else {
      setDetail(null);
    }
  }, [vulnId, loadDetail]);

  if (!vulnId) return null;

  const hasProjectWrite =
    projectAccessLevel === 'WRITE' || projectAccessLevel === 'ADMIN';

  const handleStatusTransition = async (targetStatus: VulnStatus) => {
    if (!detail || detail.status === targetStatus) return;
    setTransitioningStatus(targetStatus);
    setError(null);
    setNotice(null);
    try {
      await apiFetch(`/vulns/${detail.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: targetStatus }),
      });
      setNotice(`Lifecycle transitioned to ${formatStatusLabel(targetStatus)}.`);
      await Promise.all([loadDetail(), onChanged()]);
    } catch (err: any) {
      setError(err.message || 'Status transition failed');
    } finally {
      setTransitioningStatus(null);
    }
  };

  const handleSubmitException = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail) return;
    setSubmittingException(true);
    setError(null);
    setNotice(null);
    try {
      await apiFetch(`/vulns/${detail.id}/request-exception`, {
        method: 'POST',
        body: JSON.stringify({
          justification: justification.trim(),
          compensatingControls: compensatingControls.trim() || undefined,
        }),
      });
      setExceptionModalOpen(false);
      setJustification('');
      setCompensatingControls('');
      setNotice(
        'Risk Acceptance Exception submitted to Approval Engine (Security Lead -> Admin).',
      );
      await Promise.all([loadDetail(), onChanged()]);
    } catch (err: any) {
      setError(err.message || 'Failed to submit risk exception request');
    } finally {
      setSubmittingException(false);
    }
  };

  const handleUploadPoc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail || !selectedFile) return;
    setUploadingPoc(true);
    setError(null);
    setNotice(null);
    try {
      const base64Content = await fileToBase64(selectedFile);
      await apiFetch(`/vulns/${detail.id}/pocs`, {
        method: 'POST',
        body: JSON.stringify({
          fileName: selectedFile.name,
          mimeType: selectedFile.type || 'application/octet-stream',
          base64Content,
          caption: pocCaption.trim() || undefined,
        }),
      });
      setSelectedFile(null);
      setPocCaption('');
      setNotice(`Uploaded PoC evidence "${selectedFile.name}".`);
      await Promise.all([loadDetail(), onChanged()]);
    } catch (err: any) {
      setError(err.message || 'Failed to upload PoC file');
    } finally {
      setUploadingPoc(false);
    }
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail || !commentText.trim()) return;
    setPostingComment(true);
    setError(null);
    try {
      await apiFetch(`/vulns/${detail.id}/comments`, {
        method: 'POST',
        body: JSON.stringify({
          content: commentText.trim(),
          isInternal: isInternalComment,
        }),
      });
      setCommentText('');
      setIsInternalComment(false);
      await Promise.all([loadDetail(), onChanged()]);
    } catch (err: any) {
      setError(err.message || 'Failed to post comment');
    } finally {
      setPostingComment(false);
    }
  };

  const sla = detail
    ? computeSlaCountdown(detail.slaDeadline, detail.status, nowMs)
    : null;

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-black/50 backdrop-blur-xs">
      <div className="flex h-full w-full max-w-2xl flex-col border-l bg-background shadow-2xl">
        {/* Drawer Header */}
        <div className="flex items-start justify-between border-b px-6 py-4">
          {detail ? (
            <div className="space-y-1 pr-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs font-semibold text-muted-foreground">
                  {detail.code}
                </span>
                <Badge className={cn('text-xs font-bold', severityBadgeClass(detail.severity))}>
                  {detail.severity} • {detail.cvssScore.toFixed(1)}
                </Badge>
                <Badge className={cn('text-xs', statusBadgeClass(detail.status))}>
                  {formatStatusLabel(detail.status)}
                </Badge>
                {sla && (
                  <Badge className={cn('gap-1 text-xs', sla.className)}>
                    <Clock className="h-3 w-3" />
                    {sla.label}
                  </Badge>
                )}
              </div>
              <h2 className="text-lg font-bold leading-snug">{detail.title}</h2>
              {detail.cvssVector && (
                <p className="font-mono text-[11px] text-muted-foreground">
                  {detail.cvssVector}
                </p>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Loading finding details...
            </div>
          )}

          <div className="flex items-center gap-1.5">
            {detail && canWriteVuln && hasProjectWrite && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => onEditClick(detail)}
              >
                <Edit3 className="h-3.5 w-3.5" />
                Edit
              </Button>
            )}
            <Button variant="ghost" size="icon" onClick={onClose}>
              <X className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {/* Drawer Body */}
        <div className="flex-1 space-y-6 overflow-y-auto p-6">
          {error && (
            <Alert variant="destructive">
              <AlertTriangle className="h-4 w-4" />
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          {notice && (
            <Alert variant="success">
              <CheckCircle2 className="h-4 w-4" />
              <AlertDescription>{notice}</AlertDescription>
            </Alert>
          )}

          {loading && !detail ? (
            <div className="flex items-center justify-center py-16 text-sm text-muted-foreground">
              <Loader2 className="mr-2 h-5 w-5 animate-spin" />
              Fetching vulnerability record...
            </div>
          ) : detail ? (
            <>
              {/* Lifecycle Transition Controls */}
              {canWriteVuln && (
                <div className="space-y-2.5 rounded-xl border bg-muted/25 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Remediation Lifecycle Controls
                    </span>
                    {detail.status !== 'RISK_ACCEPTED' && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-7 text-xs"
                        onClick={() => setExceptionModalOpen(true)}
                        disabled={detail.approvalRequest?.status === 'PENDING'}
                      >
                        <FileWarning className="h-3.5 w-3.5 text-amber-600" />
                        {detail.approvalRequest?.status === 'PENDING'
                          ? 'Exception Pending Approval'
                          : 'Request Risk Acceptance Exception'}
                      </Button>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {LIFECYCLE_STEPS.map((st) => {
                      const isCurrent = detail.status === st;
                      const devRestricted =
                        !hasProjectWrite && (st === 'DRAFT' || st === 'CLOSED');
                      return (
                        <button
                          key={st}
                          type="button"
                          disabled={
                            isCurrent ||
                            devRestricted ||
                            transitioningStatus !== null
                          }
                          onClick={() => handleStatusTransition(st)}
                          className={cn(
                            'inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors',
                            isCurrent
                              ? 'border-primary bg-primary text-primary-foreground shadow-sm'
                              : devRestricted
                                ? 'cursor-not-allowed border-border bg-muted/40 text-muted-foreground/50'
                                : 'border-border bg-background hover:bg-accent hover:text-foreground',
                          )}
                        >
                          {transitioningStatus === st && (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          )}
                          {devRestricted && <Lock className="h-3 w-3" />}
                          {formatStatusLabel(st)}
                        </button>
                      );
                    })}
                  </div>
                  {!hasProjectWrite && (
                    <p className="text-[11px] text-muted-foreground">
                      Developer ACL (`READ`): You can move assigned findings across `OPEN` → `IN_PROGRESS` → `READY_FOR_RETEST`. Final verification (`CLOSED`) requires Pentester/Lead (`WRITE`/`ADMIN`).
                    </p>
                  )}
                </div>
              )}

              {/* Risk Exception Approval Banner */}
              {detail.approvalRequest && (
                <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-4 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 font-semibold text-amber-900 dark:text-amber-200">
                      <ShieldCheck className="h-4 w-4" />
                      VULN_EXCEPTION Approval Request ({detail.approvalRequest.status})
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant="outline" className="font-mono text-[11px]">
                        Step {detail.approvalRequest.currentStep}/{detail.approvalRequest.totalSteps}
                      </Badge>
                      <Link
                        href="/approvals"
                        className="inline-flex items-center gap-1 font-medium text-primary underline-offset-4 hover:underline"
                      >
                        Open Approval Inbox
                        <ExternalLink className="h-3 w-3" />
                      </Link>
                    </div>
                  </div>
                  {detail.riskJustification && (
                    <p className="mt-2 text-muted-foreground">
                      <strong>Justification:</strong> {detail.riskJustification}
                    </p>
                  )}
                </div>
              )}

              {/* Metadata Grid */}
              <div className="grid gap-3 rounded-xl border p-4 text-xs sm:grid-cols-2">
                <div>
                  <span className="text-muted-foreground">Affected Asset:</span>
                  <p className="mt-0.5 font-mono font-medium">
                    {detail.affectedAsset || 'N/A'}
                  </p>
                </div>
                <div>
                  <span className="text-muted-foreground">CWE / OWASP:</span>
                  <p className="mt-0.5 font-medium">
                    {[detail.cweId, detail.owaspCategory].filter(Boolean).join(' • ') ||
                      'Unclassified'}
                  </p>
                </div>
                <div>
                  <span className="text-muted-foreground">Reported By:</span>
                  <p className="mt-0.5 font-medium">
                    {detail.reportedBy?.fullName || 'Unknown'}
                  </p>
                </div>
                <div>
                  <span className="text-muted-foreground">Assigned To:</span>
                  <p className="mt-0.5 font-medium">
                    {detail.assignedTo?.fullName || 'Unassigned'}
                  </p>
                </div>
                <div>
                  <span className="text-muted-foreground">SLA Target Date:</span>
                  <p className="mt-0.5 font-medium">
                    {detail.slaDeadline
                      ? new Date(detail.slaDeadline).toLocaleString()
                      : 'Advisory (None)'}
                  </p>
                </div>
                {detail.verifiedBy && (
                  <div>
                    <span className="text-muted-foreground">Verified / Closed By:</span>
                    <p className="mt-0.5 font-medium">{detail.verifiedBy.fullName}</p>
                  </div>
                )}
              </div>

              {/* Technical Details */}
              <div className="space-y-3 text-sm">
                <div>
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Technical Description
                  </h4>
                  <p className="mt-1 whitespace-pre-wrap rounded-lg border bg-muted/15 p-3 text-xs leading-relaxed">
                    {detail.description}
                  </p>
                </div>

                {detail.impact && (
                  <div>
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Business & Security Impact
                    </h4>
                    <p className="mt-1 whitespace-pre-wrap rounded-lg border bg-muted/15 p-3 text-xs leading-relaxed">
                      {detail.impact}
                    </p>
                  </div>
                )}

                {detail.remediation && (
                  <div>
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Recommended Remediation
                    </h4>
                    <p className="mt-1 whitespace-pre-wrap rounded-lg border bg-muted/15 p-3 text-xs leading-relaxed">
                      {detail.remediation}
                    </p>
                  </div>
                )}
              </div>

              <Separator />

              {/* Proof-of-Concept (PoC) Attachments */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="flex items-center gap-1.5 text-sm font-semibold">
                    <Paperclip className="h-4 w-4 text-primary" />
                    Proof-of-Concept (PoC) Attachments ({detail.pocFiles.length})
                  </h4>
                </div>

                {canWriteVuln && (
                  <form
                    onSubmit={handleUploadPoc}
                    className="space-y-2.5 rounded-lg border bg-muted/25 p-3"
                  >
                    <div className="grid gap-2 sm:grid-cols-2">
                      <div>
                        <Label htmlFor="poc-file" className="text-xs">
                          Evidence File (Screenshot / HTTP Log / Script)
                        </Label>
                        <Input
                          id="poc-file"
                          type="file"
                          onChange={(e) =>
                            setSelectedFile(e.target.files?.[0] ?? null)
                          }
                          className="mt-1 text-xs"
                          required
                        />
                      </div>
                      <div>
                        <Label htmlFor="poc-caption" className="text-xs">
                          Caption (optional)
                        </Label>
                        <Input
                          id="poc-caption"
                          value={pocCaption}
                          onChange={(e) => setPocCaption(e.target.value)}
                          placeholder="e.g. Burp Suite request/response dump"
                          className="mt-1 text-xs"
                        />
                      </div>
                    </div>
                    <div className="flex justify-end">
                      <Button
                        type="submit"
                        size="sm"
                        disabled={!selectedFile || uploadingPoc}
                      >
                        {uploadingPoc ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Upload className="h-3.5 w-3.5" />
                        )}
                        Upload PoC to MinIO
                      </Button>
                    </div>
                  </form>
                )}

                {detail.pocFiles.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    No PoC attachments uploaded yet.
                  </p>
                ) : (
                  <div className="divide-y rounded-lg border">
                    {detail.pocFiles.map((poc) => (
                      <div
                        key={poc.id}
                        className="flex flex-col justify-between gap-2 px-3 py-2.5 text-xs sm:flex-row sm:items-center"
                      >
                        <div>
                          <p className="font-medium">
                            {poc.fileName || poc.file.originalName}
                          </p>
                          <p className="text-[11px] text-muted-foreground">
                            {formatBytes(poc.sizeBytes ?? poc.file.sizeBytes)} •{' '}
                            {poc.uploadedBy.fullName} •{' '}
                            {new Date(poc.createdAt).toLocaleString()}
                          </p>
                          {poc.caption && (
                            <p className="mt-0.5 text-[11px] italic text-foreground/80">
                              “{poc.caption}”
                            </p>
                          )}
                        </div>
                        {poc.downloadUrl ? (
                          <a
                            href={poc.downloadUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex h-8 items-center gap-1.5 rounded-md border bg-background px-2.5 text-xs font-medium hover:bg-accent"
                          >
                            <Download className="h-3.5 w-3.5" />
                            Presigned Download
                          </a>
                        ) : (
                          <Badge variant="outline">Stored</Badge>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <Separator />

              {/* Triage & Remediation Comments */}
              <div className="space-y-3">
                <h4 className="flex items-center gap-1.5 text-sm font-semibold">
                  <MessageSquare className="h-4 w-4 text-primary" />
                  Triage & Remediation Comments ({detail.comments.length})
                </h4>

                {detail.comments.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    No triage notes yet. Start a remediation discussion below.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {detail.comments.map((c) => (
                      <div
                        key={c.id}
                        className="rounded-lg border bg-muted/15 px-3.5 py-2.5 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold">
                              {c.author.fullName}
                            </span>
                            {c.isInternal && (
                              <Badge variant="secondary" className="text-[10px]">
                                Internal Note
                              </Badge>
                            )}
                          </div>
                          <span className="text-[11px] text-muted-foreground">
                            {new Date(c.createdAt).toLocaleString()}
                          </span>
                        </div>
                        <p className="mt-1.5 whitespace-pre-wrap leading-relaxed">
                          {c.content}
                        </p>
                      </div>
                    ))}
                  </div>
                )}

                {canWriteVuln && (
                  <form onSubmit={handleAddComment} className="space-y-2 pt-1">
                    <textarea
                      rows={2}
                      value={commentText}
                      onChange={(e) => setCommentText(e.target.value)}
                      placeholder="Post remediation update, commit hash, or retest notes..."
                      className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-xs shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      required
                    />
                    <div className="flex items-center justify-between">
                      <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <input
                          type="checkbox"
                          checked={isInternalComment}
                          onChange={(e) => setIsInternalComment(e.target.checked)}
                          className="rounded border-input"
                        />
                        Internal security team note
                      </label>
                      <Button
                        type="submit"
                        size="sm"
                        disabled={postingComment || !commentText.trim()}
                      >
                        {postingComment ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Send className="h-3.5 w-3.5" />
                        )}
                        Post Comment
                      </Button>
                    </div>
                  </form>
                )}
              </div>
            </>
          ) : null}
        </div>
      </div>

      {/* Request Risk Acceptance Exception Modal */}
      {exceptionModalOpen && detail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-md rounded-xl border bg-background p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-5 w-5 text-amber-600" />
                <h3 className="text-base font-semibold">
                  Request Risk Acceptance Exception
                </h3>
              </div>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setExceptionModalOpen(false)}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>

            <p className="mt-2 text-xs text-muted-foreground">
              Marking <strong>{detail.code}</strong> as `RISK_ACCEPTED` is blocked until approved via the 2-step `VULN_EXCEPTION` workflow (`SECURITY_LEAD` → `ADMIN`).
            </p>

            <form onSubmit={handleSubmitException} className="mt-4 space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="exc-just">Business & Risk Justification *</Label>
                <textarea
                  id="exc-just"
                  rows={3}
                  value={justification}
                  onChange={(e) => setJustification(e.target.value)}
                  placeholder="Explain why immediate remediation is infeasible and the accepted risk window..."
                  className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-xs shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="exc-ctrl">Compensating Controls</Label>
                <Input
                  id="exc-ctrl"
                  value={compensatingControls}
                  onChange={(e) => setCompensatingControls(e.target.value)}
                  placeholder="e.g. WAF virtual patch + network segmentation"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setExceptionModalOpen(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={submittingException || !justification.trim()}
                >
                  {submittingException && (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  )}
                  Submit Exception Request
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
