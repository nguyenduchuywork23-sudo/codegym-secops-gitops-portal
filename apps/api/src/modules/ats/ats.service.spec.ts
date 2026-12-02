import { BadRequestException, ConflictException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import {
  AccessLevel,
  ApprovalEntityType,
  ApprovalStatus,
  CalendarSyncStatus,
  CandidateStage,
  DocumentCategory,
  DocumentStatus,
  HireRecommendation,
  InterviewStatus,
  JobStatus,
  OfferStatus,
} from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import {
  ApprovalEngineService,
  AuthenticatedUser,
  PrismaService,
  RbacService,
  StorageService,
} from '../../core';
import { AtsService } from './ats.service';
import { GoogleCalendarService } from './google-calendar.service';

describe('AtsService & GoogleCalendarService Unit Suite', () => {
  let atsService: AtsService;
  let calendarService: GoogleCalendarService;

  const hrActor: AuthenticatedUser = {
    id: 'hr-user-001',
    email: 'hr@secops.local',
    fullName: 'Hannah Reyes (HR)',
    roles: ['HR'],
    permissions: ['ats:read', 'ats:write', 'ats:manage', 'ats:onboard'],
    totpEnabled: false,
    isPrivileged: false,
  };

  let mockPrisma: any;
  let mockStorageService: any;
  let mockRbacService: any;
  let mockApprovalService: any;
  let configValues: Record<string, string>;

  beforeEach(async () => {
    configValues = {};

    mockPrisma = {
      user: {
        findFirst: jest.fn(),
        create: jest.fn(),
      },
      role: {
        findFirst: jest.fn(),
      },
      userRole: {
        create: jest.fn(),
      },
      atsJob: {
        findMany: jest.fn(),
        findUnique: jest.fn(),
        findFirst: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
      atsCandidate: {
        findMany: jest.fn(),
        findFirst: jest.fn(),
        count: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
      atsInterview: {
        findFirst: jest.fn(),
        findMany: jest.fn(),
        count: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
      atsScorecard: {
        upsert: jest.fn(),
        findMany: jest.fn(),
      },
      atsOffer: {
        findFirst: jest.fn(),
        findMany: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
      dmsFolder: {
        findFirst: jest.fn(),
        create: jest.fn(),
      },
      dmsDocument: {
        create: jest.fn(),
      },
      resourceAcl: {
        upsert: jest.fn(),
      },
      $transaction: jest.fn(async (arg: any) => {
        if (typeof arg === 'function') {
          return arg(mockPrisma);
        }
        if (Array.isArray(arg)) {
          return Promise.all(arg);
        }
        return arg;
      }),
    };

    mockStorageService = {
      uploadBuffer: jest.fn(),
      getPresignedDownloadUrl: jest.fn(),
    };

    mockRbacService = {
      grantResourceAcl: jest.fn(),
    };

    mockApprovalService = {
      createRequest: jest.fn(),
    };

    const mockConfigService = {
      get: jest.fn((key: string, defaultVal?: string) =>
        configValues[key] !== undefined ? configValues[key] : defaultVal,
      ),
    };

    const moduleRef: TestingModule = await Test.createTestingModule({
      providers: [
        AtsService,
        GoogleCalendarService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: StorageService, useValue: mockStorageService },
        { provide: RbacService, useValue: mockRbacService },
        { provide: ApprovalEngineService, useValue: mockApprovalService },
        { provide: ConfigService, useValue: mockConfigService },
      ],
    }).compile();

    atsService = moduleRef.get<AtsService>(AtsService);
    calendarService = moduleRef.get<GoogleCalendarService>(GoogleCalendarService);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  // ==========================================================================
  // GOOGLE CALENDAR SERVICE
  // ==========================================================================

  describe('GoogleCalendarService', () => {
    it('falls back to deterministic MOCK_SYNCED when GOOGLE_CALENDAR_ACCESS_TOKEN is absent', async () => {
      const start = new Date('2026-12-10T14:00:00.000Z');
      const end = new Date('2026-12-10T15:00:00.000Z');

      const result = await calendarService.syncInterviewEvent({
        title: 'AppSec Technical Round 1',
        scheduledStart: start,
        scheduledEnd: end,
        timezone: 'UTC',
        candidateName: 'Elena Rostova',
        candidateEmail: 'elena@example.com',
        interviewerName: 'Marcus Vance',
        interviewerEmail: 'seclead@secops.local',
      });

      expect(result.calendarSyncStatus).toBe(CalendarSyncStatus.MOCK_SYNCED);
      expect(result.googleEventId).toMatch(/^gcal-mock-/);
      expect(result.meetingUrl).toBe('https://meet.google.com/sec-ops-mock');
      expect(result.calendarSyncMeta.mode).toBe('mock_fallback');
      expect(result.calendarSyncMeta.attendees).toEqual([
        'elena@example.com',
        'seclead@secops.local',
      ]);
    });

    it('syncs via Google Calendar REST API when GOOGLE_CALENDAR_ACCESS_TOKEN is configured', async () => {
      configValues['GOOGLE_CALENDAR_ACCESS_TOKEN'] = 'ya29.mock-live-oauth-token';

      const fetchSpy = jest.spyOn(global, 'fetch' as any).mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          id: 'gcal-event-live-999',
          hangoutLink: 'https://meet.google.com/abc-defg-hij',
          htmlLink: 'https://calendar.google.com/event?eid=999',
        }),
      } as any);

      const result = await calendarService.syncInterviewEvent({
        title: 'Live Synced Interview',
        scheduledStart: new Date('2026-12-12T10:00:00.000Z'),
        scheduledEnd: new Date('2026-12-12T11:00:00.000Z'),
        timezone: 'UTC',
        candidateName: 'Elena Rostova',
        candidateEmail: 'elena@example.com',
        interviewerName: 'Marcus Vance',
        interviewerEmail: 'seclead@secops.local',
      });

      expect(fetchSpy).toHaveBeenCalledTimes(1);
      expect(result.calendarSyncStatus).toBe(CalendarSyncStatus.SYNCED);
      expect(result.googleEventId).toBe('gcal-event-live-999');
      expect(result.meetingUrl).toBe('https://meet.google.com/abc-defg-hij');
      expect(result.calendarSyncMeta.mode).toBe('live');
    });
  });

  // ==========================================================================
  // JOBS & CANDIDATES KANBAN
  // ==========================================================================

  describe('Job Openings & Candidate Pipeline', () => {
    it('creates a job with auto-generated code and lists stageCounts accurately', async () => {
      mockPrisma.atsJob.findUnique.mockResolvedValue(null);
      mockPrisma.atsJob.create.mockImplementation(async ({ data }: any) => ({
        id: 'job-001',
        ...data,
        hiringManager: null,
        createdBy: { id: hrActor.id, email: hrActor.email, fullName: hrActor.fullName },
      }));

      const createdJob = await atsService.createJob(
        {
          title: 'Senior Red Team Operator',
          department: 'Offensive Security',
          description: 'Lead adversary simulation engagements.',
          salaryMin: 150000,
          salaryMax: 190000,
        },
        hrActor,
      );

      expect(createdJob.code).toMatch(/^JOB-\d{4}-OFFENS-/);
      expect(createdJob.status).toBe(JobStatus.OPEN);
      expect(createdJob.stageCounts).toEqual({
        APPLIED: 0,
        SCREENING: 0,
        INTERVIEW: 0,
        OFFER_PENDING: 0,
        OFFER: 0,
        OFFERED: 0,
        HIRED: 0,
        REJECTED: 0,
      });

      mockPrisma.atsJob.findMany.mockResolvedValue([
        {
          id: 'job-001',
          code: createdJob.code,
          title: 'Senior Red Team Operator',
          department: 'Offensive Security',
          status: JobStatus.OPEN,
          candidates: [
            { id: 'c1', stage: CandidateStage.APPLIED },
            { id: 'c2', stage: CandidateStage.INTERVIEW },
            { id: 'c3', stage: CandidateStage.INTERVIEW },
            { id: 'c4', stage: CandidateStage.HIRED },
          ],
        },
      ]);

      const listed = await atsService.listJobs();
      expect(listed[0].totalCandidates).toBe(4);
      expect(listed[0].stageCounts).toEqual({
        APPLIED: 1,
        SCREENING: 0,
        INTERVIEW: 2,
        OFFER_PENDING: 0,
        OFFER: 0,
        OFFERED: 0,
        HIRED: 1,
        REJECTED: 0,
      });
    });

    it('creates a candidate with inline base64 CV upload and moves Kanban stage', async () => {
      mockPrisma.atsJob.findFirst.mockResolvedValue({
        id: 'job-001',
        code: 'JOB-2026-APPSEC-01',
        title: 'AppSec Engineer',
        department: 'Application Security',
      });
      mockStorageService.uploadBuffer.mockResolvedValue({
        file: { id: 'file-cv-001', originalName: 'elena_cv.pdf', mimeType: 'application/pdf' },
        version: { id: 'ver-001', versionLabel: 'v1.0' },
      });
      mockPrisma.atsCandidate.count.mockResolvedValue(2);
      mockPrisma.atsCandidate.create.mockResolvedValue({ id: 'cand-001' });

      // Mock getCandidateById lookup
      mockPrisma.atsCandidate.findFirst.mockResolvedValue({
        id: 'cand-001',
        jobId: 'job-001',
        firstName: 'Elena',
        lastName: 'Rostova',
        fullName: 'Elena Rostova',
        email: 'elena.rostova@example.com',
        stage: CandidateStage.APPLIED,
        stageOrder: 3,
        resumeFileId: 'file-cv-001',
        ndaFileId: null,
        job: { id: 'job-001', title: 'AppSec Engineer' },
        interviews: [],
        scorecards: [],
        offers: [],
        dmsDocuments: [],
      });
      mockStorageService.getPresignedDownloadUrl.mockResolvedValue({
        downloadUrl: 'https://minio.local/presigned/elena_cv.pdf',
      });

      const candidate = await atsService.createCandidate(
        {
          jobId: 'job-001',
          firstName: 'Elena',
          lastName: 'Rostova',
          email: 'Elena.Rostova@Example.com',
          resumeFileName: 'elena_cv.pdf',
          resumeMimeType: 'application/pdf',
          resumeBase64: Buffer.from('%PDF-1.4 mock cv').toString('base64'),
        },
        hrActor,
      );

      expect(mockStorageService.uploadBuffer).toHaveBeenCalledTimes(1);
      expect(mockPrisma.atsCandidate.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            fullName: 'Elena Rostova',
            email: 'elena.rostova@example.com',
            resumeFileId: 'file-cv-001',
            stageOrder: 3,
          }),
        }),
      );
      expect(candidate.resumeDownloadUrl).toBe('https://minio.local/presigned/elena_cv.pdf');

      // Move stage on Kanban
      mockPrisma.atsCandidate.update.mockResolvedValue({
        id: 'cand-001',
        stage: CandidateStage.SCREENING,
        stageOrder: 1,
      });
      const moved = await atsService.updateCandidateStage('cand-001', {
        stage: CandidateStage.SCREENING,
        stageOrder: 1,
      });
      expect(moved.stage).toBe(CandidateStage.SCREENING);
      expect(moved.stageOrder).toBe(1);
    });
  });

  // ==========================================================================
  // INTERVIEWS & SCORECARDS
  // ==========================================================================

  describe('Interviews & Scorecards', () => {
    it('validates 1-5 scorecard rubric, computes overallScore, and marks interview COMPLETED', async () => {
      mockPrisma.atsInterview.findFirst.mockResolvedValue({
        id: 'int-001',
        candidateId: 'cand-001',
        status: InterviewStatus.SCHEDULED,
      });
      mockPrisma.atsScorecard.upsert.mockImplementation(async ({ create }: any) => ({
        id: 'sc-001',
        ...create,
      }));
      mockPrisma.atsInterview.update.mockResolvedValue({
        id: 'int-001',
        status: InterviewStatus.COMPLETED,
      });

      const scorecard = await atsService.submitScorecard(
        'int-001',
        {
          technicalScore: 5,
          communicationScore: 4,
          problemSolvingScore: 5,
          cultureFitScore: 4,
          recommendation: HireRecommendation.STRONG_HIRE,
          strengths: 'Outstanding threat modeling skills',
        },
        hrActor,
      );

      expect(scorecard.overallScore).toBe(4.5);
      expect(scorecard.recommendation).toBe(HireRecommendation.STRONG_HIRE);
      expect(mockPrisma.atsInterview.update).toHaveBeenCalledWith({
        where: { id: 'int-001' },
        data: { status: InterviewStatus.COMPLETED },
      });

      await expect(
        atsService.submitScorecard(
          'int-001',
          {
            technicalScore: 6,
            communicationScore: 4,
            problemSolvingScore: 4,
            cultureFitScore: 4,
            recommendation: HireRecommendation.HIRE,
          },
          hrActor,
        ),
      ).rejects.toThrow(BadRequestException);
    });
  });

  // ==========================================================================
  // TRIGGER 1: OFFER -> POLYMORPHIC APPROVAL ENGINE
  // ==========================================================================

  describe('Trigger 1: Offer Creation & Approval Engine Events', () => {
    it('submits OFFER to ApprovalEngineService, moves candidate to OFFER stage, and handles approval/rejection events', async () => {
      mockPrisma.atsCandidate.findFirst.mockResolvedValue({
        id: 'cand-001',
        jobId: 'job-001',
        fullName: 'Elena Rostova',
        email: 'elena@example.com',
        onboardedUserId: null,
        job: {
          id: 'job-001',
          code: 'JOB-2026-APPSEC-01',
          title: 'Senior AppSec Engineer',
          department: 'Application Security',
          currency: 'USD',
        },
      });

      mockPrisma.atsOffer.create.mockResolvedValue({
        id: 'offer-001',
        candidateId: 'cand-001',
        jobId: 'job-001',
        title: 'Senior AppSec Engineer',
        baseSalary: 175000,
        currency: 'USD',
        signingBonus: 10000,
        equity: '0.1% RSU',
        status: OfferStatus.PENDING_APPROVAL,
      });

      mockApprovalService.createRequest.mockResolvedValue({
        id: 'apr-req-001',
        entityType: ApprovalEntityType.OFFER,
        entityId: 'offer-001',
        status: ApprovalStatus.PENDING,
      });

      mockPrisma.atsOffer.update.mockResolvedValue({
        id: 'offer-001',
        status: OfferStatus.PENDING_APPROVAL,
        approvalRequestId: 'apr-req-001',
        candidate: { id: 'cand-001', fullName: 'Elena Rostova', email: 'elena@example.com' },
      });
      mockPrisma.atsCandidate.update.mockResolvedValue({
        id: 'cand-001',
        stage: CandidateStage.OFFER,
      });

      const createdOffer = await atsService.createOffer(
        'cand-001',
        {
          title: 'Senior AppSec Engineer',
          baseSalary: 175000,
          signingBonus: 10000,
          equity: '0.1% RSU',
          startDate: '2027-01-15T00:00:00.000Z',
        },
        hrActor,
      );

      expect(mockApprovalService.createRequest).toHaveBeenCalledWith(
        expect.objectContaining({
          entityType: ApprovalEntityType.OFFER,
          entityId: 'offer-001',
        }),
        hrActor.id,
      );
      expect(createdOffer.approvalRequestId).toBe('apr-req-001');
      expect(createdOffer.candidate.stage).toBe(CandidateStage.OFFER);

      // Event: OFFER_APPROVED -> updates status to APPROVED
      mockPrisma.atsOffer.findFirst.mockResolvedValue({
        id: 'offer-001',
        status: OfferStatus.PENDING_APPROVAL,
      });
      await atsService.handleOfferApproved({
        requestId: 'apr-req-001',
        workflowId: 'wf-offer',
        entityType: ApprovalEntityType.OFFER,
        entityId: 'offer-001',
        status: ApprovalStatus.APPROVED,
        currentStep: 2,
        totalSteps: 2,
        requesterId: hrActor.id,
        actorId: 'admin-001',
      });

      expect(mockPrisma.atsOffer.update).toHaveBeenLastCalledWith({
        where: { id: 'offer-001' },
        data: { status: OfferStatus.APPROVED },
      });

      // Event: OFFER_REJECTED -> updates status to REJECTED
      await atsService.handleOfferRejected({
        requestId: 'apr-req-001',
        workflowId: 'wf-offer',
        entityType: ApprovalEntityType.OFFER,
        entityId: 'offer-001',
        status: ApprovalStatus.REJECTED,
        currentStep: 1,
        totalSteps: 2,
        requesterId: hrActor.id,
        actorId: 'admin-001',
        comment: 'Budget freeze',
      });

      expect(mockPrisma.atsOffer.update).toHaveBeenLastCalledWith(
        expect.objectContaining({
          where: { id: 'offer-001' },
          data: expect.objectContaining({ status: OfferStatus.REJECTED }),
        }),
      );
    });
  });

  // ==========================================================================
  // TRIGGER 2: ONBOARD HIRED CANDIDATE -> IAM USER + ROLE + DMS ARCHIVE
  // ==========================================================================

  describe('Trigger 2: Onboard Hired Candidate', () => {
    it('blocks onboarding when offer is still PENDING_APPROVAL', async () => {
      mockPrisma.atsCandidate.findFirst.mockResolvedValue({
        id: 'cand-001',
        fullName: 'Elena Rostova',
        email: 'elena@example.com',
        onboardedUserId: null,
        job: { id: 'job-001', code: 'JOB-01', title: 'AppSec', department: 'AppSec' },
        offers: [
          {
            id: 'offer-001',
            status: OfferStatus.PENDING_APPROVAL,
            approvalRequest: { status: ApprovalStatus.PENDING },
          },
        ],
      });
      mockPrisma.user.findFirst.mockResolvedValue(null);

      await expect(
        atsService.onboardCandidate('cand-001', { roleName: 'DEVELOPER' }, hrActor),
      ).rejects.toThrow(BadRequestException);
    });

    it('blocks onboarding if an internal user with candidate email already exists', async () => {
      mockPrisma.atsCandidate.findFirst.mockResolvedValue({
        id: 'cand-001',
        fullName: 'Elena Rostova',
        email: 'elena@example.com',
        onboardedUserId: null,
        job: { id: 'job-001', code: 'JOB-01', title: 'AppSec', department: 'AppSec' },
        offers: [{ id: 'offer-001', status: OfferStatus.APPROVED }],
      });
      mockPrisma.user.findFirst.mockResolvedValue({ id: 'existing-user-id' });

      await expect(
        atsService.onboardCandidate('cand-001', { roleName: 'DEVELOPER' }, hrActor),
      ).rejects.toThrow(ConflictException);
    });

    it('creates IAM User, assigns RBAC Role, updates Candidate/Offer, and archives CV + NDA in DMS with ACLs', async () => {
      mockPrisma.atsCandidate.findFirst.mockResolvedValue({
        id: 'cand-001',
        firstName: 'Elena',
        lastName: 'Rostova',
        fullName: 'Elena Rostova',
        email: 'elena.rostova@secops.local',
        phone: '+1-555-0199',
        resumeFileId: null,
        ndaFileId: null,
        resumeFile: null,
        ndaFile: null,
        onboardedUserId: null,
        job: {
          id: 'job-001',
          code: 'JOB-2026-APPSEC-01',
          title: 'Senior AppSec Engineer',
          department: 'Application Security',
        },
        offers: [
          {
            id: 'offer-001',
            title: 'Senior AppSec Engineer',
            baseSalary: 175000,
            currency: 'USD',
            signingBonus: 10000,
            equity: '0.1% RSU',
            startDate: new Date('2027-01-15T00:00:00.000Z'),
            terms: 'Full-time security engineering terms.',
            status: OfferStatus.APPROVED,
            offeredRoleId: null,
            offerLetterFileId: null,
          },
        ],
      });

      mockPrisma.user.findFirst.mockResolvedValue(null);
      mockPrisma.role.findFirst.mockResolvedValue({
        id: 'role-dev-001',
        name: 'DEVELOPER',
        displayName: 'Software Developer',
      });

      mockStorageService.uploadBuffer
        .mockResolvedValueOnce({
          file: { id: 'stored-cv-001', mimeType: 'text/markdown' },
          version: { id: 'fv-cv-001' },
        })
        .mockResolvedValueOnce({
          file: { id: 'stored-nda-001', mimeType: 'text/markdown' },
          version: { id: 'fv-nda-001' },
        });

      mockPrisma.user.create.mockImplementation(async ({ data }: any) => ({
        id: 'new-user-001',
        ...data,
        createdAt: new Date(),
      }));
      mockPrisma.userRole.create.mockResolvedValue({ id: 'ur-001' });
      mockPrisma.atsCandidate.update.mockImplementation(async ({ data }: any) => ({
        id: 'cand-001',
        ...data,
      }));
      mockPrisma.atsOffer.update.mockResolvedValue({
        id: 'offer-001',
        status: OfferStatus.ACCEPTED,
      });
      mockPrisma.dmsFolder.findFirst.mockResolvedValue({
        id: 'folder-hr-001',
        name: 'HR & Onboarding',
        path: '/hr-onboarding',
      });

      let docCounter = 0;
      mockPrisma.dmsDocument.create.mockImplementation(async ({ data }: any) => {
        docCounter += 1;
        return {
          id: `dms-doc-00${docCounter}`,
          ...data,
          folder: { id: 'folder-hr-001', name: 'HR & Onboarding', path: '/hr-onboarding' },
        };
      });
      mockPrisma.resourceAcl.upsert.mockResolvedValue({});

      const onboardRes = await atsService.onboardCandidate(
        'cand-001',
        { roleName: 'DEVELOPER', temporaryPassword: 'CustomOnboardPass99!' },
        hrActor,
      );

      // Verify both CV and Signed Offer/NDA files uploaded via StorageService
      expect(mockStorageService.uploadBuffer).toHaveBeenCalledTimes(2);

      // Verify internal User created with bcrypt passwordHash
      expect(mockPrisma.user.create).toHaveBeenCalledTimes(1);
      const createdUserPayload = mockPrisma.user.create.mock.calls[0][0].data;
      expect(createdUserPayload.email).toBe('elena.rostova@secops.local');
      expect(createdUserPayload.isActive).toBe(true);
      expect(createdUserPayload.emailVerified).toBe(true);
      expect(await bcrypt.compare('CustomOnboardPass99!', createdUserPayload.passwordHash)).toBe(
        true,
      );

      // Verify UserRole assigned
      expect(mockPrisma.userRole.create).toHaveBeenCalledWith({
        data: {
          userId: 'new-user-001',
          roleId: 'role-dev-001',
          assignedById: hrActor.id,
        },
      });

      // Verify Candidate moved to HIRED and linked to newUser.id
      expect(onboardRes.candidate.stage).toBe(CandidateStage.HIRED);
      expect(onboardRes.candidate.onboardedUserId).toBe('new-user-001');

      // Verify 2 PUBLISHED official v1.0 DMS documents created (CV + NDA)
      expect(onboardRes.archivedDocuments).toHaveLength(2);
      expect(onboardRes.archivedDocuments[0].category).toBe(DocumentCategory.CV);
      expect(onboardRes.archivedDocuments[0].status).toBe(DocumentStatus.PUBLISHED);
      expect(onboardRes.archivedDocuments[1].category).toBe(DocumentCategory.NDA);
      expect(onboardRes.archivedDocuments[1].status).toBe(DocumentStatus.PUBLISHED);

      // Verify 4 ResourceAcl upserts: ADMIN for HR actor + READ for newUser on both docs
      expect(mockPrisma.resourceAcl.upsert).toHaveBeenCalledTimes(4);
      expect(mockPrisma.resourceAcl.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          create: expect.objectContaining({
            resourceType: 'DOCUMENT',
            resourceId: 'dms-doc-001',
            userId: hrActor.id,
            accessLevel: AccessLevel.ADMIN,
          }),
        }),
      );
      expect(mockPrisma.resourceAcl.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          create: expect.objectContaining({
            resourceType: 'DOCUMENT',
            resourceId: 'dms-doc-001',
            userId: 'new-user-001',
            accessLevel: AccessLevel.READ,
          }),
        }),
      );
    });
  });
});
