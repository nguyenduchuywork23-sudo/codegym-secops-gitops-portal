export type CandidateStage =
  | 'APPLIED'
  | 'SCREENING'
  | 'INTERVIEW'
  | 'OFFER_PENDING'
  | 'OFFER'
  | 'OFFERED'
  | 'HIRED'
  | 'REJECTED';

export type JobStatus = 'DRAFT' | 'OPEN' | 'PAUSED' | 'CLOSED';

export type EmploymentType = 'FULL_TIME' | 'PART_TIME' | 'CONTRACT' | 'INTERNSHIP';

export type InterviewStatus = 'SCHEDULED' | 'COMPLETED' | 'CANCELLED' | 'NO_SHOW';

export type CalendarSyncStatus = 'PENDING' | 'SYNCED' | 'MOCK_SYNCED' | 'FAILED';

export type HireRecommendation = 'STRONG_HIRE' | 'HIRE' | 'NO_HIRE' | 'STRONG_NO_HIRE';

export type OfferStatus =
  | 'DRAFT'
  | 'PENDING_APPROVAL'
  | 'APPROVED'
  | 'REJECTED'
  | 'SENT'
  | 'ACCEPTED'
  | 'DECLINED';

export interface DirectoryUser {
  id: string;
  email: string;
  fullName: string;
  department?: string | null;
  jobTitle?: string | null;
  roles?: string[];
}

export interface RbacRoleItem {
  id: string;
  name: string;
  displayName: string;
  description?: string | null;
}

export interface AtsJobItem {
  id: string;
  code: string;
  title: string;
  department: string;
  location?: string | null;
  employmentType: EmploymentType;
  status: JobStatus;
  description: string;
  requirements?: string | null;
  salaryMin?: number | null;
  salaryMax?: number | null;
  currency: string;
  headcount: number;
  hiringManagerId?: string | null;
  hiringManager?: { id: string; email: string; fullName: string } | null;
  createdBy?: { id: string; email: string; fullName: string } | null;
  publishedAt?: string | null;
  createdAt: string;
  totalCandidates: number;
  stageCounts: Record<CandidateStage, number>;
}

export interface AtsOfferSummary {
  id: string;
  title: string;
  baseSalary: number;
  currency: string;
  signingBonus?: number | null;
  equity?: string | null;
  startDate: string;
  expiresAt?: string | null;
  terms?: string | null;
  status: OfferStatus;
  approvalRequestId?: string | null;
  offeredRoleId?: string | null;
  offeredRole?: { id: string; name: string; displayName: string } | null;
  approvalRequest?: {
    id: string;
    status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';
    currentStep: number;
    totalSteps: number;
    logs?: Array<{
      id: string;
      step: number;
      action: string;
      comment?: string | null;
      createdAt: string;
      actor?: { id: string; email: string; fullName: string };
    }>;
  } | null;
  createdAt: string;
}

export interface AtsCandidateListItem {
  id: string;
  jobId: string;
  firstName: string;
  lastName: string;
  fullName: string;
  email: string;
  phone?: string | null;
  linkedinUrl?: string | null;
  portfolioUrl?: string | null;
  source?: string | null;
  stage: CandidateStage;
  stageOrder: number;
  notes?: string | null;
  resumeFileId?: string | null;
  ndaFileId?: string | null;
  onboardedUserId?: string | null;
  onboardedAt?: string | null;
  createdAt: string;
  job: {
    id: string;
    code: string;
    title: string;
    department: string;
    status: JobStatus;
  };
  assignedRecruiter?: { id: string; email: string; fullName: string } | null;
  onboardedUser?: { id: string; email: string; fullName: string } | null;
  resumeFile?: { id: string; originalName: string; mimeType: string; sizeBytes: number } | null;
  ndaFile?: { id: string; originalName: string; mimeType: string; sizeBytes: number } | null;
  averageScore: number | null;
  latestOffer: AtsOfferSummary | null;
  _count: {
    interviews: number;
    scorecards: number;
  };
}

export interface AtsInterviewItem {
  id: string;
  candidateId: string;
  interviewerId: string;
  title: string;
  round: number;
  scheduledStart: string;
  scheduledEnd: string;
  timezone: string;
  meetingUrl?: string | null;
  location?: string | null;
  status: InterviewStatus;
  googleEventId?: string | null;
  calendarSyncStatus: CalendarSyncStatus;
  calendarSyncMeta?: Record<string, any> | null;
  notes?: string | null;
  createdAt: string;
  interviewer: { id: string; email: string; fullName: string };
  scorecards?: AtsScorecardItem[];
}

export interface AtsScorecardItem {
  id: string;
  interviewId: string;
  candidateId: string;
  reviewerId: string;
  technicalScore: number;
  communicationScore: number;
  problemSolvingScore: number;
  cultureFitScore: number;
  overallScore: number;
  recommendation: HireRecommendation;
  strengths?: string | null;
  concerns?: string | null;
  feedback?: string | null;
  submittedAt: string;
  reviewer: { id: string; email: string; fullName: string };
  interview?: { id: string; title: string; round: number; scheduledStart?: string };
}

export interface ArchivedDmsDocItem {
  id: string;
  code: string;
  title: string;
  category: string;
  status: string;
  currentVersionLabel: string;
  folder?: { id: string; name: string; path: string } | null;
  createdAt: string;
}

export interface AtsCandidateDetail {
  id: string;
  jobId: string;
  firstName: string;
  lastName: string;
  fullName: string;
  email: string;
  phone?: string | null;
  linkedinUrl?: string | null;
  portfolioUrl?: string | null;
  source?: string | null;
  stage: CandidateStage;
  stageOrder: number;
  notes?: string | null;
  resumeFileId?: string | null;
  ndaFileId?: string | null;
  resumeDownloadUrl?: string | null;
  ndaDownloadUrl?: string | null;
  onboardedUserId?: string | null;
  onboardedAt?: string | null;
  createdAt: string;
  job: AtsJobItem;
  assignedRecruiter?: { id: string; email: string; fullName: string } | null;
  onboardedUser?: {
    id: string;
    email: string;
    fullName: string;
    department?: string | null;
    jobTitle?: string | null;
    isActive: boolean;
    createdAt: string;
    userRoles?: Array<{ role: { id: string; name: string; displayName: string } }>;
  } | null;
  resumeFile?: { id: string; originalName: string; mimeType: string; sizeBytes: number } | null;
  ndaFile?: { id: string; originalName: string; mimeType: string; sizeBytes: number } | null;
  interviews: AtsInterviewItem[];
  scorecards: AtsScorecardItem[];
  scorecardSummary: {
    count: number;
    averageOverall: number | null;
    averageTechnical: number | null;
    averageCommunication: number | null;
    averageProblemSolving: number | null;
    averageCultureFit: number | null;
  };
  offers: AtsOfferSummary[];
  dmsDocuments: ArchivedDmsDocItem[];
}

export interface OnboardCandidateResponse {
  user: {
    id: string;
    email: string;
    fullName: string;
    department?: string | null;
    jobTitle?: string | null;
    isActive: boolean;
    emailVerified: boolean;
    roles: string[];
    createdAt: string;
  };
  role: {
    id: string;
    name: string;
    displayName: string;
  };
  candidate: {
    id: string;
    stage: CandidateStage;
    onboardedUserId: string;
    onboardedAt: string;
  };
  archivedDocuments: ArchivedDmsDocItem[];
  temporaryPassword?: string;
}

export const PIPELINE_STAGES: Array<{
  key: CandidateStage;
  label: string;
  accentBorder: string;
  badgeClass: string;
}> = [
  {
    key: 'APPLIED',
    label: 'Applied',
    accentBorder: 'border-t-slate-400',
    badgeClass: 'bg-slate-500/15 text-slate-700 dark:text-slate-300 border-slate-400/30',
  },
  {
    key: 'SCREENING',
    label: 'Screening',
    accentBorder: 'border-t-blue-500',
    badgeClass: 'bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30',
  },
  {
    key: 'INTERVIEW',
    label: 'Interview',
    accentBorder: 'border-t-violet-500',
    badgeClass: 'bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-500/30',
  },
  {
    key: 'OFFER_PENDING',
    label: 'Offer Pending',
    accentBorder: 'border-t-orange-500',
    badgeClass: 'bg-orange-500/15 text-orange-700 dark:text-orange-300 border-orange-500/30',
  },
  {
    key: 'OFFER',
    label: 'Offer',
    accentBorder: 'border-t-amber-500',
    badgeClass: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
  },
  {
    key: 'OFFERED',
    label: 'Offered',
    accentBorder: 'border-t-yellow-500',
    badgeClass: 'bg-yellow-500/15 text-yellow-700 dark:text-yellow-300 border-yellow-500/30',
  },
  {
    key: 'HIRED',
    label: 'Hired',
    accentBorder: 'border-t-emerald-500',
    badgeClass: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
  },
  {
    key: 'REJECTED',
    label: 'Rejected',
    accentBorder: 'border-t-rose-500',
    badgeClass: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30',
  },
];
