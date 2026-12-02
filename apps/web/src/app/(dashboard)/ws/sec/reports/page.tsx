'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowUpRight,
  CheckCircle2,
  Download,
  Eye,
  FileCheck2,
  FolderArchive,
  RefreshCw,
  Send,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { apiFetch, ApiError } from '@/lib/api-client';
import { cn } from '@/lib/utils';
import { DepartmentAccessDenied, SecWorkspaceHeader } from '../sec-shared';

interface SecReportListPayload {
  folder: { id: string; name: string; slug: string; path: string } | null;
  reports: Array<{
    id: string;
    code: string;
    title: string;
    status: string;
    currentVersionLabel: string;
    mimeType: string;
    updatedAt: string;
    downloadUrl: string | null;
    folder: { id: string; name: string; path: string } | null;
    vulnProject: { id: string; code: string; name: string } | null;
    versions: Array<{
      id: string;
      versionNumber: number;
      versionLabel: string;
      status: string;
      changeLog: string | null;
      contentMarkdown: string | null;
      createdAt: string;
    }>;
  }>;
  projects: Array<{
    id: string;
    code: string;
    name: string;
    repo: { id: string; fullName: string } | null;
    _count: { vulnerabilities: number };
  }>;
  repositories: Array<{
    id: string;
    name: string;
    fullName: string;
    orgName: string;
  }>;
}

interface PreviewPayload {
  versionLabel: string;
  nextVersionNumber: number;
  existingDocumentCode: string | null;
  findingsCount: number;
  contentMarkdown: string;
}

interface GeneratedReportResult {
  document: {
    id: string;
    code: string;
    title: string;
    currentVersionLabel: string;
    status: string;
  };
  version: {
    id: string;
    versionNumber: number;
    versionLabel: string;
    status: string;
  };
  folder: {
    id: string;
    name: string;
    path: string;
  };
  downloadUrl: string | null;
  contentMarkdown: string;
}

export default function CyberSecReportsPage() {
  const [data, setData] = useState<SecReportListPayload | null>(null);
  const [preview, setPreview] = useState<PreviewPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<{ status?: number; message: string } | null>(null);
  const [exportedBanner, setExportedBanner] = useState<GeneratedReportResult | null>(null);

  const [selectedProjectId, setSelectedProjectId] = useState('');
  const [selectedRepoId, setSelectedRepoId] = useState('');
  const [customTitle, setCustomTitle] = useState('');
  const [format, setFormat] = useState<'markdown' | 'html'>('markdown');
  const [changeNote, setChangeNote] = useState(
    'Formal Security Assessment Report pushed from CYBER-SEC workspace',
  );

  const loadReports = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<SecReportListPayload>('/sec/reports');
      setData(res);
      if (!selectedProjectId && res.projects[0]) {
        setSelectedProjectId(res.projects[0].id);
      }
    } catch (err) {
      if (err instanceof ApiError) {
        setError({ status: err.status, message: err.message });
      } else {
        setError({ message: (err as Error).message || 'Failed to load security reports' });
      }
    } finally {
      setLoading(false);
    }
  }, [selectedProjectId]);

  const loadPreview = useCallback(async () => {
    try {
      const qs = new URLSearchParams();
      if (selectedProjectId) qs.set('projectId', selectedProjectId);
      if (selectedRepoId) qs.set('repoId', selectedRepoId);
      if (customTitle.trim()) qs.set('title', customTitle.trim());
      const res = await apiFetch<PreviewPayload>(`/sec/reports/preview?${qs.toString()}`);
      setPreview(res);
    } catch {
      // Ignore transient preview errors while typing
    }
  }, [selectedProjectId, selectedRepoId, customTitle]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  useEffect(() => {
    if (!error) {
      loadPreview();
    }
  }, [loadPreview, error]);

  const handlePushReport = async (e: React.FormEvent) => {
    e.preventDefault();
    setGenerating(true);
    try {
      const res = await apiFetch<GeneratedReportResult>('/sec/reports/generate', {
        method: 'POST',
        body: JSON.stringify({
          projectId: selectedProjectId || undefined,
          repoId: selectedRepoId || undefined,
          title: customTitle.trim() || undefined,
          format,
          status: 'PUBLISHED',
          changeNote,
        }),
      });
      setExportedBanner(res);
      await Promise.all([loadReports(), loadPreview()]);
    } catch (err) {
      setError({ message: (err as Error).message || 'Report generation failed' });
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="space-y-6">
      <SecWorkspaceHeader
        title="One-Click Security Assessment Report Generator"
        subtitle="Compile CVSS v3.1 findings, SLA telemetry, and Git commit bindings into versioned Corporate DMS artifacts (/security-assessments)."
        actions={
          <Button variant="outline" size="sm" onClick={loadReports} disabled={loading}>
            <RefreshCw className={cn('h-3.5 w-3.5', loading && 'animate-spin')} />
            Refresh DMS Archive
          </Button>
        }
      />

      {exportedBanner && (
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4 text-xs">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div className="space-y-1">
              <div className="flex items-center gap-2 font-semibold text-emerald-800 dark:text-emerald-200">
                <CheckCircle2 className="h-4 w-4" />
                Published to Corporate DMS — Code{' '}
                <code className="rounded bg-background px-1.5 py-0.5 font-mono text-primary">
                  {exportedBanner.document.code}
                </code>{' '}
                ({exportedBanner.version.versionLabel})
              </div>
              <p className="text-muted-foreground">
                Stored in MinIO S3 &amp; linked inside DMS folder{' '}
                <code className="font-mono text-foreground">{exportedBanner.folder.path}</code>
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {exportedBanner.downloadUrl && (
                <Button asChild size="sm" variant="outline">
                  <a
                    href={exportedBanner.downloadUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download {exportedBanner.version.versionLabel}
                  </a>
                </Button>
              )}
              <Button asChild size="sm">
                <Link href="/ws/people/dms">
                  Open Corporate DMS
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
              </Button>
            </div>
          </div>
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
          <div className="grid gap-6 lg:grid-cols-12">
            {/* Generator Form */}
            <Card className="lg:col-span-5">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <FileCheck2 className="h-4 w-4 text-primary" />
                  Configure &amp; Push Assessment Report
                </CardTitle>
                <CardDescription>
                  Uploads directly to MinIO via StorageService and publishes a versioned DmsDocument
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handlePushReport} className="space-y-4 text-xs">
                  <div className="space-y-1.5">
                    <Label className="text-xs">Pentest Assessment Project</Label>
                    <select
                      value={selectedProjectId}
                      onChange={(e) => setSelectedProjectId(e.target.value)}
                      className="h-9 w-full rounded-md border border-input bg-background px-3 text-xs"
                    >
                      {data.projects.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.code} — {p.name} ({p._count.vulnerabilities} findings)
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs">Optional Repository Scope Filter</Label>
                    <select
                      value={selectedRepoId}
                      onChange={(e) => setSelectedRepoId(e.target.value)}
                      className="h-9 w-full rounded-md border border-input bg-background px-3 text-xs"
                    >
                      <option value="">All Findings in Project</option>
                      {data.repositories.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.fullName}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs">Custom Document Title (optional)</Label>
                    <Input
                      value={customTitle}
                      onChange={(e) => setCustomTitle(e.target.value)}
                      placeholder="Auto-generated executive title if blank"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs">Artifact Format</Label>
                    <div className="grid grid-cols-2 gap-2">
                      {(['markdown', 'html'] as const).map((fmt) => (
                        <button
                          key={fmt}
                          type="button"
                          onClick={() => setFormat(fmt)}
                          className={cn(
                            'rounded-md border py-2 text-xs font-medium uppercase transition-colors',
                            format === fmt
                              ? 'border-primary bg-primary text-primary-foreground'
                              : 'border-border bg-background text-muted-foreground hover:bg-accent',
                          )}
                        >
                          {fmt === 'markdown' ? 'Markdown (.md)' : 'HTML (.html)'}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs">DMS Version Change Note</Label>
                    <textarea
                      rows={2}
                      value={changeNote}
                      onChange={(e) => setChangeNote(e.target.value)}
                      className="w-full rounded-md border border-input bg-background p-2 text-xs"
                    />
                  </div>

                  <div className="rounded-lg border bg-muted/25 p-3">
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">Target DMS Folder</span>
                      <code className="font-mono font-semibold text-foreground">
                        /security-assessments
                      </code>
                    </div>
                    <div className="mt-1 flex items-center justify-between">
                      <span className="text-muted-foreground">Next Version Label</span>
                      <Badge variant="outline" className="font-mono">
                        {preview?.versionLabel || 'v1.0'}
                      </Badge>
                    </div>
                  </div>

                  <Button type="submit" className="w-full" disabled={generating}>
                    <Send className="h-4 w-4" />
                    {generating
                      ? 'Uploading to MinIO & Publishing...'
                      : `Push ${preview?.versionLabel || 'v1.0'} Report to Corporate DMS`}
                  </Button>
                </form>
              </CardContent>
            </Card>

            {/* Live Markdown Report Preview */}
            <Card className="lg:col-span-7">
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle className="flex items-center gap-2 text-base">
                      <Eye className="h-4 w-4 text-primary" />
                      Live Assessment Report Preview ({preview?.versionLabel || 'v1.0'})
                    </CardTitle>
                    <CardDescription>
                      {preview
                        ? `${preview.findingsCount} finding(s) compiled in real time`
                        : 'Rendering live report preview...'}
                    </CardDescription>
                  </div>
                  {preview?.existingDocumentCode && (
                    <Badge variant="outline" className="font-mono text-xs">
                      Updates {preview.existingDocumentCode}
                    </Badge>
                  )}
                </div>
              </CardHeader>
              <CardContent>
                <div className="max-h-[500px] overflow-auto rounded-xl border bg-slate-950 p-4 font-mono text-xs leading-relaxed text-slate-100">
                  <pre className="whitespace-pre-wrap">
                    {preview?.contentMarkdown || 'Loading report preview...'}
                  </pre>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Published DMS Security Reports Table */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <FolderArchive className="h-4 w-4 text-primary" />
                Published Reports in Corporate DMS (/security-assessments)
              </CardTitle>
              <CardDescription>
                Official versioned penetration test &amp; security assessment documents
              </CardDescription>
            </CardHeader>
            <CardContent>
              {data.reports.length === 0 ? (
                <p className="py-6 text-center text-xs text-muted-foreground">
                  No Security Assessment Reports pushed yet. Click &ldquo;Push v1.0 Report to
                  Corporate DMS&rdquo; above to publish the first artifact.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b text-muted-foreground">
                        <th className="pb-2.5 font-medium">DMS Code</th>
                        <th className="pb-2.5 font-medium">Title &amp; Scope</th>
                        <th className="pb-2.5 font-medium">Folder</th>
                        <th className="pb-2.5 font-medium">Version</th>
                        <th className="pb-2.5 font-medium">Status</th>
                        <th className="pb-2.5 text-right font-medium">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {data.reports.map((doc) => (
                        <tr key={doc.id} className="hover:bg-muted/30">
                          <td className="py-3 pr-3 font-mono font-bold text-primary">
                            {doc.code}
                          </td>
                          <td className="py-3 pr-3">
                            <div className="font-medium text-foreground">{doc.title}</div>
                            {doc.vulnProject && (
                              <div className="text-[11px] text-muted-foreground">
                                Project: {doc.vulnProject.code} ({doc.versions.length} version
                                {doc.versions.length === 1 ? '' : 's'})
                              </div>
                            )}
                          </td>
                          <td className="py-3 pr-3 font-mono text-[11px] text-muted-foreground">
                            {doc.folder?.path || '/security-assessments'}
                          </td>
                          <td className="py-3 pr-3">
                            <Badge variant="outline" className="font-mono">
                              {doc.currentVersionLabel}
                            </Badge>
                          </td>
                          <td className="py-3 pr-3">
                            <Badge variant="success">{doc.status}</Badge>
                          </td>
                          <td className="py-3 text-right">
                            <div className="inline-flex items-center gap-2">
                              {doc.versions[0]?.contentMarkdown && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="h-7 text-xs"
                                  onClick={() =>
                                    setPreview({
                                      versionLabel: doc.currentVersionLabel,
                                      nextVersionNumber: doc.versions.length + 1,
                                      existingDocumentCode: doc.code,
                                      findingsCount: 0,
                                      contentMarkdown: doc.versions[0].contentMarkdown ?? '',
                                    })
                                  }
                                >
                                  Preview
                                </Button>
                              )}
                              {doc.downloadUrl && (
                                <Button asChild size="sm" variant="outline" className="h-7 text-xs">
                                  <a
                                    href={doc.downloadUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                  >
                                    <Download className="h-3 w-3" />
                                    MinIO File
                                  </a>
                                </Button>
                              )}
                              <Button asChild size="sm" variant="secondary" className="h-7 text-xs">
                                <Link href="/ws/people/dms">View in DMS</Link>
                              </Button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </>
      ) : null}
    </div>
  );
}
