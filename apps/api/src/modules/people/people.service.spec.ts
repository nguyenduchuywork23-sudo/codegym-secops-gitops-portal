import { BadRequestException } from '@nestjs/common';
import {
  ApprovalStatus,
  CandidateStage,
  EmploymentType,
  OfferStatus,
  RequisitionStatus,
} from '@prisma/client';
import { PeopleController } from './people.controller';
import { PeopleModule } from './people.module';
import { PeopleService } from './people.service';

describe('PeopleService & PeopleModule', () => {
  it('exports PeopleModule and PeopleController cleanly', () => {
    expect(PeopleModule).toBeDefined();
    expect(PeopleController).toBeDefined();
  });
  let service: PeopleService;
  let prisma: any;
  let storageService: any;
  let rbacService: any;
  let approvalService: any;
  let giteaBridge: any;
  let atsService: any;
  let dmsService: any;

  const hrActor = {
    id: 'hr-user-1',
    email: 'hr@secops.local',
    fullName: 'Hannah Reyes',
    roles: ['HR'],
    permissions: ['ats:read', 'ats:write', 'ats:manage', 'ats:onboard', 'dms:read', 'dms:write'],
    departmentCodes: ['PEOPLE-OPS'],
    primaryDepartmentCode: 'PEOPLE-OPS',
    totpEnabled: false,
    isPrivileged: false,
  };

  beforeEach(() => {
    prisma = {
      jobRequisition: {
        findMany: jest.fn(),
        findFirst: jest.fn(),
        findUnique: jest.fn(),
        count: jest.fn().mockResolvedValue(2),
        create: jest.fn(),
        update: jest.fn(),
      },
      atsJob: {
        create: jest.fn(),
        findMany: jest.fn(),
      },
      atsCandidate: {
        findFirst: jest.fn(),
        findMany: jest.fn().mockResolvedValue([]),
        update: jest.fn(),
      },
      atsOffer: {
        create: jest.fn(),
        update: jest.fn(),
      },
      department: {
        findFirst: jest.fn(),
        findMany: jest.fn(),
      },
      role: {
        findFirst: jest.fn(),
        findMany: jest.fn(),
      },
      user: {
        findFirst: jest.fn(),
        findMany: jest.fn(),
      },
      dmsFolder: {
        findFirst: jest.fn(),
      },
      dmsDocument: {
        findUnique: jest.fn(),
        update: jest.fn(),
      },
      dmsDocumentVersion: {
        create: jest.fn(),
        updateMany: jest.fn(),
      },
      gitRepository: {
        findUnique: jest.fn(),
        update: jest.fn().mockResolvedValue({}),
      },
      $transaction: jest.fn(),
    };

    storageService = {
      uploadBuffer: jest.fn(),
      uploadNewVersionBuffer: jest.fn(),
      getPresignedDownloadUrl: jest.fn().mockResolvedValue({ downloadUrl: 'http://minio/file' }),
    };

    rbacService = {
      grantResourceAcl: jest.fn().mockResolvedValue({}),
      checkResourceAccess: jest.fn().mockResolvedValue(true),
    };

    approvalService = {
      createRequest: jest.fn(),
    };

    giteaBridge = {
      getBaseUrl: jest.fn().mockReturnValue('http://localhost:3002'),
      provisionUserAndGrantOrgAccess: jest.fn(),
      getRepoCommits: jest.fn(),
      getRepoFileContent: jest.fn(),
    };

    atsService = {
      listOffers: jest.fn().mockResolvedValue([]),
    };

    dmsService = {
      listFolders: jest.fn(),
    };

    service = new PeopleService(
      prisma,
      storageService,
      rbacService,
      approvalService,
      giteaBridge,
      atsService,
      dmsService,
    );
  });

  it('rejects publishing ATS job opening if requisition is not APPROVED', async () => {
    prisma.jobRequisition.findFirst.mockResolvedValue({
      id: 'req-1',
      code: 'REQ-2026-ENG-02',
      status: RequisitionStatus.OPEN,
      department: { id: 'dept-eng', code: 'ENG-PROD', name: 'Product Engineering' },
    });

    await expect(
      service.publishJobFromRequisition('req-1', {}, hrActor),
    ).rejects.toThrow(BadRequestException);
  });

  it('publishes an ATS Job Opening from an APPROVED requisition', async () => {
    prisma.jobRequisition.findFirst.mockResolvedValue({
      id: 'req-sec',
      code: 'REQ-2026-SEC-01',
      title: 'Q4 AppSec Headcount Expansion',
      departmentId: 'dept-sec',
      requestedById: 'sec-lead',
      employmentType: EmploymentType.FULL_TIME,
      budgetMin: 145000,
      budgetMax: 185000,
      currency: 'USD',
      headcount: 2,
      status: RequisitionStatus.APPROVED,
      justification: 'Scale DevSecOps',
      department: {
        id: 'dept-sec',
        code: 'CYBER-SEC',
        name: 'Cybersecurity & AppSec',
        headUserId: 'sec-lead',
      },
      targetRole: { id: 'role-pentest', name: 'PENTESTER', displayName: 'Pentester' },
    });

    prisma.atsJob.create.mockResolvedValue({
      id: 'job-new-1',
      code: 'JOB-2026-CYBER-ABCD',
      title: 'Q4 AppSec Headcount Expansion',
    });

    const res = await service.publishJobFromRequisition('req-sec', {}, hrActor);
    expect(res.job.id).toBe('job-new-1');
    expect(prisma.atsJob.create).toHaveBeenCalledTimes(1);
  });

  it('executes atomic onboarding with DepartmentMember, Gitea Org access, and DMS archive', async () => {
    prisma.atsCandidate.findFirst.mockResolvedValue({
      id: 'cand-1',
      firstName: 'Jordan',
      lastName: 'Taylor',
      fullName: 'Jordan Taylor',
      email: 'jordan.taylor@example.com',
      stage: CandidateStage.OFFERED,
      targetDepartmentId: 'dept-sec',
      requisitionId: 'req-sec',
      onboardedUserId: null,
      resumeFile: { id: 'file-cv', mimeType: 'text/markdown', versions: [{ id: 'fv-1' }] },
      ndaFile: { id: 'file-nda', mimeType: 'text/markdown', versions: [{ id: 'fv-2' }] },
      job: {
        id: 'job-1',
        code: 'JOB-2026-APPSEC-01',
        title: 'Senior AppSec Engineer',
        department: 'Cybersecurity & AppSec',
        departmentId: 'dept-sec',
        requisitionId: 'req-sec',
        requisition: { id: 'req-sec', targetRoleId: 'role-pentest' },
      },
      offers: [
        {
          id: 'offer-1',
          title: 'Senior AppSec Engineer',
          baseSalary: 165000,
          currency: 'USD',
          startDate: new Date('2027-01-15T00:00:00.000Z'),
          status: OfferStatus.PENDING_APPROVAL,
          targetDepartmentId: 'dept-sec',
          offeredRoleId: 'role-pentest',
          approvalRequest: { status: ApprovalStatus.APPROVED },
        },
      ],
    });

    prisma.user.findFirst.mockResolvedValue(null);
    prisma.department.findFirst.mockImplementation(({ where }: any) => {
      if (where?.code === 'PEOPLE-OPS') {
        return Promise.resolve({
          id: 'dept-people',
          code: 'PEOPLE-OPS',
          name: 'People Ops',
          giteaOrgName: 'people-ops',
          workspacePath: '/ws/people',
        });
      }
      return Promise.resolve({
        id: 'dept-sec',
        code: 'CYBER-SEC',
        name: 'Cybersecurity & AppSec',
        giteaOrgName: 'cyber-sec',
        workspacePath: '/ws/sec',
      });
    });
    prisma.role.findFirst.mockResolvedValue({
      id: 'role-pentest',
      name: 'PENTESTER',
      displayName: 'Offensive Security Pentester',
    });

    prisma.$transaction.mockImplementation(async (cb: any) => {
      const tx = {
        user: {
          create: jest.fn().mockResolvedValue({
            id: 'new-user-1',
            employeeCode: 'EMP-2026-TEST01',
            email: 'jordan.taylor@example.com',
            fullName: 'Jordan Taylor',
            jobTitle: 'Senior AppSec Engineer',
          }),
        },
        departmentMember: { create: jest.fn().mockResolvedValue({}) },
        userRole: { create: jest.fn().mockResolvedValue({}) },
        atsCandidate: {
          update: jest.fn().mockResolvedValue({
            id: 'cand-1',
            stage: CandidateStage.HIRED,
            onboardedUserId: 'new-user-1',
          }),
        },
        atsOffer: {
          update: jest.fn().mockResolvedValue({ id: 'offer-1', status: OfferStatus.ACCEPTED }),
        },
        jobRequisition: {
          findUnique: jest.fn().mockResolvedValue({ id: 'req-sec', filledCount: 0, headcount: 2, status: RequisitionStatus.APPROVED }),
          update: jest.fn().mockResolvedValue({}),
        },
        dmsFolder: {
          findFirst: jest.fn().mockResolvedValue({ id: 'folder-hr', name: 'HR & Onboarding', path: '/hr-onboarding' }),
        },
        dmsDocument: {
          create: jest
            .fn()
            .mockResolvedValueOnce({ id: 'doc-cv', code: 'DOC-CV-2026-1', title: 'CV' })
            .mockResolvedValueOnce({ id: 'doc-nda', code: 'DOC-NDA-2026-1', title: 'NDA' }),
        },
        resourceAcl: { createMany: jest.fn().mockResolvedValue({}) },
        notification: { create: jest.fn().mockResolvedValue({}) },
      };
      return cb(tx);
    });

    giteaBridge.provisionUserAndGrantOrgAccess.mockResolvedValue({
      giteaUsername: 'jordan.taylor',
      giteaUserId: 42,
      orgGranted: 'cyber-sec',
    });

    const result = await service.onboardCandidate('cand-1', {}, hrActor);
    expect(result.onboarded).toBe(true);
    expect(result.user.email).toBe('jordan.taylor@example.com');
    expect(result.gitea.giteaAccessGranted).toBe(true);
    expect(result.gitea.orgGranted).toBe('cyber-sec');
    expect(result.archivedDocuments.cvDocument.code).toBe('DOC-CV-2026-1');
  });
});
