'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  Award,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  DollarSign,
  ExternalLink,
  FileCheck,
  FileText,
  FolderArchive,
  Loader2,
  Mail,
  Phone,
  RefreshCw,
  ShieldCheck,
  Star,
  UserCheck,
  Video,
  X,
} from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { apiFetch } from '@/lib/api-client';
import {
  AtsCandidateDetail,
  CalendarSyncStatus,
  CandidateStage,
  DirectoryUser,
  HireRecommendation,
  OfferStatus,
  OnboardCandidateResponse,
  PIPELINE_STAGES,
  RbacRoleItem,
} from './types';

type DrawerTab = 'interviews' | 'scorecards' | 'offers' | 'onboard';

interface CandidateDetailDrawerProps {
  candidateId: string | null;
  onClose: () => void;
  onUpdated: () => void;
  canWrite: boolean;
  canOnboard: boolean;
  directoryUsers: DirectoryUser[];
  roles: RbacRoleItem[];
}

function getDefaultInterviewWindow() {
  const start = new Date(Date.now() + 24 * 60 * 60 * 1000);
  start.setMinutes(0, 0, 0);
  const end = new Date(start.getTime() + 60 * 60 * 1000);
  return {
    startLocal: start.toISOString().slice(0, 16),
    endLocal: end.toISOString().slice(0, 16),
  };
}

function getDefaultOfferStartDate() {
  const d = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);
  return d.toISOString().slice(0, 10);
}

function renderCalendarBadge(status: CalendarSyncStatus) {
  switch (status) {
    case 'SYNCED':
      return <Badge variant="success">SYNCED (Google Calendar)</Badge>;
    case 'MOCK_SYNCED':
      return <Badge variant="warning">MOCK_SYNCED (Fallback)</Badge>;
    case 'FAILED':
      return <Badge variant="destructive">SYNC FAILED</Badge>;
    default:
      return <Badge variant="secondary">{status}</Badge>;
  }
}

function renderOfferStatusBadge(status: OfferStatus) {
  switch (status) {
    case 'APPROVED':
    case 'ACCEPTED':
      return <Badge variant="success">{status}</Badge>;
    case 'PENDING_APPROVAL':
      return <Badge variant="warning">PENDING_APPROVAL</Badge>;
    case 'REJECTED':
    case 'DECLINED':
      return <Badge variant="destructive">{status}</Badge>;
    default:
      return <Badge variant="outline">{status}</Badge>;
  }
}

function renderRecommendationBadge(rec: HireRecommendation) {
  switch (rec) {
    case 'STRONG_HIRE':
      return <Badge variant="success">STRONG HIRE</Badge>;
    case 'HIRE':
      return <Badge variant="default">HIRE</Badge>;
    case 'NO_HIRE':
      return <Badge variant="warning">NO HIRE</Badge>;
    case 'STRONG_NO_HIRE':
      return <Badge variant="destructive">STRONG NO HIRE</Badge>;
  }
}

function ScoreButtons({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (n: number) => void;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="font-medium">{label}</span>
        <span className="font-mono font-semibold text-primary">{value} / 5</span>
      </div>
      <div className="grid grid-cols-5 gap-1.5">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => onChange(n)}
            className={`h-8 rounded-md border text-xs font-semibold transition-all ${
              value >= n
                ? 'border-primary bg-primary text-primary-foreground shadow-sm'
                : 'border-input bg-background text-muted-foreground hover:bg-accent'
            }`}
          >
            {n}
          </button>
        ))}
      </div>
    </div>
  );
}

export function CandidateDetailDrawer({
  candidateId,
  onClose,
  onUpdated,
  canWrite,
  canOnboard,
  directoryUsers,
  roles,
}: CandidateDetailDrawerProps) {
  const [candidate, setCandidate] = useState<AtsCandidateDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<DrawerTab>('interviews');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null,
  );

  // Interview form state
  const defaultWindow = getDefaultInterviewWindow();
  const [intTitle, setIntTitle] = useState('Technical Security & Architecture Interview');
  const [intInterviewerId, setIntInterviewerId] = useState('');
  const [intStart, setIntStart] = useState(defaultWindow.startLocal);
  const [intEnd, setIntEnd] = useState(defaultWindow.endLocal);
  const [intTimezone, setIntTimezone] = useState('UTC');
  const [intNotes, setIntNotes] = useState('');
  const [submittingInterview, setSubmittingInterview] = useState(false);

  // Scorecard form state
  const [selectedInterviewId, setSelectedInterviewId] = useState('');
  const [techScore, setTechScore] = useState(4);
  const [commScore, setCommScore] = useState(4);
  const [probScore, setProbScore] = useState(4);
  const [cultScore, setCultScore] = useState(4);
  const [recommendation, setRecommendation] = useState<HireRecommendation>('HIRE');
  const [strengths, setStrengths] = useState('');
  const [concerns, setConcerns] = useState('');
  const [scFeedback, setScFeedback] = useState('');
  const [submittingScorecard, setSubmittingScorecard] = useState(false);

  // Offer form state
  const [offerTitle, setOfferTitle] = useState('');
  const [baseSalary, setBaseSalary] = useState('165000');
  const [currency, setCurrency] = useState('USD');
  const [signingBonus, setSigningBonus] = useState('10000');
  const [equity, setEquity] = useState('0.10% RSU (4yr vest)');
  const [offerStartDate, setOfferStartDate] = useState(getDefaultOfferStartDate());
  const [offeredRoleName, setOfferedRoleName] = useState('DEVELOPER');
  const [offerTerms, setOfferTerms] = useState(
    'Full-time employment subject to confidentiality, acceptable use, and IP assignment NDA.',
  );
  const [submittingOffer, setSubmittingOffer] = useState(false);

  // Onboard form state
  const [targetRoleName, setTargetRoleName] = useState('DEVELOPER');
  const [tempPassword, setTempPassword] = useState('WelcomeSecOps123!');
  const [submittingOnboard, setSubmittingOnboard] = useState(false);
  const [onboardResult, setOnboardResult] = useState<OnboardCandidateResponse | null>(null);

  const loadCandidateDetail = useCallback(async (id: string) => {
    setLoading(true);
    try {
      const data = await apiFetch<AtsCandidateDetail>(`/ats/candidates/${id}`);
      setCandidate(data);
      setOfferTitle((prev) => prev || data.job?.title || 'Security Engineer');
      if (data.interviews.length > 0) {
        setSelectedInterviewId((prev) =>
          prev && data.interviews.some((i) => i.id === prev) ? prev : data.interviews[0].id,
        );
      } else {
        setSelectedInterviewId('');
      }
      const approvedOffer = data.offers.find(
        (o) => o.status === 'APPROVED' || o.status === 'ACCEPTED',
      );
      if (approvedOffer?.offeredRole?.name) {
        setTargetRoleName(approvedOffer.offeredRole.name);
      }
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Failed to load candidate profile' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (candidateId) {
      setFeedback(null);
      setOnboardResult(null);
      setOfferTitle('');
      void loadCandidateDetail(candidateId);
    } else {
      setCandidate(null);
    }
  }, [candidateId, loadCandidateDetail]);

  if (!candidateId) return null;

  const availableRoleNames =
    roles.length > 0
      ? roles.map((r) => ({ name: r.name, label: `${r.name} — ${r.displayName}` }))
      : [
          { name: 'DEVELOPER', label: 'DEVELOPER — Software Developer' },
          { name: 'PENTESTER', label: 'PENTESTER — Penetration Tester' },
          { name: 'SECURITY_LEAD', label: 'SECURITY_LEAD — Security Operations Lead' },
          { name: 'HR', label: 'HR — HR & Talent Specialist' },
          { name: 'ADMIN', label: 'ADMIN — System Administrator' },
        ];

  const handleStageChange = async (nextStage: CandidateStage) => {
    if (!candidate || !canWrite) return;
    setFeedback(null);
    try {
      await apiFetch(`/ats/candidates/${candidate.id}/stage`, {
        method: 'PATCH',
        body: JSON.stringify({ stage: nextStage }),
      });
      await loadCandidateDetail(candidate.id);
      onUpdated();
      setFeedback({ type: 'success', message: `Moved candidate to ${nextStage}.` });
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Failed to move stage' });
    }
  };

  const handleScheduleInterview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!candidate) return;
    setSubmittingInterview(true);
    setFeedback(null);
    try {
      const payload: Record<string, any> = {
        title: intTitle.trim(),
        scheduledStart: new Date(intStart).toISOString(),
        scheduledEnd: new Date(intEnd).toISOString(),
        timezone: intTimezone || 'UTC',
        notes: intNotes.trim() || undefined,
      };
      if (intInterviewerId) {
        payload.interviewerId = intInterviewerId;
      }

      const created = await apiFetch<any>(`/ats/candidates/${candidate.id}/interviews`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      setIntNotes('');
      await loadCandidateDetail(candidate.id);
      onUpdated();
      setSelectedInterviewId(created.id);
      setFeedback({
        type: 'success',
        message: `Interview scheduled (${created.calendarSyncStatus}) — Meeting link ready.`,
      });
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Failed to schedule interview' });
    } finally {
      setSubmittingInterview(false);
    }
  };

  const handleSubmitScorecard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!candidate || !selectedInterviewId) {
      setFeedback({ type: 'error', message: 'Schedule and select an interview first.' });
      return;
    }

    setSubmittingScorecard(true);
    setFeedback(null);
    try {
      await apiFetch(`/ats/interviews/${selectedInterviewId}/scorecards`, {
        method: 'POST',
        body: JSON.stringify({
          technicalScore: techScore,
          communicationScore: commScore,
          problemSolvingScore: probScore,
          cultureFitScore: cultScore,
          recommendation,
          strengths: strengths.trim() || undefined,
          concerns: concerns.trim() || undefined,
          feedback: scFeedback.trim() || undefined,
        }),
      });
      setStrengths('');
      setConcerns('');
      setScFeedback('');
      await loadCandidateDetail(candidate.id);
      onUpdated();
      setFeedback({ type: 'success', message: 'Scorecard submitted and averaged.' });
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Failed to submit scorecard' });
    } finally {
      setSubmittingScorecard(false);
    }
  };

  const handleCreateOffer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!candidate) return;
    setSubmittingOffer(true);
    setFeedback(null);
    try {
      const payload: Record<string, any> = {
        title: offerTitle.trim() || candidate.job.title,
        baseSalary: Number(baseSalary),
        currency: currency.trim() || 'USD',
        startDate: new Date(offerStartDate).toISOString(),
        offeredRoleName: offeredRoleName || undefined,
        terms: offerTerms.trim() || undefined,
      };
      if (signingBonus.trim() !== '') payload.signingBonus = Number(signingBonus);
      if (equity.trim() !== '') payload.equity = equity.trim();

      await apiFetch(`/ats/candidates/${candidate.id}/offers`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      await loadCandidateDetail(candidate.id);
      onUpdated();
      setFeedback({
        type: 'success',
        message:
          'Offer created and submitted to the Polymorphic Approval Engine (HR -> ADMIN workflow)!',
      });
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Failed to create offer' });
    } finally {
      setSubmittingOffer(false);
    }
  };

  const handleOnboardCandidate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!candidate) return;
    setSubmittingOnboard(true);
    setFeedback(null);
    try {
      const res = await apiFetch<OnboardCandidateResponse>(
        `/ats/candidates/${candidate.id}/onboard`,
        {
          method: 'POST',
          body: JSON.stringify({
            roleName: targetRoleName,
            temporaryPassword: tempPassword.trim() || undefined,
          }),
        },
      );
      setOnboardResult(res);
      await loadCandidateDetail(candidate.id);
      onUpdated();
      setFeedback({
        type: 'success',
        message: `Onboarded ${res.user.fullName}! Internal IAM account created and CV + NDA archived to DMS.`,
      });
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Onboarding failed' });
    } finally {
      setSubmittingOnboard(false);
    }
  };

  const approvedOrAcceptedOffer = candidate?.offers.find(
    (o) => o.status === 'APPROVED' || o.status === 'ACCEPTED',
  );
  const latestOffer = candidate?.offers[0] ?? null;
  const livePreviewOverall = ((techScore + commScore + probScore + cultScore) / 4).toFixed(2);

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-sm">
      <div className="flex h-full w-full max-w-3xl flex-col overflow-hidden border-l bg-background shadow-2xl">
        {/* Drawer Header */}
        <div className="flex items-start justify-between gap-4 border-b bg-card px-6 py-4">
          {loading && !candidate ? (
            <div className="flex items-center gap-2 py-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Loading candidate profile...
            </div>
          ) : candidate ? (
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-xl font-bold tracking-tight">{candidate.fullName}</h2>
                <Badge variant="outline">{candidate.job?.code}</Badge>
                {candidate.onboardedUserId && (
                  <Badge variant="success" className="gap-1">
                    <UserCheck className="h-3 w-3" />
                    Onboarded Employee
                  </Badge>
                )}
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1">
                  <Mail className="h-3.5 w-3.5" />
                  {candidate.email}
                </span>
                {candidate.phone && (
                  <span className="inline-flex items-center gap-1">
                    <Phone className="h-3.5 w-3.5" />
                    {candidate.phone}
                  </span>
                )}
                <span>Role: {candidate.job?.title}</span>
              </div>

              {/* Stage Selector + File Download Links */}
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <select
                  value={candidate.stage}
                  disabled={!canWrite}
                  onChange={(e) => void handleStageChange(e.target.value as CandidateStage)}
                  className="h-8 rounded-md border border-input bg-background px-2.5 text-xs font-semibold shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                >
                  {PIPELINE_STAGES.map((s) => (
                    <option key={s.key} value={s.key}>
                      Stage: {s.label}
                    </option>
                  ))}
                </select>

                {candidate.resumeDownloadUrl && (
                  <a
                    href={candidate.resumeDownloadUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex h-8 items-center gap-1.5 rounded-md border bg-background px-2.5 text-xs font-medium hover:bg-accent"
                  >
                    <FileText className="h-3.5 w-3.5 text-primary" />
                    Download CV
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}

                {candidate.ndaDownloadUrl && (
                  <a
                    href={candidate.ndaDownloadUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex h-8 items-center gap-1.5 rounded-md border bg-background px-2.5 text-xs font-medium hover:bg-accent"
                  >
                    <FileCheck className="h-3.5 w-3.5 text-emerald-600" />
                    Download NDA
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
            </div>
          ) : (
            <div className="text-sm text-muted-foreground">Candidate not found</div>
          )}

          <div className="flex items-center gap-1.5">
            {candidate && (
              <Button
                variant="outline"
                size="icon"
                title="Refresh candidate status"
                onClick={() => void loadCandidateDetail(candidate.id)}
                disabled={loading}
              >
                <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
              </Button>
            )}
            <Button variant="ghost" size="icon" onClick={onClose}>
              <X className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="grid grid-cols-4 border-b bg-muted/40 px-4 pt-2">
          <button
            type="button"
            onClick={() => setActiveTab('interviews')}
            className={`flex items-center justify-center gap-1.5 border-b-2 px-2 py-2.5 text-xs font-semibold transition-colors ${
              activeTab === 'interviews'
                ? 'border-primary text-primary'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            }`}
          >
            <Calendar className="h-3.5 w-3.5" />
            Interviews ({candidate?.interviews.length ?? 0})
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('scorecards')}
            className={`flex items-center justify-center gap-1.5 border-b-2 px-2 py-2.5 text-xs font-semibold transition-colors ${
              activeTab === 'scorecards'
                ? 'border-primary text-primary'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            }`}
          >
            <ClipboardCheck className="h-3.5 w-3.5" />
            Scorecards ({candidate?.scorecards.length ?? 0})
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('offers')}
            className={`flex items-center justify-center gap-1.5 border-b-2 px-2 py-2.5 text-xs font-semibold transition-colors ${
              activeTab === 'offers'
                ? 'border-primary text-primary'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            }`}
          >
            <DollarSign className="h-3.5 w-3.5" />
            Offers ({candidate?.offers.length ?? 0})
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('onboard')}
            className={`flex items-center justify-center gap-1.5 border-b-2 px-2 py-2.5 text-xs font-semibold transition-colors ${
              activeTab === 'onboard'
                ? 'border-primary text-primary'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            }`}
          >
            <UserCheck className="h-3.5 w-3.5" />
            Onboard Hire
          </button>
        </div>

        {/* Body Content */}
        <div className="flex-1 space-y-5 overflow-y-auto p-6">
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

          {candidate && activeTab === 'interviews' && (
            <div className="space-y-6">
              {/* Schedule Interview Form */}
              {canWrite && (
                <form
                  onSubmit={handleScheduleInterview}
                  className="space-y-4 rounded-xl border bg-card p-4 shadow-sm"
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-sm font-semibold">
                        Schedule Interview & Google Calendar Sync
                      </h3>
                      <p className="text-xs text-muted-foreground">
                        Automatically syncs via Google Calendar OAuth or deterministic{' '}
                        <code className="rounded bg-muted px-1">MOCK_SYNCED</code> fallback.
                      </p>
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="int-title">Interview Round Title *</Label>
                      <Input
                        id="int-title"
                        value={intTitle}
                        onChange={(e) => setIntTitle(e.target.value)}
                        required
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="int-interviewer">Interviewer</Label>
                      <select
                        id="int-interviewer"
                        value={intInterviewerId}
                        onChange={(e) => setIntInterviewerId(e.target.value)}
                        className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm"
                      >
                        <option value="">Current Signed-In User (Default)</option>
                        {directoryUsers.map((u) => (
                          <option key={u.id} value={u.id}>
                            {u.fullName} ({u.email})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-3">
                    <div className="space-y-1.5">
                      <Label htmlFor="int-start">Start Time *</Label>
                      <Input
                        id="int-start"
                        type="datetime-local"
                        value={intStart}
                        onChange={(e) => setIntStart(e.target.value)}
                        required
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="int-end">End Time *</Label>
                      <Input
                        id="int-end"
                        type="datetime-local"
                        value={intEnd}
                        onChange={(e) => setIntEnd(e.target.value)}
                        required
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="int-tz">Timezone</Label>
                      <Input
                        id="int-tz"
                        value={intTimezone}
                        onChange={(e) => setIntTimezone(e.target.value)}
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="int-notes">Agenda / Focus Areas</Label>
                    <Input
                      id="int-notes"
                      value={intNotes}
                      onChange={(e) => setIntNotes(e.target.value)}
                      placeholder="Threat modeling exercise, secure code review, IAM design..."
                    />
                  </div>

                  <div className="flex justify-end">
                    <Button type="submit" size="sm" disabled={submittingInterview}>
                      {submittingInterview && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                      <Calendar className="h-3.5 w-3.5" />
                      Schedule & Sync Calendar
                    </Button>
                  </div>
                </form>
              )}

              {/* Scheduled Interviews List */}
              <div className="space-y-3">
                <h3 className="text-sm font-semibold">Scheduled & Completed Interviews</h3>
                {candidate.interviews.length === 0 ? (
                  <div className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
                    No interviews scheduled yet for {candidate.fullName}.
                  </div>
                ) : (
                  candidate.interviews.map((iv) => (
                    <div
                      key={iv.id}
                      className="space-y-2.5 rounded-xl border bg-card p-4 shadow-sm"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <Badge variant="outline">Round {iv.round}</Badge>
                            <span className="text-sm font-semibold">{iv.title}</span>
                            <Badge
                              variant={iv.status === 'COMPLETED' ? 'success' : 'secondary'}
                            >
                              {iv.status}
                            </Badge>
                          </div>
                          <p className="mt-1 text-xs text-muted-foreground">
                            Interviewer: <span className="font-medium">{iv.interviewer.fullName}</span> (
                            {iv.interviewer.email})
                          </p>
                          <p className="text-xs text-muted-foreground">
                            Window: {new Date(iv.scheduledStart).toLocaleString()} →{' '}
                            {new Date(iv.scheduledEnd).toLocaleString()} ({iv.timezone})
                          </p>
                        </div>

                        <div className="flex flex-col items-end gap-1.5">
                          {renderCalendarBadge(iv.calendarSyncStatus)}
                          {iv.googleEventId && (
                            <span className="font-mono text-[10px] text-muted-foreground">
                              {iv.googleEventId}
                            </span>
                          )}
                        </div>
                      </div>

                      {iv.notes && (
                        <p className="rounded bg-muted/50 px-3 py-1.5 text-xs text-muted-foreground">
                          {iv.notes}
                        </p>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-2.5">
                        {iv.meetingUrl ? (
                          <a
                            href={iv.meetingUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline"
                          >
                            <Video className="h-3.5 w-3.5" />
                            {iv.meetingUrl}
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        ) : (
                          <span className="text-xs text-muted-foreground">No meeting URL</span>
                        )}

                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setSelectedInterviewId(iv.id);
                            setActiveTab('scorecards');
                          }}
                        >
                          <ClipboardCheck className="h-3.5 w-3.5" />
                          Fill Scorecard
                        </Button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {candidate && activeTab === 'scorecards' && (
            <div className="space-y-6">
              {/* Average Score Summary Banner */}
              <div className="grid grid-cols-2 gap-3 rounded-xl border bg-card p-4 shadow-sm sm:grid-cols-5">
                <div className="col-span-2 sm:col-span-1">
                  <p className="text-[11px] font-medium uppercase text-muted-foreground">
                    Overall Avg
                  </p>
                  <p className="mt-1 flex items-center gap-1 text-2xl font-bold text-primary">
                    <Star className="h-5 w-5 fill-amber-400 text-amber-500" />
                    {candidate.scorecardSummary.averageOverall !== null
                      ? candidate.scorecardSummary.averageOverall.toFixed(2)
                      : '—'}
                  </p>
                  <p className="text-[10px] text-muted-foreground">
                    {candidate.scorecardSummary.count} review(s)
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-muted-foreground">Technical</p>
                  <p className="mt-1 font-mono text-base font-semibold">
                    {candidate.scorecardSummary.averageTechnical ?? '—'} / 5
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-muted-foreground">Communication</p>
                  <p className="mt-1 font-mono text-base font-semibold">
                    {candidate.scorecardSummary.averageCommunication ?? '—'} / 5
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-muted-foreground">Problem Solving</p>
                  <p className="mt-1 font-mono text-base font-semibold">
                    {candidate.scorecardSummary.averageProblemSolving ?? '—'} / 5
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-muted-foreground">Culture Fit</p>
                  <p className="mt-1 font-mono text-base font-semibold">
                    {candidate.scorecardSummary.averageCultureFit ?? '—'} / 5
                  </p>
                </div>
              </div>

              {/* Interactive 1-5 Scorecard Form */}
              {canWrite && (
                <form
                  onSubmit={handleSubmitScorecard}
                  className="space-y-4 rounded-xl border bg-card p-4 shadow-sm"
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-sm font-semibold">Submit 1–5 Structured Rubric</h3>
                      <p className="text-xs text-muted-foreground">
                        Live overall score:{' '}
                        <span className="font-mono font-semibold text-primary">
                          {livePreviewOverall} / 5.00
                        </span>
                      </p>
                    </div>
                    <Award className="h-4 w-4 text-primary" />
                  </div>

                  {candidate.interviews.length === 0 ? (
                    <Alert variant="warning">
                      <AlertDescription className="flex items-center justify-between gap-2">
                        <span>Schedule an interview round first before submitting a scorecard.</span>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => setActiveTab('interviews')}
                        >
                          Go to Interviews
                        </Button>
                      </AlertDescription>
                    </Alert>
                  ) : (
                    <>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <div className="space-y-1.5">
                          <Label htmlFor="sc-interview">Target Interview Round *</Label>
                          <select
                            id="sc-interview"
                            value={selectedInterviewId}
                            onChange={(e) => setSelectedInterviewId(e.target.value)}
                            required
                            className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm"
                          >
                            {candidate.interviews.map((iv) => (
                              <option key={iv.id} value={iv.id}>
                                Round {iv.round}: {iv.title}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="space-y-1.5">
                          <Label htmlFor="sc-rec">Hire Recommendation *</Label>
                          <select
                            id="sc-rec"
                            value={recommendation}
                            onChange={(e) =>
                              setRecommendation(e.target.value as HireRecommendation)
                            }
                            className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm"
                          >
                            <option value="STRONG_HIRE">STRONG_HIRE</option>
                            <option value="HIRE">HIRE</option>
                            <option value="NO_HIRE">NO_HIRE</option>
                            <option value="STRONG_NO_HIRE">STRONG_NO_HIRE</option>
                          </select>
                        </div>
                      </div>

                      <div className="grid gap-4 sm:grid-cols-2">
                        <ScoreButtons
                          label="Technical Mastery"
                          value={techScore}
                          onChange={setTechScore}
                        />
                        <ScoreButtons
                          label="Communication"
                          value={commScore}
                          onChange={setCommScore}
                        />
                        <ScoreButtons
                          label="Problem Solving"
                          value={probScore}
                          onChange={setProbScore}
                        />
                        <ScoreButtons
                          label="Culture & Security Mindset"
                          value={cultScore}
                          onChange={setCultScore}
                        />
                      </div>

                      <div className="grid gap-3 sm:grid-cols-2">
                        <div className="space-y-1.5">
                          <Label htmlFor="sc-strengths">Key Strengths</Label>
                          <Input
                            id="sc-strengths"
                            value={strengths}
                            onChange={(e) => setStrengths(e.target.value)}
                            placeholder="Strong systems design, clear threat analysis..."
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label htmlFor="sc-concerns">Areas of Concern</Label>
                          <Input
                            id="sc-concerns"
                            value={concerns}
                            onChange={(e) => setConcerns(e.target.value)}
                            placeholder="Any gaps or onboarding ramp-up notes..."
                          />
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="sc-feedback">Detailed Evaluation Notes</Label>
                        <textarea
                          id="sc-feedback"
                          rows={2}
                          value={scFeedback}
                          onChange={(e) => setScFeedback(e.target.value)}
                          placeholder="Summary recommendation for the hiring committee..."
                          className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm"
                        />
                      </div>

                      <div className="flex justify-end">
                        <Button type="submit" size="sm" disabled={submittingScorecard}>
                          {submittingScorecard && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                          Submit Scorecard
                        </Button>
                      </div>
                    </>
                  )}
                </form>
              )}

              {/* Scorecards History */}
              <div className="space-y-3">
                <h3 className="text-sm font-semibold">Submitted Scorecards</h3>
                {candidate.scorecards.length === 0 ? (
                  <div className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
                    No scorecards submitted yet.
                  </div>
                ) : (
                  candidate.scorecards.map((sc) => (
                    <div
                      key={sc.id}
                      className="space-y-2.5 rounded-xl border bg-card p-4 shadow-sm"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-sm font-semibold">
                            {sc.reviewer.fullName}{' '}
                            <span className="text-xs font-normal text-muted-foreground">
                              ({sc.interview?.title || 'Interview'})
                            </span>
                          </p>
                          <p className="text-[11px] text-muted-foreground">
                            Submitted {new Date(sc.submittedAt).toLocaleString()}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="rounded-md bg-primary/10 px-2 py-0.5 font-mono text-xs font-bold text-primary">
                            {sc.overallScore.toFixed(2)} / 5
                          </span>
                          {renderRecommendationBadge(sc.recommendation)}
                        </div>
                      </div>

                      <div className="grid grid-cols-4 gap-2 rounded-lg bg-muted/40 p-2 text-center text-xs">
                        <div>
                          <span className="block text-[10px] text-muted-foreground">Tech</span>
                          <span className="font-mono font-semibold">{sc.technicalScore}/5</span>
                        </div>
                        <div>
                          <span className="block text-[10px] text-muted-foreground">Comm</span>
                          <span className="font-mono font-semibold">{sc.communicationScore}/5</span>
                        </div>
                        <div>
                          <span className="block text-[10px] text-muted-foreground">Problem</span>
                          <span className="font-mono font-semibold">
                            {sc.problemSolvingScore}/5
                          </span>
                        </div>
                        <div>
                          <span className="block text-[10px] text-muted-foreground">Culture</span>
                          <span className="font-mono font-semibold">{sc.cultureFitScore}/5</span>
                        </div>
                      </div>

                      {(sc.strengths || sc.concerns || sc.feedback) && (
                        <div className="space-y-1 text-xs text-muted-foreground">
                          {sc.strengths && (
                            <p>
                              <strong className="text-foreground">Strengths:</strong> {sc.strengths}
                            </p>
                          )}
                          {sc.concerns && (
                            <p>
                              <strong className="text-foreground">Concerns:</strong> {sc.concerns}
                            </p>
                          )}
                          {sc.feedback && (
                            <p>
                              <strong className="text-foreground">Notes:</strong> {sc.feedback}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {candidate && activeTab === 'offers' && (
            <div className="space-y-6">
              {/* Create Offer -> Polymorphic Approval Engine Trigger */}
              {canWrite && !candidate.onboardedUserId && (
                <form
                  onSubmit={handleCreateOffer}
                  className="space-y-4 rounded-xl border bg-card p-4 shadow-sm"
                >
                  <div>
                    <h3 className="text-sm font-semibold">
                      Create Compensation Offer (Polymorphic Approval Trigger)
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      Submitting an offer automatically creates an{' '}
                      <code className="rounded bg-muted px-1">OFFER</code> request in the
                      Polymorphic Approval Engine (Step 1: HR → Step 2: ADMIN).
                    </p>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="offer-title">Offered Position Title *</Label>
                      <Input
                        id="offer-title"
                        value={offerTitle}
                        onChange={(e) => setOfferTitle(e.target.value)}
                        required
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="offer-role">Target Internal RBAC Role</Label>
                      <select
                        id="offer-role"
                        value={offeredRoleName}
                        onChange={(e) => setOfferedRoleName(e.target.value)}
                        className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm"
                      >
                        {availableRoleNames.map((r) => (
                          <option key={r.name} value={r.name}>
                            {r.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-4">
                    <div className="space-y-1.5">
                      <Label htmlFor="offer-salary">Base Salary *</Label>
                      <Input
                        id="offer-salary"
                        type="number"
                        min={0}
                        value={baseSalary}
                        onChange={(e) => setBaseSalary(e.target.value)}
                        required
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="offer-curr">Currency</Label>
                      <Input
                        id="offer-curr"
                        value={currency}
                        onChange={(e) => setCurrency(e.target.value)}
                        maxLength={6}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="offer-bonus">Signing Bonus</Label>
                      <Input
                        id="offer-bonus"
                        type="number"
                        min={0}
                        value={signingBonus}
                        onChange={(e) => setSigningBonus(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="offer-start">Start Date *</Label>
                      <Input
                        id="offer-start"
                        type="date"
                        value={offerStartDate}
                        onChange={(e) => setOfferStartDate(e.target.value)}
                        required
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="offer-equity">Equity Package</Label>
                    <Input
                      id="offer-equity"
                      value={equity}
                      onChange={(e) => setEquity(e.target.value)}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="offer-terms">Offer & NDA Terms</Label>
                    <textarea
                      id="offer-terms"
                      rows={2}
                      value={offerTerms}
                      onChange={(e) => setOfferTerms(e.target.value)}
                      className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm"
                    />
                  </div>

                  <div className="flex justify-end">
                    <Button type="submit" size="sm" disabled={submittingOffer}>
                      {submittingOffer && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                      Submit Offer for Approval
                    </Button>
                  </div>
                </form>
              )}

              {/* Offer History & Live Approval Engine Status */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold">Offers & Approval Workflow Trail</h3>
                  <Link
                    href="/approvals"
                    className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                  >
                    Open Approval Inbox
                    <ExternalLink className="h-3 w-3" />
                  </Link>
                </div>

                {candidate.offers.length === 0 ? (
                  <div className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
                    No offers created yet for {candidate.fullName}.
                  </div>
                ) : (
                  candidate.offers.map((offer) => (
                    <div
                      key={offer.id}
                      className="space-y-3 rounded-xl border bg-card p-4 shadow-sm"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-semibold">{offer.title}</span>
                            {offer.offeredRole && (
                              <Badge variant="outline">Role: {offer.offeredRole.name}</Badge>
                            )}
                          </div>
                          <p className="mt-0.5 font-mono text-xs text-foreground">
                            {offer.currency} {offer.baseSalary.toLocaleString()} base
                            {offer.signingBonus
                              ? ` + ${offer.currency} ${offer.signingBonus.toLocaleString()} bonus`
                              : ''}
                            {offer.equity ? ` • ${offer.equity}` : ''}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            Target Start Date: {new Date(offer.startDate).toLocaleDateString()}
                          </p>
                        </div>

                        <div className="flex flex-col items-end gap-1">
                          {renderOfferStatusBadge(offer.status)}
                          {offer.approvalRequest && (
                            <span className="text-[11px] text-muted-foreground">
                              Workflow Step {offer.approvalRequest.currentStep} of{' '}
                              {offer.approvalRequest.totalSteps} ({offer.approvalRequest.status})
                            </span>
                          )}
                        </div>
                      </div>

                      {offer.approvalRequest?.logs && offer.approvalRequest.logs.length > 0 && (
                        <div className="space-y-1.5 rounded-lg bg-muted/40 p-3">
                          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                            Approval Engine Audit Logs
                          </p>
                          {offer.approvalRequest.logs.map((log) => (
                            <div
                              key={log.id}
                              className="flex flex-wrap items-center justify-between gap-2 text-xs"
                            >
                              <span>
                                <Badge variant="secondary" className="mr-1.5 text-[10px]">
                                  Step {log.step} • {log.action}
                                </Badge>
                                <span className="font-medium">
                                  {log.actor?.fullName || 'System'}
                                </span>
                                {log.comment ? ` — "${log.comment}"` : ''}
                              </span>
                              <span className="text-[10px] text-muted-foreground">
                                {new Date(log.createdAt).toLocaleString()}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}

                      {offer.status === 'APPROVED' && !candidate.onboardedUserId && (
                        <div className="flex items-center justify-between rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-800 dark:text-emerald-200">
                          <span className="font-medium">
                            Offer is fully APPROVED! Ready to provision internal IAM User & DMS
                            onboarding archive.
                          </span>
                          <Button
                            size="sm"
                            onClick={() => setActiveTab('onboard')}
                            className="shrink-0"
                          >
                            Proceed to Onboard →
                          </Button>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {candidate && activeTab === 'onboard' && (
            <div className="space-y-6">
              <div className="rounded-xl border bg-card p-5 shadow-sm space-y-4">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <ShieldCheck className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-semibold">
                      Onboard Hired Candidate (IAM + RBAC + DMS Cross-Module Trigger)
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      Atomically creates an internal <code className="rounded bg-muted px-1">User</code>{' '}
                      account, assigns the selected RBAC <code className="rounded bg-muted px-1">Role</code>,
                      transitions candidate to <code className="rounded bg-muted px-1">HIRED</code>, and
                      archives official <code className="rounded bg-muted px-1">v1.0</code> CV & Signed
                      Offer/NDA documents into <code className="rounded bg-muted px-1">/hr-onboarding</code>{' '}
                      in DMS with per-document ACLs.
                    </p>
                  </div>
                </div>

                <Separator />

                {/* Pre-flight status indicators */}
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-lg border p-3">
                    <p className="text-xs text-muted-foreground">Offer Approval Gate</p>
                    <div className="mt-1 flex items-center gap-2">
                      {approvedOrAcceptedOffer ? (
                        <>
                          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                          <span className="text-sm font-semibold text-emerald-700 dark:text-emerald-300">
                            Offer {approvedOrAcceptedOffer.status}
                          </span>
                        </>
                      ) : (
                        <>
                          <AlertCircle className="h-4 w-4 text-amber-600" />
                          <span className="text-sm font-medium text-amber-700 dark:text-amber-300">
                            {latestOffer
                              ? `Current Offer: ${latestOffer.status} (Requires APPROVED)`
                              : 'No Offer Created Yet'}
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="rounded-lg border p-3">
                    <p className="text-xs text-muted-foreground">IAM Provisioning Status</p>
                    <div className="mt-1 flex items-center gap-2">
                      {candidate.onboardedUserId ? (
                        <>
                          <UserCheck className="h-4 w-4 text-emerald-600" />
                          <span className="text-sm font-semibold text-emerald-700 dark:text-emerald-300">
                            Provisioned ({candidate.onboardedUser?.email || candidate.email})
                          </span>
                        </>
                      ) : (
                        <span className="text-sm font-medium text-muted-foreground">
                          Pending Onboarding Execution
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Onboarding Action Form */}
                {!candidate.onboardedUserId && (
                  <form onSubmit={handleOnboardCandidate} className="space-y-4 pt-2">
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label htmlFor="onboard-role">Target RBAC Role *</Label>
                        <select
                          id="onboard-role"
                          value={targetRoleName}
                          onChange={(e) => setTargetRoleName(e.target.value)}
                          className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm"
                        >
                          {availableRoleNames.map((r) => (
                            <option key={r.name} value={r.name}>
                              {r.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="onboard-pass">Initial Temporary Password</Label>
                        <Input
                          id="onboard-pass"
                          value={tempPassword}
                          onChange={(e) => setTempPassword(e.target.value)}
                          minLength={8}
                        />
                      </div>
                    </div>

                    {!approvedOrAcceptedOffer && (
                      <Alert variant="warning">
                        <AlertCircle className="h-4 w-4" />
                        <AlertDescription>
                          Onboarding is locked until the candidate&apos;s compensation offer reaches{' '}
                          <strong>APPROVED</strong> status in the Polymorphic Approval Engine.
                        </AlertDescription>
                      </Alert>
                    )}

                    {!canOnboard && (
                      <Alert variant="destructive">
                        <AlertCircle className="h-4 w-4" />
                        <AlertDescription>
                          Your role lacks the required <code>ats:onboard</code> permission.
                        </AlertDescription>
                      </Alert>
                    )}

                    <div className="flex justify-end">
                      <Button
                        type="submit"
                        disabled={
                          !approvedOrAcceptedOffer || !canOnboard || submittingOnboard
                        }
                      >
                        {submittingOnboard && <Loader2 className="h-4 w-4 animate-spin" />}
                        <UserCheck className="h-4 w-4" />
                        Onboard Hired Candidate
                      </Button>
                    </div>
                  </form>
                )}
              </div>

              {/* Provisioned IAM Account & Archived DMS Documents Display */}
              {(onboardResult || candidate.onboardedUser || candidate.dmsDocuments.length > 0) && (
                <div className="space-y-4 rounded-xl border border-emerald-500/40 bg-emerald-500/5 p-5">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                    <h4 className="text-sm font-bold text-emerald-800 dark:text-emerald-200">
                      Provisioned Internal IAM Account & Archived DMS Records
                    </h4>
                  </div>

                  {/* Internal User Card */}
                  {(onboardResult?.user || candidate.onboardedUser) && (
                    <div className="rounded-lg border bg-card p-4 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-sm font-semibold">
                            {onboardResult?.user.fullName || candidate.onboardedUser?.fullName}
                          </p>
                          <p className="font-mono text-xs text-muted-foreground">
                            {onboardResult?.user.email || candidate.onboardedUser?.email}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Badge variant="success">Active IAM User</Badge>
                          {onboardResult?.role ? (
                            <Badge variant="default">{onboardResult.role.name}</Badge>
                          ) : (
                            candidate.onboardedUser?.userRoles?.map((ur) => (
                              <Badge key={ur.role.id} variant="default">
                                {ur.role.name}
                              </Badge>
                            ))
                          )}
                        </div>
                      </div>

                      {onboardResult?.temporaryPassword && (
                        <Alert variant="default" className="mt-2 py-2">
                          <AlertTitle className="text-xs font-semibold">
                            Issued Temporary Login Credentials
                          </AlertTitle>
                          <AlertDescription className="text-xs">
                            Email: <code className="font-mono">{onboardResult.user.email}</code> •
                            Temporary Password:{' '}
                            <code className="rounded bg-muted px-1.5 py-0.5 font-mono">
                              {onboardResult.temporaryPassword}
                            </code>
                          </AlertDescription>
                        </Alert>
                      )}
                    </div>
                  )}

                  {/* Archived DMS Documents */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-1.5 text-xs font-semibold">
                        <FolderArchive className="h-4 w-4 text-primary" />
                        Archived DMS Onboarding Documents (/hr-onboarding)
                      </span>
                      <Link
                        href="/dms"
                        className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                      >
                        View in DMS Workspace
                        <ExternalLink className="h-3 w-3" />
                      </Link>
                    </div>

                    <div className="grid gap-2 sm:grid-cols-2">
                      {(onboardResult?.archivedDocuments || candidate.dmsDocuments).map((doc) => (
                        <Link
                          key={doc.id}
                          href="/dms"
                          className="flex items-start justify-between gap-2 rounded-lg border bg-card p-3 transition-colors hover:border-primary"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-xs font-semibold">{doc.title}</p>
                            <p className="mt-0.5 font-mono text-[10px] text-muted-foreground">
                              {doc.code} • {doc.currentVersionLabel}
                            </p>
                          </div>
                          <Badge variant="outline" className="shrink-0 text-[10px]">
                            {doc.category}
                          </Badge>
                        </Link>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
