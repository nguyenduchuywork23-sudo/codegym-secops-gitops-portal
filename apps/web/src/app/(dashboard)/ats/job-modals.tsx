'use client';

import React, { useState } from 'react';
import { Briefcase, FileUp, Loader2, UserPlus, X } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { apiFetch } from '@/lib/api-client';
import {
  AtsJobItem,
  CandidateStage,
  DirectoryUser,
  EmploymentType,
  JobStatus,
  PIPELINE_STAGES,
} from './types';

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read selected file'));
    reader.readAsDataURL(file);
  });
}

// ============================================================================
// CREATE JOB OPENING MODAL
// ============================================================================

interface CreateJobModalProps {
  open: boolean;
  onClose: () => void;
  onCreated: (job: AtsJobItem) => void;
  directoryUsers: DirectoryUser[];
}

export function CreateJobModal({
  open,
  onClose,
  onCreated,
  directoryUsers,
}: CreateJobModalProps) {
  const [title, setTitle] = useState('');
  const [department, setDepartment] = useState('Application Security');
  const [location, setLocation] = useState('Hybrid / Remote');
  const [employmentType, setEmploymentType] = useState<EmploymentType>('FULL_TIME');
  const [status, setStatus] = useState<JobStatus>('OPEN');
  const [salaryMin, setSalaryMin] = useState('140000');
  const [salaryMax, setSalaryMax] = useState('185000');
  const [currency, setCurrency] = useState('USD');
  const [headcount, setHeadcount] = useState('1');
  const [hiringManagerId, setHiringManagerId] = useState('');
  const [description, setDescription] = useState('');
  const [requirements, setRequirements] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const payload: Record<string, any> = {
        title: title.trim(),
        department: department.trim(),
        location: location.trim() || undefined,
        employmentType,
        status,
        description: description.trim(),
        requirements: requirements.trim() || undefined,
        currency: currency.trim() || 'USD',
        headcount: Number(headcount) || 1,
      };
      if (salaryMin.trim() !== '') payload.salaryMin = Number(salaryMin);
      if (salaryMax.trim() !== '') payload.salaryMax = Number(salaryMax);
      if (hiringManagerId) payload.hiringManagerId = hiringManagerId;

      const created = await apiFetch<AtsJobItem>('/ats/jobs', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      onCreated(created);
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to create job opening');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border bg-card p-6 shadow-xl">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Briefcase className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-lg font-semibold">Create Job Opening</h2>
              <p className="text-xs text-muted-foreground">
                Requisition code is generated automatically upon creation.
              </p>
            </div>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose}>
            <X className="h-4 w-4" />
          </Button>
        </div>

        {error && (
          <Alert variant="destructive" className="mb-4">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="job-title">Position Title *</Label>
              <Input
                id="job-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Senior Cloud Security Engineer"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="job-dept">Department *</Label>
              <Input
                id="job-dept"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                placeholder="Application Security"
                required
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="job-location">Location</Label>
              <Input
                id="job-location"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Hybrid / Remote"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="job-emp-type">Employment Type</Label>
              <select
                id="job-emp-type"
                value={employmentType}
                onChange={(e) => setEmploymentType(e.target.value as EmploymentType)}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                <option value="FULL_TIME">Full-Time</option>
                <option value="PART_TIME">Part-Time</option>
                <option value="CONTRACT">Contract</option>
                <option value="INTERNSHIP">Internship</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="job-status">Status</Label>
              <select
                id="job-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as JobStatus)}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                <option value="OPEN">OPEN</option>
                <option value="DRAFT">DRAFT</option>
                <option value="PAUSED">PAUSED</option>
              </select>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-4">
            <div className="space-y-1.5">
              <Label htmlFor="job-sal-min">Min Salary</Label>
              <Input
                id="job-sal-min"
                type="number"
                min={0}
                value={salaryMin}
                onChange={(e) => setSalaryMin(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="job-sal-max">Max Salary</Label>
              <Input
                id="job-sal-max"
                type="number"
                min={0}
                value={salaryMax}
                onChange={(e) => setSalaryMax(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="job-currency">Currency</Label>
              <Input
                id="job-currency"
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                maxLength={6}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="job-headcount">Headcount</Label>
              <Input
                id="job-headcount"
                type="number"
                min={1}
                value={headcount}
                onChange={(e) => setHeadcount(e.target.value)}
              />
            </div>
          </div>

          {directoryUsers.length > 0 && (
            <div className="space-y-1.5">
              <Label htmlFor="job-manager">Hiring Manager (Optional)</Label>
              <select
                id="job-manager"
                value={hiringManagerId}
                onChange={(e) => setHiringManagerId(e.target.value)}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                <option value="">— Select Hiring Manager —</option>
                {directoryUsers.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.fullName} ({u.email})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="job-desc">Role Description *</Label>
            <textarea
              id="job-desc"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Core responsibilities, security engineering scope, and team mission..."
              required
              className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="job-req">Requirements & Qualifications</Label>
            <textarea
              id="job-req"
              rows={2}
              value={requirements}
              onChange={(e) => setRequirements(e.target.value)}
              placeholder="OWASP ASVS, TypeScript/Go, cloud IAM, offensive security certifications..."
              className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Create Job Opening
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ============================================================================
// ADD CANDIDATE MODAL (WITH OPTIONAL CV / NDA UPLOAD)
// ============================================================================

interface CreateCandidateModalProps {
  open: boolean;
  onClose: () => void;
  onCreated: () => void;
  jobs: AtsJobItem[];
  defaultJobId?: string;
}

export function CreateCandidateModal({
  open,
  onClose,
  onCreated,
  jobs,
  defaultJobId,
}: CreateCandidateModalProps) {
  const [jobId, setJobId] = useState(defaultJobId || jobs[0]?.id || '');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [source, setSource] = useState('LinkedIn');
  const [linkedinUrl, setLinkedinUrl] = useState('');
  const [stage, setStage] = useState<CandidateStage>('APPLIED');
  const [notes, setNotes] = useState('');
  const [resumeFile, setResumeFile] = useState<File | null>(null);
  const [ndaFile, setNdaFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  React.useEffect(() => {
    if (open) {
      setJobId(defaultJobId || jobs[0]?.id || '');
      setError(null);
    }
  }, [open, defaultJobId, jobs]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!jobId) {
      setError('Please select a target job opening first.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const payload: Record<string, any> = {
        jobId,
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        email: email.trim(),
        phone: phone.trim() || undefined,
        source: source.trim() || undefined,
        linkedinUrl: linkedinUrl.trim() || undefined,
        stage,
        notes: notes.trim() || undefined,
      };

      if (resumeFile) {
        payload.resumeFileName = resumeFile.name;
        payload.resumeMimeType = resumeFile.type || 'application/pdf';
        payload.resumeBase64 = await readFileAsBase64(resumeFile);
      }

      if (ndaFile) {
        payload.ndaFileName = ndaFile.name;
        payload.ndaMimeType = ndaFile.type || 'application/pdf';
        payload.ndaBase64 = await readFileAsBase64(ndaFile);
      }

      await apiFetch('/ats/candidates', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      setFirstName('');
      setLastName('');
      setEmail('');
      setPhone('');
      setLinkedinUrl('');
      setNotes('');
      setResumeFile(null);
      setNdaFile(null);

      onCreated();
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to add candidate');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
      <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-xl border bg-card p-6 shadow-xl">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <UserPlus className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-lg font-semibold">Add Candidate to Pipeline</h2>
              <p className="text-xs text-muted-foreground">
                Attach CV/NDA files directly to MinIO unified object storage.
              </p>
            </div>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose}>
            <X className="h-4 w-4" />
          </Button>
        </div>

        {error && (
          <Alert variant="destructive" className="mb-4">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="cand-job">Job Opening *</Label>
              <select
                id="cand-job"
                value={jobId}
                onChange={(e) => setJobId(e.target.value)}
                required
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                <option value="">— Select Job —</option>
                {jobs.map((j) => (
                  <option key={j.id} value={j.id}>
                    {j.code} — {j.title}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cand-stage">Initial Pipeline Stage</Label>
              <select
                id="cand-stage"
                value={stage}
                onChange={(e) => setStage(e.target.value as CandidateStage)}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                {PIPELINE_STAGES.map((s) => (
                  <option key={s.key} value={s.key}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="cand-first">First Name *</Label>
              <Input
                id="cand-first"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                placeholder="Elena"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cand-last">Last Name *</Label>
              <Input
                id="cand-last"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                placeholder="Rostova"
                required
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="cand-email">Email Address *</Label>
              <Input
                id="cand-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="elena.rostova@secops.local"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cand-phone">Phone</Label>
              <Input
                id="cand-phone"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+1-555-0192"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="cand-source">Source</Label>
              <Input
                id="cand-source"
                value={source}
                onChange={(e) => setSource(e.target.value)}
                placeholder="LinkedIn / Referral / Direct"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cand-linkedin">LinkedIn / GitHub URL</Label>
              <Input
                id="cand-linkedin"
                value={linkedinUrl}
                onChange={(e) => setLinkedinUrl(e.target.value)}
                placeholder="https://linkedin.com/in/..."
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="cand-cv" className="flex items-center gap-1.5">
                <FileUp className="h-3.5 w-3.5 text-primary" />
                Resume / CV File (Optional)
              </Label>
              <Input
                id="cand-cv"
                type="file"
                accept=".pdf,.doc,.docx,.md,.txt"
                onChange={(e) => setResumeFile(e.target.files?.[0] ?? null)}
                className="cursor-pointer text-xs"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cand-nda" className="flex items-center gap-1.5">
                <FileUp className="h-3.5 w-3.5 text-primary" />
                Pre-Signed NDA (Optional)
              </Label>
              <Input
                id="cand-nda"
                type="file"
                accept=".pdf,.doc,.docx,.md,.txt"
                onChange={(e) => setNdaFile(e.target.files?.[0] ?? null)}
                className="cursor-pointer text-xs"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="cand-notes">Screening Notes</Label>
            <textarea
              id="cand-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Key technical background, certifications, salary expectations..."
              className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Add Candidate
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
