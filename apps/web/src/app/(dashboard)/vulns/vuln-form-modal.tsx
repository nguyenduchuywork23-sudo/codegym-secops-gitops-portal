'use client';

import React, { useState } from 'react';
import { Loader2, ShieldAlert, X } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { apiFetch } from '@/lib/api-client';
import { CvssCalculator } from './cvss-calculator';
import {
  computeCvss31Client,
  DEFAULT_CVSS_METRICS,
  formatCvssVector,
  parseCvssVectorSafe,
  ProjectMemberItem,
  VulnerabilitySummaryItem,
  VulnSeverity,
  VulnStatus,
} from './vuln-types';

interface VulnFormModalProps {
  open: boolean;
  onClose: () => void;
  projectId: string;
  projectMembers: ProjectMemberItem[];
  editingVuln?: VulnerabilitySummaryItem | null;
  onSaved: (vuln: VulnerabilitySummaryItem) => void;
}

export function VulnFormModal({
  open,
  onClose,
  projectId,
  projectMembers,
  editingVuln,
  onSaved,
}: VulnFormModalProps) {
  const initialCalc = computeCvss31Client(
    parseCvssVectorSafe(editingVuln?.cvssVector ?? formatCvssVector(DEFAULT_CVSS_METRICS)),
  );

  const [title, setTitle] = useState(editingVuln?.title ?? '');
  const [affectedAsset, setAffectedAsset] = useState(editingVuln?.affectedAsset ?? '');
  const [cweId, setCweId] = useState(editingVuln?.cweId ?? '');
  const [owaspCategory, setOwaspCategory] = useState(editingVuln?.owaspCategory ?? '');
  const [cvssVector, setCvssVector] = useState(
    editingVuln?.cvssVector ?? initialCalc.vector,
  );
  const [cvssScore, setCvssScore] = useState<number>(
    editingVuln?.cvssScore ?? initialCalc.score,
  );
  const [severity, setSeverity] = useState<VulnSeverity>(
    editingVuln?.severity ?? initialCalc.severity,
  );
  const [status, setStatus] = useState<VulnStatus>(editingVuln?.status ?? 'OPEN');
  const [assignedToId, setAssignedToId] = useState(editingVuln?.assignedToId ?? '');
  const [slaDeadline, setSlaDeadline] = useState(
    editingVuln?.slaDeadline ? editingVuln.slaDeadline.slice(0, 10) : '',
  );
  const [description, setDescription] = useState(editingVuln?.description ?? '');
  const [impact, setImpact] = useState(editingVuln?.impact ?? '');
  const [remediation, setRemediation] = useState(editingVuln?.remediation ?? '');
  const [references, setReferences] = useState(editingVuln?.references ?? '');

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleCvssChange = (res: {
    vector: string;
    score: number;
    severity: VulnSeverity;
    defaultSlaDays: number | null;
  }) => {
    setCvssVector(res.vector);
    setCvssScore(res.score);
    setSeverity(res.severity);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);

    try {
      const slaIso = slaDeadline
        ? new Date(`${slaDeadline}T23:59:59.000Z`).toISOString()
        : undefined;

      if (editingVuln) {
        const updated = await apiFetch<VulnerabilitySummaryItem>(
          `/vulns/${editingVuln.id}`,
          {
            method: 'PATCH',
            body: JSON.stringify({
              title,
              description,
              impact: impact || '',
              remediation: remediation || '',
              references: references || '',
              affectedAsset: affectedAsset || '',
              cweId: cweId || '',
              owaspCategory: owaspCategory || '',
              cvssVector,
              cvssScore,
              severity,
              status,
              assignedToId: assignedToId || null,
              slaDeadline: slaIso ?? null,
            }),
          },
        );
        onSaved(updated);
      } else {
        const created = await apiFetch<VulnerabilitySummaryItem>(
          `/vulns/projects/${projectId}/vulnerabilities`,
          {
            method: 'POST',
            body: JSON.stringify({
              title,
              description,
              impact: impact || undefined,
              remediation: remediation || undefined,
              references: references || undefined,
              affectedAsset: affectedAsset || undefined,
              cweId: cweId || undefined,
              owaspCategory: owaspCategory || undefined,
              cvssVector,
              cvssScore,
              severity,
              status,
              assignedToId: assignedToId || undefined,
              slaDeadline: slaIso,
            }),
          },
        );
        onSaved(created);
      }
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to save vulnerability finding');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs">
      <div className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-xl border bg-background p-6 shadow-xl">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-5 w-5 text-primary" />
            <div>
              <h2 className="text-lg font-semibold">
                {editingVuln
                  ? `Edit Finding (${editingVuln.code})`
                  : 'Log New Security Vulnerability'}
              </h2>
              <p className="text-xs text-muted-foreground">
                CVSS v3.1 score & severity automatically set SLA remediation targets (Critical +3d, High +7d, Medium +30d, Low +90d).
              </p>
            </div>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose}>
            <X className="h-4 w-4" />
          </Button>
        </div>

        <Separator className="my-4" />

        {error && (
          <Alert variant="destructive" className="mb-4">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="vuln-title">Vulnerability Title *</Label>
              <Input
                id="vuln-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Broken Object Level Authorization in /v1/orders/:id"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="vuln-status">Initial / Current Status</Label>
              <select
                id="vuln-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as VulnStatus)}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm"
              >
                <option value="OPEN">OPEN</option>
                <option value="DRAFT">DRAFT</option>
                {editingVuln && (
                  <>
                    <option value="IN_PROGRESS">IN_PROGRESS</option>
                    <option value="READY_FOR_RETEST">READY_FOR_RETEST</option>
                    <option value="CLOSED">CLOSED</option>
                  </>
                )}
              </select>
            </div>
          </div>

          {/* Interactive CVSS v3.1 Base Calculator */}
          <CvssCalculator initialVector={cvssVector} onChange={handleCvssChange} />

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="vuln-asset">Affected Endpoint / Asset</Label>
              <Input
                id="vuln-asset"
                value={affectedAsset}
                onChange={(e) => setAffectedAsset(e.target.value)}
                placeholder="GET /api/v1/invoices/:id"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="vuln-cwe">CWE Identifier</Label>
              <Input
                id="vuln-cwe"
                value={cweId}
                onChange={(e) => setCweId(e.target.value)}
                placeholder="CWE-639 / CWE-89"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="vuln-owasp">OWASP Category</Label>
              <Input
                id="vuln-owasp"
                value={owaspCategory}
                onChange={(e) => setOwaspCategory(e.target.value)}
                placeholder="API1:2023 - BOLA"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="vuln-assignee">Assign To Project Member</Label>
              <select
                id="vuln-assignee"
                value={assignedToId}
                onChange={(e) => setAssignedToId(e.target.value)}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm"
              >
                <option value="">Unassigned</option>
                {projectMembers.map((m) => (
                  <option key={m.userId} value={m.userId}>
                    {m.user.fullName} ({m.projectRole})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="vuln-sla">
                SLA Deadline Override (blank = auto from severity)
              </Label>
              <Input
                id="vuln-sla"
                type="date"
                value={slaDeadline}
                onChange={(e) => setSlaDeadline(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="vuln-desc">Technical Description & Reproduction Steps *</Label>
            <textarea
              id="vuln-desc"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Detail the root cause, attack vector, and step-by-step reproduction..."
              className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              required
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="vuln-impact">Security & Business Impact</Label>
              <textarea
                id="vuln-impact"
                rows={2}
                value={impact}
                onChange={(e) => setImpact(e.target.value)}
                placeholder="Confidentiality/integrity impact if exploited..."
                className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="vuln-rem">Recommended Remediation</Label>
              <textarea
                id="vuln-rem"
                rows={2}
                value={remediation}
                onChange={(e) => setRemediation(e.target.value)}
                placeholder="Concrete fix guidance for engineering..."
                className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="vuln-refs">External References (CVEs, Advisories)</Label>
            <Input
              id="vuln-refs"
              value={references}
              onChange={(e) => setReferences(e.target.value)}
              placeholder="https://cwe.mitre.org/data/definitions/639.html"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}
              {editingVuln ? 'Update Finding' : 'Create Vulnerability'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
