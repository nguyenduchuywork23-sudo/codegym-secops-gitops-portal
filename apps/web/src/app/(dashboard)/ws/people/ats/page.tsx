'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  Award,
  Calendar,
  CheckCircle2,
  DollarSign,
  ExternalLink,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Star,
  UserPlus,
  X,
} from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ApiError, apiFetch } from '@/lib/api-client';
import {
  PeopleForbiddenBanner,
  PeopleWorkspaceHeader,
} from '../_components/people-subnav';

type KanbanStage =
  | 'APPLIED'
  | 'SCREENING'
  | 'INTERVIEW'
  | 'OFFER_PENDING'
  | 'OFFERED'
  | 'HIRED'
  | 'REJECTED';

const KANBAN_COLUMNS: Array<{
  stage: KanbanStage;
  label: string;
  accent: string;
}> = [
  { stage: 'APPLIED', label: 'Applied', accent: 'border-t-slate-400' },
  { stage: 'SCREENING', label: 'Screening', accent: 'border-t-sky-500' },
  { stage: 'INTERVIEW', label: 'Interview', accent: 'border-t-indigo-500' },
  { stage: 'OFFER_PENDING', label: 'Offer Pending', accent: 'border-t-amber-500' },
  { stage: 'OFFERED', label: 'Offered', accent: 'border-t-emerald-500' },
  { stage: 'HIRED', label: 'Hired', accent: 'border-t-purple-600' },
  { stage: 'REJECTED', label: 'Rejected', accent: 'border-t-rose-500' },
];

interface AtsJobOption {
  id: string;
  code: string;
  title: string;
  department: string;
  departmentId?: string | null;
  status: string;
  _count?: { candidates: number };
}

interface CandidateCardItem {
  id: string;
  firstName: string;
  lastName: string;
  fullName: string;
  email: string;
  phone?: string | null;
  source?: string | null;
  stage: KanbanStage;
  averageScore: number | null;
  onboardedUserId?: string | null;
  job: { id: string; code: string; title: string; department: string };
  targetDepartment?: { id: string; code: string; name: string } | null;
  latestOffer?: {
    id: string;
    status: string;
    baseSalary: number;
    currency: string;
    approvalRequest?: { id: string; status: string; currentStep: number; totalSteps: number } | null;
  } | null;
  _count?: { interviews: number; scorecards: number };
}

interface CandidateFullDetail extends CandidateCardItem {
  notes?: string | null;
  resumeDownloadUrl?: string | null;
  interviews: Array<{
    id: string;
    title: string;
    round: number;
    scheduledStart: string;
    scheduledEnd: string;
    meetingUrl?: string | null;
    status: string;
    googleEventId?: string | null;
    calendarSyncStatus: string;
    interviewer: { id: string; fullName: string; email: string };
  }>;
  scorecards: Array<{
    id: string;
    overallScore: number;
    technicalScore: number;
    communicationScore: number;
    problemSolvingScore: number;
    cultureFitScore: number;
    recommendation: string;
    feedback?: string | null;
    reviewer: { fullName: string };
  }>;
  offers: Array<{
    id: string;
    title: string;
    baseSalary: number;
    currency: string;
    status: string;
    startDate: string;
    offeredRole?: { id: string; name: string; displayName: string } | null;
    approvalRequest?: {
      id: string;
      status: string;
      currentStep: number;
      totalSteps: number;
    } | null;
  }>;
}

export default function PeopleAtsKanbanPage() {
  const [jobs, setJobs] = useState<AtsJobOption[]>([]);
  const [candidates, setCandidates] = useState<CandidateCardItem[]>([]);
  const [departments, setDepartments] = useState<Array<{ id: string; code: string; name: string }>>([]);
  const [roles, setRoles] = useState<Array<{ id: string; name: string; displayName: string }>>([]);
  const [users, setUsers] = useState<Array<{ id: string; fullName: string; email: string }>>([]);

  const [selectedJobId, setSelectedJobId] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [forbiddenMsg, setForbiddenMsg] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null,
  );

  // Add Candidate Modal
  const [showAddModal, setShowAddModal] = useState(false);
  const [candFirst, setCandFirst] = useState('');
  const [candLast, setCandLast] = useState('');
  const [candEmail, setCandEmail] = useState('');
  const [candJobId, setCandJobId] = useState('');
  const [candSource, setCandSource] = useState('LinkedIn');
  const [candResumeMd, setCandResumeMd] = useState('');
  const [savingCandidate, setSavingCandidate] = useState(false);

  // Active Candidate Drawer / Modal
  const [activeCandidate, setActiveCandidate] = useState<CandidateFullDetail | null>(null);
  const [detailTab, setDetailTab] = useState<'interviews' | 'scorecards' | 'offers'>('interviews');
  const [detailBusy, setDetailBusy] = useState(false);

  // Interview form
  const [intTitle, setIntTitle] = useState('Technical AppSec & System Design Interview');
  const [intInterviewerId, setIntInterviewerId] = useState('');
  const [intStart, setIntStart] = useState('2026-12-15T09:00');
  const [intEnd, setIntEnd] = useState('2026-12-15T10:00');

  // Scorecard form
  const [scInterviewId, setScInterviewId] = useState('');
  const [scTech, setScTech] = useState(5);
  const [scComm, setScComm] = useState(4);
  const [scProb, setScProb] = useState(5);
  const [scCult, setScCult] = useState(5);
  const [scRec, setScRec] = useState('STRONG_HIRE');
  const [scFeedback, setScFeedback] = useState('Strong secure coding and architecture mastery.');

  // Offer form
  const [offerTitle, setOfferTitle] = useState('Senior Application Security Engineer');
  const [offerSalary, setOfferSalary] = useState(165000);
  const [offerBonus, setOfferBonus] = useState(15000);
  const [offerRoleName, setOfferRoleName] = useState('PENTESTER');
  const [offerDeptId, setOfferDeptId] = useState('');
  const [offerStart, setOfferStart] = useState('2027-01-15');

  const loadBoard = useCallback(async () => {
    setLoading(true);
    setForbiddenMsg(null);
    try {
      const params = new URLSearchParams();
      if (selectedJobId !== 'ALL') params.set('jobId', selectedJobId);
      if (searchQuery.trim()) params.set('search', searchQuery.trim());
      const qs = params.toString();

      const [jobsRes, candsRes, refRes] = await Promise.all([
        apiFetch<AtsJobOption[]>('/people/ats/jobs'),
        apiFetch<CandidateCardItem[]>(`/people/ats/candidates${qs ? `?${qs}` : ''}`),
        apiFetch<{
          departments: Array<{ id: string; code: string; name: string }>;
          roles: Array<{ id: string; name: string; displayName: string }>;
          users: Array<{ id: string; fullName: string; email: string }>;
        }>('/people/reference').catch(() => ({ departments: [], roles: [], users: [] })),
      ]);

      setJobs(jobsRes);
      setCandidates(candsRes);
      setDepartments(refRes.departments);
      setRoles(refRes.roles);
      setUsers(refRes.users);
      if (!candJobId && jobsRes[0]?.id) {
        setCandJobId(jobsRes[0].id);
      }
    } catch (err: any) {
      if (err instanceof ApiError && err.status === 403) {
        setForbiddenMsg(err.message);
      } else {
        setFeedback({
          type: 'error',
          message: err.message || 'Failed to load ATS Kanban pipeline',
        });
      }
    } finally {
      setLoading(false);
    }
  }, [selectedJobId, searchQuery, candJobId]);

  useEffect(() => {
    void loadBoard();
  }, [loadBoard]);

  const openCandidateDetail = async (id: string) => {
    try {
      const detail = await apiFetch<CandidateFullDetail>(`/people/ats/candidates/${id}`);
      setActiveCandidate(detail);
      setOfferTitle(detail.job.title);
      if (detail.targetDepartment?.id) setOfferDeptId(detail.targetDepartment.id);
      if (detail.interviews[0]?.id) setScInterviewId(detail.interviews[0].id);
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Failed to load candidate profile' });
    }
  };

  const handleStageMove = async (candidateId: string, nextStage: KanbanStage) => {
    setFeedback(null);
    const prev = candidates;
    setCandidates((list) =>
      list.map((c) => (c.id === candidateId ? { ...c, stage: nextStage } : c)),
    );
    try {
      await apiFetch(`/people/ats/candidates/${candidateId}/stage`, {
        method: 'PATCH',
        body: JSON.stringify({ stage: nextStage }),
      });
      await loadBoard();
      if (activeCandidate?.id === candidateId) {
        await openCandidateDetail(candidateId);
      }
    } catch (err: any) {
      setCandidates(prev);
      setFeedback({ type: 'error', message: err.message || 'Failed to update stage' });
    }
  };

  const handleCreateCandidate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingCandidate(true);
    setFeedback(null);
    try {
      const created = await apiFetch<CandidateFullDetail>('/people/ats/candidates', {
        method: 'POST',
        body: JSON.stringify({
          jobId: candJobId || jobs[0]?.id,
          firstName: candFirst,
          lastName: candLast,
          email: candEmail,
          source: candSource,
          resumeMarkdown:
            candResumeMd ||
            `# ${candFirst} ${candLast} — Curriculum Vitae\n\nApplicant for SEC-OPS technical engineering role.`,
        }),
      });
      setShowAddModal(false);
      setCandFirst('');
      setCandLast('');
      setCandEmail('');
      setCandResumeMd('');
      setFeedback({
        type: 'success',
        message: `Added candidate ${created.fullName} to APPLIED column.`,
      });
      await loadBoard();
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Failed to add candidate' });
    } finally {
      setSavingCandidate(false);
    }
  };

  const handleScheduleInterview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCandidate) return;
    setDetailBusy(true);
    try {
      const res = await apiFetch<{ id: string; calendarSyncStatus: string }>(
        `/people/ats/candidates/${activeCandidate.id}/interviews`,
        {
          method: 'POST',
          body: JSON.stringify({
            title: intTitle,
            interviewerId: intInterviewerId || undefined,
            scheduledStart: new Date(intStart).toISOString(),
            scheduledEnd: new Date(intEnd).toISOString(),
            location: 'Google Meet',
          }),
        },
      );
      setScInterviewId(res.id);
      setFeedback({
        type: 'success',
        message: `Interview scheduled and synced with Google Calendar (${res.calendarSyncStatus}).`,
      });
      await openCandidateDetail(activeCandidate.id);
      await loadBoard();
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Failed to schedule interview' });
    } finally {
      setDetailBusy(false);
    }
  };

  const handleSubmitScorecard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCandidate) return;
    const targetIntId = scInterviewId || activeCandidate.interviews[0]?.id;
    if (!targetIntId) {
      setFeedback({ type: 'error', message: 'Schedule an interview round first.' });
      return;
    }
    setDetailBusy(true);
    try {
      await apiFetch(`/people/ats/interviews/${targetIntId}/scorecards`, {
        method: 'POST',
        body: JSON.stringify({
          technicalScore: Number(scTech),
          communicationScore: Number(scComm),
          problemSolvingScore: Number(scProb),
          cultureFitScore: Number(scCult),
          recommendation: scRec,
          feedback: scFeedback,
        }),
      });
      setFeedback({ type: 'success', message: 'Submitted structured interview scorecard.' });
      await openCandidateDetail(activeCandidate.id);
      await loadBoard();
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Failed to submit scorecard' });
    } finally {
      setDetailBusy(false);
    }
  };

  const handleCreateOffer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCandidate) return;
    setDetailBusy(true);
    try {
      const offer = await apiFetch<{ id: string; approvalRequest?: { id: string } }>(
        `/people/ats/candidates/${activeCandidate.id}/offers`,
        {
          method: 'POST',
          body: JSON.stringify({
            title: offerTitle,
            baseSalary: Number(offerSalary),
            signingBonus: Number(offerBonus),
            currency: 'USD',
            startDate: new Date(offerStart).toISOString(),
            offeredRoleName: offerRoleName,
            targetDepartmentId: offerDeptId || undefined,
          }),
        },
      );
      setFeedback({
        type: 'success',
        message: `Created compensation offer and submitted polymorphic OFFER approval request (${offer.approvalRequest?.id?.slice(0, 8) ?? 'PENDING'})!`,
      });
      await openCandidateDetail(activeCandidate.id);
      await loadBoard();
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Failed to create offer' });
    } finally {
      setDetailBusy(false);
    }
  };

  if (forbiddenMsg) {
    return (
      <div className="space-y-6">
        <PeopleWorkspaceHeader
          title="7-Stage Candidate Kanban & ATS"
          subtitle="End-to-end talent pipeline, Google Calendar interviews, structured scorecards, and polymorphic OFFER approvals."
        />
        <PeopleForbiddenBanner message={forbiddenMsg} />
      </div>
    );
  }

  return (
    <div className="space-y-6" data-testid="people-ats-page">
      <PeopleWorkspaceHeader
        title="7-Stage Candidate Kanban & ATS"
        subtitle="Drag candidates across APPLIED → SCREENING → INTERVIEW → OFFER_PENDING → OFFERED → HIRED | REJECTED, sync Google Calendar interviews, and trigger polymorphic OFFER approvals."
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => void loadBoard()}>
              <RefreshCw className="mr-1.5 h-4 w-4" />
              Refresh
            </Button>
            <Button
              size="sm"
              data-testid="ats-add-candidate-btn"
              onClick={() => setShowAddModal(true)}
            >
              <UserPlus className="mr-1.5 h-4 w-4" />
              Add Candidate
            </Button>
          </>
        }
      />

      {feedback && (
        <Alert variant={feedback.type === 'error' ? 'destructive' : 'default'}>
          {feedback.type === 'error' ? (
            <AlertCircle className="h-4 w-4" />
          ) : (
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          )}
          <AlertDescription>{feedback.message}</AlertDescription>
        </Alert>
      )}

      {/* Filter Bar */}
      <Card>
        <CardContent className="flex flex-col gap-3 p-4 md:flex-row md:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <Input
              placeholder="Search candidates by name, email, or referral source..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9"
            />
          </div>
          <select
            aria-label="Filter by ATS Job Opening"
            value={selectedJobId}
            onChange={(e) => setSelectedJobId(e.target.value)}
            className="h-10 rounded-md border border-slate-200 bg-white px-3 text-sm dark:border-slate-800 dark:bg-slate-950"
          >
            <option value="ALL">All Open Jobs ({jobs.length})</option>
            {jobs.map((j) => (
              <option key={j.id} value={j.id}>
                {j.code} — {j.title}
              </option>
            ))}
          </select>
        </CardContent>
      </Card>

      {/* 7-Column Kanban Board */}
      {loading ? (
        <div className="flex items-center justify-center py-16 text-sm text-slate-500">
          <Loader2 className="mr-2 h-5 w-5 animate-spin" />
          Loading 7-stage ATS Kanban pipeline...
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 overflow-x-auto pb-2 lg:grid-cols-7">
          {KANBAN_COLUMNS.map((col) => {
            const colItems = candidates.filter((c) => c.stage === col.stage);
            return (
              <div
                key={col.stage}
                data-testid={`kanban-col-${col.stage}`}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const droppedId = e.dataTransfer.getData('text/plain');
                  if (droppedId) {
                    void handleStageMove(droppedId, col.stage);
                  }
                }}
                className={`flex min-h-[420px] flex-col rounded-lg border border-slate-200 border-t-4 bg-slate-50/70 p-2.5 dark:border-slate-800 dark:bg-slate-900/40 ${col.accent}`}
              >
                <div className="mb-2.5 flex items-center justify-between px-1">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                    {col.label}
                  </span>
                  <Badge variant="secondary" className="font-mono text-[11px]">
                    {colItems.length}
                  </Badge>
                </div>

                <div className="flex flex-1 flex-col gap-2">
                  {colItems.map((cand) => (
                    <div
                      key={cand.id}
                      draggable
                      data-testid={`candidate-card-${cand.email}`}
                      onDragStart={(e) => e.dataTransfer.setData('text/plain', cand.id)}
                      onClick={() => void openCandidateDetail(cand.id)}
                      className="cursor-pointer rounded-md border border-slate-200 bg-white p-2.5 shadow-sm transition hover:border-indigo-400 dark:border-slate-800 dark:bg-slate-950"
                    >
                      <div className="font-medium text-xs text-slate-900 dark:text-slate-100">
                        {cand.fullName}
                      </div>
                      <div className="truncate font-mono text-[11px] text-slate-500">
                        {cand.email}
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-center gap-1">
                        <Badge variant="outline" className="font-mono text-[10px]">
                          {cand.job.code}
                        </Badge>
                        {cand.targetDepartment && (
                          <Badge variant="secondary" className="font-mono text-[10px]">
                            {cand.targetDepartment.code}
                          </Badge>
                        )}
                        {cand.averageScore != null && (
                          <span className="inline-flex items-center gap-0.5 text-[11px] font-medium text-amber-600">
                            <Star className="h-3 w-3 fill-amber-400 text-amber-500" />
                            {cand.averageScore}
                          </span>
                        )}
                      </div>
                      {cand.latestOffer && (
                        <div className="mt-1.5 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] dark:bg-slate-900">
                          Offer: {cand.latestOffer.status}
                        </div>
                      )}
                      <div
                        className="mt-2"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <select
                          aria-label={`Move ${cand.fullName} stage`}
                          value={cand.stage}
                          onChange={(e) =>
                            void handleStageMove(cand.id, e.target.value as KanbanStage)
                          }
                          className="h-6 w-full rounded border border-slate-200 bg-transparent px-1 text-[11px] dark:border-slate-800"
                        >
                          {KANBAN_COLUMNS.map((opt) => (
                            <option key={opt.stage} value={opt.stage}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add Candidate Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-lg border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-950">
            <div className="flex items-center justify-between border-b pb-3">
              <h2 className="text-base font-semibold">Add Candidate to ATS Pipeline</h2>
              <button type="button" onClick={() => setShowAddModal(false)}>
                <X className="h-4 w-4 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleCreateCandidate} className="mt-4 space-y-3">
              <div>
                <Label htmlFor="ats-job-select">Job Opening</Label>
                <select
                  id="ats-job-select"
                  value={candJobId}
                  onChange={(e) => setCandJobId(e.target.value)}
                  className="mt-1 h-9 w-full rounded-md border border-slate-200 bg-white px-2.5 text-sm dark:border-slate-800 dark:bg-slate-950"
                >
                  {jobs.map((j) => (
                    <option key={j.id} value={j.id}>
                      {j.code} — {j.title}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <Label htmlFor="ats-first">First Name</Label>
                  <Input
                    id="ats-first"
                    required
                    value={candFirst}
                    onChange={(e) => setCandFirst(e.target.value)}
                  />
                </div>
                <div>
                  <Label htmlFor="ats-last">Last Name</Label>
                  <Input
                    id="ats-last"
                    required
                    value={candLast}
                    onChange={(e) => setCandLast(e.target.value)}
                  />
                </div>
              </div>
              <div>
                <Label htmlFor="ats-email">Email</Label>
                <Input
                  id="ats-email"
                  type="email"
                  required
                  value={candEmail}
                  onChange={(e) => setCandEmail(e.target.value)}
                />
              </div>
              <div>
                <Label htmlFor="ats-source">Source</Label>
                <Input
                  id="ats-source"
                  value={candSource}
                  onChange={(e) => setCandSource(e.target.value)}
                />
              </div>
              <div>
                <Label htmlFor="ats-cv-md">CV / Resume Markdown Summary</Label>
                <textarea
                  id="ats-cv-md"
                  rows={3}
                  value={candResumeMd}
                  onChange={(e) => setCandResumeMd(e.target.value)}
                  placeholder="# Candidate CV Summary..."
                  className="mt-1 w-full rounded-md border border-slate-200 bg-transparent p-2 text-xs dark:border-slate-800"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setShowAddModal(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={savingCandidate}>
                  {savingCandidate && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
                  Create Candidate
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Candidate Detail Modal */}
      {activeCandidate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div
            data-testid="candidate-detail-modal"
            className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-lg border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-950"
          >
            <div className="flex items-start justify-between border-b pb-3">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-lg font-bold">{activeCandidate.fullName}</h2>
                  <Badge>{activeCandidate.stage}</Badge>
                </div>
                <p className="font-mono text-xs text-slate-500">
                  {activeCandidate.email} · {activeCandidate.job.code} ({activeCandidate.job.title})
                </p>
              </div>
              <button type="button" onClick={() => setActiveCandidate(null)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>

            {/* Tabs */}
            <div className="mt-4 flex gap-2 border-b pb-2">
              <Button
                size="sm"
                variant={detailTab === 'interviews' ? 'default' : 'outline'}
                onClick={() => setDetailTab('interviews')}
              >
                <Calendar className="mr-1.5 h-3.5 w-3.5" />
                Interviews & Calendar ({activeCandidate.interviews.length})
              </Button>
              <Button
                size="sm"
                variant={detailTab === 'scorecards' ? 'default' : 'outline'}
                onClick={() => setDetailTab('scorecards')}
              >
                <Award className="mr-1.5 h-3.5 w-3.5" />
                Scorecards ({activeCandidate.scorecards.length})
              </Button>
              <Button
                size="sm"
                variant={detailTab === 'offers' ? 'default' : 'outline'}
                onClick={() => setDetailTab('offers')}
              >
                <DollarSign className="mr-1.5 h-3.5 w-3.5" />
                Offers & Approval ({activeCandidate.offers.length})
              </Button>
            </div>

            {detailTab === 'interviews' && (
              <div className="mt-4 space-y-4">
                <form
                  onSubmit={handleScheduleInterview}
                  className="grid grid-cols-1 gap-3 rounded-md border p-3 sm:grid-cols-2"
                >
                  <div className="sm:col-span-2">
                    <Label>Interview Title</Label>
                    <Input
                      value={intTitle}
                      onChange={(e) => setIntTitle(e.target.value)}
                      required
                    />
                  </div>
                  <div>
                    <Label>Start Time</Label>
                    <Input
                      type="datetime-local"
                      value={intStart}
                      onChange={(e) => setIntStart(e.target.value)}
                      required
                    />
                  </div>
                  <div>
                    <Label>End Time</Label>
                    <Input
                      type="datetime-local"
                      value={intEnd}
                      onChange={(e) => setIntEnd(e.target.value)}
                      required
                    />
                  </div>
                  <div>
                    <Label>Interviewer</Label>
                    <select
                      value={intInterviewerId}
                      onChange={(e) => setIntInterviewerId(e.target.value)}
                      className="h-9 w-full rounded-md border border-slate-200 bg-white px-2 text-xs dark:border-slate-800 dark:bg-slate-950"
                    >
                      <option value="">Current User (Default)</option>
                      {users.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.fullName} ({u.email})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex items-end justify-end">
                    <Button type="submit" size="sm" disabled={detailBusy}>
                      <Plus className="mr-1 h-3.5 w-3.5" />
                      Schedule & Sync Google Calendar
                    </Button>
                  </div>
                </form>

                <div className="space-y-2">
                  {activeCandidate.interviews.map((iv) => (
                    <div
                      key={iv.id}
                      className="flex items-center justify-between rounded border p-3 text-xs"
                    >
                      <div>
                        <div className="font-semibold">
                          Round {iv.round}: {iv.title}
                        </div>
                        <div className="text-slate-500">
                          Interviewer: {iv.interviewer.fullName} ·{' '}
                          {new Date(iv.scheduledStart).toLocaleString()}
                        </div>
                      </div>
                      <div className="text-right">
                        <Badge variant="outline" className="font-mono text-[10px]">
                          GCal: {iv.calendarSyncStatus}
                        </Badge>
                        {iv.meetingUrl && (
                          <div className="mt-1 font-mono text-[11px] text-blue-600">
                            {iv.meetingUrl}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {detailTab === 'scorecards' && (
              <div className="mt-4 space-y-4">
                <form
                  onSubmit={handleSubmitScorecard}
                  className="grid grid-cols-2 gap-3 rounded-md border p-3 sm:grid-cols-4"
                >
                  <div className="col-span-2 sm:col-span-4">
                    <Label>Interview Round</Label>
                    <select
                      value={scInterviewId}
                      onChange={(e) => setScInterviewId(e.target.value)}
                      className="mt-1 h-9 w-full rounded-md border border-slate-200 bg-white px-2 text-xs dark:border-slate-800 dark:bg-slate-950"
                    >
                      {activeCandidate.interviews.map((iv) => (
                        <option key={iv.id} value={iv.id}>
                          Round {iv.round}: {iv.title}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <Label>Technical (1-5)</Label>
                    <Input
                      type="number"
                      min={1}
                      max={5}
                      value={scTech}
                      onChange={(e) => setScTech(Number(e.target.value))}
                    />
                  </div>
                  <div>
                    <Label>Comm (1-5)</Label>
                    <Input
                      type="number"
                      min={1}
                      max={5}
                      value={scComm}
                      onChange={(e) => setScComm(Number(e.target.value))}
                    />
                  </div>
                  <div>
                    <Label>Problem (1-5)</Label>
                    <Input
                      type="number"
                      min={1}
                      max={5}
                      value={scProb}
                      onChange={(e) => setScProb(Number(e.target.value))}
                    />
                  </div>
                  <div>
                    <Label>Culture (1-5)</Label>
                    <Input
                      type="number"
                      min={1}
                      max={5}
                      value={scCult}
                      onChange={(e) => setScCult(Number(e.target.value))}
                    />
                  </div>
                  <div className="col-span-2">
                    <Label>Recommendation</Label>
                    <select
                      value={scRec}
                      onChange={(e) => setScRec(e.target.value)}
                      className="mt-1 h-9 w-full rounded-md border border-slate-200 bg-white px-2 text-xs dark:border-slate-800 dark:bg-slate-950"
                    >
                      <option value="STRONG_HIRE">STRONG_HIRE</option>
                      <option value="HIRE">HIRE</option>
                      <option value="NO_HIRE">NO_HIRE</option>
                      <option value="STRONG_NO_HIRE">STRONG_NO_HIRE</option>
                    </select>
                  </div>
                  <div className="col-span-2 flex items-end justify-end">
                    <Button type="submit" size="sm" disabled={detailBusy}>
                      Submit Scorecard
                    </Button>
                  </div>
                </form>

                <div className="space-y-2">
                  {activeCandidate.scorecards.map((sc) => (
                    <div key={sc.id} className="rounded border p-3 text-xs">
                      <div className="flex justify-between font-semibold">
                        <span>{sc.reviewer.fullName}</span>
                        <span>
                          Overall: {sc.overallScore} / 5 ({sc.recommendation})
                        </span>
                      </div>
                      {sc.feedback && <p className="mt-1 text-slate-500">{sc.feedback}</p>}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {detailTab === 'offers' && (
              <div className="mt-4 space-y-4">
                <form
                  onSubmit={handleCreateOffer}
                  className="grid grid-cols-1 gap-3 rounded-md border p-3 sm:grid-cols-3"
                >
                  <div className="sm:col-span-2">
                    <Label>Offer Title</Label>
                    <Input
                      value={offerTitle}
                      onChange={(e) => setOfferTitle(e.target.value)}
                      required
                    />
                  </div>
                  <div>
                    <Label>Start Date</Label>
                    <Input
                      type="date"
                      value={offerStart}
                      onChange={(e) => setOfferStart(e.target.value)}
                      required
                    />
                  </div>
                  <div>
                    <Label>Base Salary (USD)</Label>
                    <Input
                      type="number"
                      value={offerSalary}
                      onChange={(e) => setOfferSalary(Number(e.target.value))}
                      required
                    />
                  </div>
                  <div>
                    <Label>Signing Bonus (USD)</Label>
                    <Input
                      type="number"
                      value={offerBonus}
                      onChange={(e) => setOfferBonus(Number(e.target.value))}
                    />
                  </div>
                  <div>
                    <Label>Offered RBAC Role</Label>
                    <select
                      value={offerRoleName}
                      onChange={(e) => setOfferRoleName(e.target.value)}
                      className="mt-1 h-9 w-full rounded-md border border-slate-200 bg-white px-2 text-xs dark:border-slate-800 dark:bg-slate-950"
                    >
                      {roles.map((r) => (
                        <option key={r.name} value={r.name}>
                          {r.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <Label>Target Department</Label>
                    <select
                      value={offerDeptId}
                      onChange={(e) => setOfferDeptId(e.target.value)}
                      className="mt-1 h-9 w-full rounded-md border border-slate-200 bg-white px-2 text-xs dark:border-slate-800 dark:bg-slate-950"
                    >
                      <option value="">Default from Job Opening</option>
                      {departments.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.code} — {d.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex items-end justify-end">
                    <Button
                      type="submit"
                      size="sm"
                      disabled={detailBusy}
                      data-testid="submit-offer-approval-btn"
                    >
                      Submit Offer & Trigger Approval
                    </Button>
                  </div>
                </form>

                <div className="space-y-2">
                  {activeCandidate.offers.map((of) => (
                    <div
                      key={of.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded border p-3 text-xs"
                    >
                      <div>
                        <div className="font-semibold">
                          {of.title} — {of.currency} ${of.baseSalary.toLocaleString()}
                        </div>
                        <div className="text-slate-500">
                          Role: {of.offeredRole?.name ?? 'DEFAULT'} · Approval Step:{' '}
                          {of.approvalRequest
                            ? `${of.approvalRequest.currentStep}/${of.approvalRequest.totalSteps} (${of.approvalRequest.status})`
                            : of.status}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge>{of.status}</Badge>
                        {of.status === 'APPROVED' && (
                          <Link
                            href="/ws/people/onboarding"
                            className="inline-flex items-center gap-1 font-semibold text-emerald-600 hover:underline"
                          >
                            Go to Onboarding
                            <ExternalLink className="h-3 w-3" />
                          </Link>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
