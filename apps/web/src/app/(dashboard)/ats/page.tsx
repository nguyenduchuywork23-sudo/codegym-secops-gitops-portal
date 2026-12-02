'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Briefcase,
  CheckCircle2,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/context/auth-context';
import { apiFetch } from '@/lib/api-client';
import { CandidateDetailDrawer } from './candidate-detail-drawer';
import { CreateCandidateModal, CreateJobModal } from './job-modals';
import { KanbanBoard } from './kanban-board';
import {
  AtsCandidateListItem,
  AtsJobItem,
  CandidateStage,
  DirectoryUser,
  RbacRoleItem,
} from './types';

export default function MiniAtsWorkspacePage() {
  const { hasPermission } = useAuth();
  const canRead = hasPermission('ats:read');
  const canWrite = hasPermission('ats:write');
  const canManage = hasPermission('ats:manage');
  const canOnboard = hasPermission('ats:onboard');
  const canReadIam = hasPermission('iam:read');
  const canReadRoles = hasPermission('roles:read');

  const [jobs, setJobs] = useState<AtsJobItem[]>([]);
  const [candidates, setCandidates] = useState<AtsCandidateListItem[]>([]);
  const [directoryUsers, setDirectoryUsers] = useState<DirectoryUser[]>([]);
  const [roles, setRoles] = useState<RbacRoleItem[]>([]);

  const [selectedJobId, setSelectedJobId] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null,
  );

  // Modals & Drawer state
  const [showCreateJob, setShowCreateJob] = useState(false);
  const [showAddCandidate, setShowAddCandidate] = useState(false);
  const [activeCandidateId, setActiveCandidateId] = useState<string | null>(null);

  const loadWorkspaceData = useCallback(async () => {
    if (!canRead) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const candParams = new URLSearchParams();
      if (selectedJobId !== 'ALL') {
        candParams.set('jobId', selectedJobId);
      }
      if (searchQuery.trim()) {
        candParams.set('search', searchQuery.trim());
      }
      const candEndpoint = `/ats/candidates${
        candParams.toString() ? `?${candParams.toString()}` : ''
      }`;

      const [jobsRes, candsRes] = await Promise.all([
        apiFetch<AtsJobItem[]>('/ats/jobs'),
        apiFetch<AtsCandidateListItem[]>(candEndpoint),
      ]);

      setJobs(jobsRes);
      setCandidates(candsRes);
    } catch (err: any) {
      setFeedback({
        type: 'error',
        message: err.message || 'Failed to load ATS recruitment pipeline',
      });
    } finally {
      setLoading(false);
    }
  }, [canRead, selectedJobId, searchQuery]);

  const loadReferenceDirectory = useCallback(async () => {
    if (!canRead) return;
    try {
      const [usersRes, rolesRes] = await Promise.allSettled([
        canReadIam ? apiFetch<DirectoryUser[]>('/rbac/users') : Promise.resolve([]),
        canReadRoles ? apiFetch<RbacRoleItem[]>('/rbac/roles') : Promise.resolve([]),
      ]);
      if (usersRes.status === 'fulfilled') {
        setDirectoryUsers(usersRes.value);
      }
      if (rolesRes.status === 'fulfilled') {
        setRoles(rolesRes.value);
      }
    } catch {
      // Optional directory enrichment; safe fallback used if unavailable
    }
  }, [canRead, canReadIam, canReadRoles]);

  useEffect(() => {
    void loadWorkspaceData();
  }, [loadWorkspaceData]);

  useEffect(() => {
    void loadReferenceDirectory();
  }, [loadReferenceDirectory]);

  const selectedJob = useMemo(
    () => (selectedJobId === 'ALL' ? null : jobs.find((j) => j.id === selectedJobId) ?? null),
    [jobs, selectedJobId],
  );

  const handleMoveCandidateStage = async (candidateId: string, nextStage: CandidateStage) => {
    setFeedback(null);
    // Optimistic Kanban card move
    const previous = candidates;
    setCandidates((curr) =>
      curr.map((c) => (c.id === candidateId ? { ...c, stage: nextStage } : c)),
    );

    try {
      await apiFetch(`/ats/candidates/${candidateId}/stage`, {
        method: 'PATCH',
        body: JSON.stringify({ stage: nextStage }),
      });
      await loadWorkspaceData();
    } catch (err: any) {
      setCandidates(previous);
      setFeedback({
        type: 'error',
        message: err.message || 'Failed to update candidate pipeline stage',
      });
    }
  };

  const handleDeleteSelectedJob = async () => {
    if (!selectedJob || !canManage) return;
    setFeedback(null);
    try {
      await apiFetch(`/ats/jobs/${selectedJob.id}`, { method: 'DELETE' });
      setSelectedJobId('ALL');
      setFeedback({
        type: 'success',
        message: `Closed and archived job opening ${selectedJob.code}.`,
      });
      await loadWorkspaceData();
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Failed to archive job opening' });
    }
  };

  const kpiMetrics = useMemo(() => {
    const openJobs = jobs.filter((j) => j.status === 'OPEN').length;
    const totalCandidates = candidates.length;
    const inInterviewOrOffer = candidates.filter(
      (c) => c.stage === 'INTERVIEW' || c.stage === 'OFFER',
    ).length;
    const hiredOnboarded = candidates.filter(
      (c) => c.stage === 'HIRED' || Boolean(c.onboardedUserId),
    ).length;
    return { openJobs, totalCandidates, inInterviewOrOffer, hiredOnboarded };
  }, [jobs, candidates]);

  if (!canRead) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-bold tracking-tight">Mini-ATS & Candidate Onboarding</h1>
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>
            Access denied: your account does not have the <code>ats:read</code> permission.
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header & Action Controls */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight">
              Mini-ATS & Candidate Onboarding
            </h1>
            <Badge variant="outline" className="gap-1">
              <Sparkles className="h-3 w-3 text-primary" />
              Approval + IAM + DMS Linked
            </Badge>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Drag candidates across Kanban stages, sync interviews to Google Calendar, score 1–5
            rubrics, route offers through multi-step approvals, and onboard hires into IAM & DMS.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => void loadWorkspaceData()}
            disabled={loading}
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>

          {canManage && (
            <Button variant="outline" size="sm" onClick={() => setShowCreateJob(true)}>
              <Plus className="h-4 w-4" />
              New Job Opening
            </Button>
          )}

          {canWrite && (
            <Button
              size="sm"
              onClick={() => setShowAddCandidate(true)}
              disabled={jobs.length === 0}
            >
              <UserPlus className="h-4 w-4" />
              Add Candidate
            </Button>
          )}
        </div>
      </div>

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Card>
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Open Requisitions</p>
              <p className="mt-1 text-2xl font-bold">{kpiMetrics.openJobs}</p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Briefcase className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Pipeline Candidates</p>
              <p className="mt-1 text-2xl font-bold">{kpiMetrics.totalCandidates}</p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-500/10 text-blue-600">
              <Users className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Interview & Offer Stage</p>
              <p className="mt-1 text-2xl font-bold">{kpiMetrics.inInterviewOrOffer}</p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-amber-500/10 text-amber-600">
              <Sparkles className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Hired & Onboarded</p>
              <p className="mt-1 text-2xl font-bold">{kpiMetrics.hiredOnboarded}</p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600">
              <UserCheck className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <Alert variant={feedback.type === 'error' ? 'destructive' : 'success'}>
          {feedback.type === 'error' ? (
            <AlertCircle className="h-4 w-4" />
          ) : (
            <CheckCircle2 className="h-4 w-4" />
          )}
          <AlertDescription>{feedback.message}</AlertDescription>
        </Alert>
      )}

      {/* Job Selector & Search Filter Bar */}
      <Card>
        <CardContent className="space-y-3 p-4">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div className="flex flex-1 flex-col gap-3 sm:flex-row sm:items-center">
              <div className="sm:w-80">
                <select
                  aria-label="Filter by Job Opening"
                  value={selectedJobId}
                  onChange={(e) => setSelectedJobId(e.target.value)}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm font-medium shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                >
                  <option value="ALL">All Job Openings ({jobs.length})</option>
                  {jobs.map((job) => (
                    <option key={job.id} value={job.id}>
                      [{job.status}] {job.code} — {job.title} ({job.totalCandidates})
                    </option>
                  ))}
                </select>
              </div>

              <div className="relative flex-1 sm:max-w-xs">
                <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search candidates by name, email, source..."
                  className="pl-8"
                />
              </div>
            </div>

            {selectedJob && (
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant={selectedJob.status === 'OPEN' ? 'success' : 'secondary'}>
                  {selectedJob.status}
                </Badge>
                <Badge variant="outline">{selectedJob.department}</Badge>
                {selectedJob.salaryMin != null && selectedJob.salaryMax != null && (
                  <span className="font-mono text-xs text-muted-foreground">
                    {selectedJob.currency} {selectedJob.salaryMin.toLocaleString()} –{' '}
                    {selectedJob.salaryMax.toLocaleString()}
                  </span>
                )}
                {canManage && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={handleDeleteSelectedJob}
                    className="text-destructive hover:text-destructive"
                    title="Close and soft-delete job opening"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Archive Job
                  </Button>
                )}
              </div>
            )}
          </div>

          {selectedJob && (
            <div className="rounded-lg bg-muted/40 px-3.5 py-2.5 text-xs text-muted-foreground">
              <span className="font-semibold text-foreground">{selectedJob.title}:</span>{' '}
              {selectedJob.description}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Drag-and-Drop Candidate Kanban Pipeline */}
      {loading && candidates.length === 0 ? (
        <div className="flex items-center justify-center gap-2 rounded-xl border bg-card py-16 text-sm text-muted-foreground">
          <Loader2 className="h-5 w-5 animate-spin text-primary" />
          Loading candidate Kanban pipeline...
        </div>
      ) : (
        <KanbanBoard
          candidates={candidates}
          canWrite={canWrite}
          onSelectCandidate={(id) => setActiveCandidateId(id)}
          onMoveStage={handleMoveCandidateStage}
        />
      )}

      {/* Modals & Candidate Detail Slide-Over Drawer */}
      <CreateJobModal
        open={showCreateJob}
        onClose={() => setShowCreateJob(false)}
        directoryUsers={directoryUsers}
        onCreated={(created) => {
          setSelectedJobId(created.id);
          setFeedback({
            type: 'success',
            message: `Created job opening ${created.code} — ${created.title}.`,
          });
          void loadWorkspaceData();
        }}
      />

      <CreateCandidateModal
        open={showAddCandidate}
        onClose={() => setShowAddCandidate(false)}
        jobs={jobs}
        defaultJobId={selectedJobId !== 'ALL' ? selectedJobId : jobs[0]?.id}
        onCreated={() => {
          setFeedback({
            type: 'success',
            message: 'Candidate added to pipeline.',
          });
          void loadWorkspaceData();
        }}
      />

      <CandidateDetailDrawer
        candidateId={activeCandidateId}
        onClose={() => setActiveCandidateId(null)}
        onUpdated={() => void loadWorkspaceData()}
        canWrite={canWrite}
        canOnboard={canOnboard}
        directoryUsers={directoryUsers}
        roles={roles}
      />
    </div>
  );
}
