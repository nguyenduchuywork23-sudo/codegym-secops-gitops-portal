import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  CandidateStage,
  EmploymentType,
  HireRecommendation,
  JobStatus,
  OfferStatus,
} from '@prisma/client';
import {
  IsDateString,
  IsEmail,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

// ============================================================================
// JOB OPENINGS DTOs
// ============================================================================

export class ListJobsQueryDto {
  @ApiPropertyOptional({ enum: JobStatus })
  @IsOptional()
  @IsEnum(JobStatus)
  status?: JobStatus;

  @ApiPropertyOptional({ example: 'Application Security' })
  @IsOptional()
  @IsString()
  department?: string;

  @ApiPropertyOptional({ example: 'Security Engineer' })
  @IsOptional()
  @IsString()
  search?: string;
}

export class CreateJobDto {
  @ApiPropertyOptional({
    example: 'JOB-2026-APPSEC-02',
    description: 'Unique job requisition code (auto-generated if omitted)',
  })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  code?: string;

  @ApiProperty({ example: 'Principal Cloud Security Architect' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  title!: string;

  @ApiProperty({ example: 'Application Security' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  department!: string;

  @ApiPropertyOptional({ example: 'Remote / Hybrid' })
  @IsOptional()
  @IsString()
  @MaxLength(150)
  location?: string;

  @ApiPropertyOptional({ enum: EmploymentType, default: EmploymentType.FULL_TIME })
  @IsOptional()
  @IsEnum(EmploymentType)
  employmentType?: EmploymentType;

  @ApiPropertyOptional({ enum: JobStatus, default: JobStatus.OPEN })
  @IsOptional()
  @IsEnum(JobStatus)
  status?: JobStatus;

  @ApiProperty({
    example: 'Architect zero-trust cloud controls, lead threat modeling, and review IAM posture.',
  })
  @IsString()
  @IsNotEmpty()
  description!: string;

  @ApiPropertyOptional({
    example: '6+ years in AWS/GCP security, Kubernetes hardening, TypeScript/Go.',
  })
  @IsOptional()
  @IsString()
  requirements?: string;

  @ApiPropertyOptional({ example: 150000 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  salaryMin?: number;

  @ApiPropertyOptional({ example: 195000 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  salaryMax?: number;

  @ApiPropertyOptional({ example: 'USD', default: 'USD' })
  @IsOptional()
  @IsString()
  @MaxLength(10)
  currency?: string;

  @ApiPropertyOptional({ example: 2, default: 1 })
  @IsOptional()
  @IsInt()
  @Min(1)
  headcount?: number;

  @ApiPropertyOptional({ description: 'User ID of the Hiring Manager' })
  @IsOptional()
  @IsString()
  hiringManagerId?: string;
}

export class UpdateJobDto {
  @ApiPropertyOptional({ example: 'Principal Cloud Security Architect' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  title?: string;

  @ApiPropertyOptional({ example: 'Application Security' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  department?: string;

  @ApiPropertyOptional({ example: 'Remote / Hybrid' })
  @IsOptional()
  @IsString()
  @MaxLength(150)
  location?: string;

  @ApiPropertyOptional({ enum: EmploymentType })
  @IsOptional()
  @IsEnum(EmploymentType)
  employmentType?: EmploymentType;

  @ApiPropertyOptional({ enum: JobStatus })
  @IsOptional()
  @IsEnum(JobStatus)
  status?: JobStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  requirements?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  salaryMin?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  salaryMax?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(10)
  currency?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  headcount?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  hiringManagerId?: string;
}

// ============================================================================
// CANDIDATES & KANBAN PIPELINE DTOs
// ============================================================================

export class ListCandidatesQueryDto {
  @ApiPropertyOptional({ description: 'Filter by AtsJob ID' })
  @IsOptional()
  @IsString()
  jobId?: string;

  @ApiPropertyOptional({ enum: CandidateStage })
  @IsOptional()
  @IsEnum(CandidateStage)
  stage?: CandidateStage;

  @ApiPropertyOptional({ description: 'Search by candidate name, email, or source' })
  @IsOptional()
  @IsString()
  search?: string;
}

export class CreateCandidateDto {
  @ApiProperty({ description: 'Target Job Opening ID' })
  @IsString()
  @IsNotEmpty()
  jobId!: string;

  @ApiProperty({ example: 'Elena' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  firstName!: string;

  @ApiProperty({ example: 'Rostova' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  lastName!: string;

  @ApiProperty({ example: 'elena.rostova@example.com' })
  @IsEmail()
  email!: string;

  @ApiPropertyOptional({ example: '+1-555-0148' })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  phone?: string;

  @ApiPropertyOptional({ example: 'https://linkedin.com/in/elena-rostova' })
  @IsOptional()
  @IsString()
  linkedinUrl?: string;

  @ApiPropertyOptional({ example: 'https://github.com/erostova' })
  @IsOptional()
  @IsString()
  portfolioUrl?: string;

  @ApiPropertyOptional({ example: 'LinkedIn' })
  @IsOptional()
  @IsString()
  source?: string;

  @ApiPropertyOptional({ enum: CandidateStage, default: CandidateStage.APPLIED })
  @IsOptional()
  @IsEnum(CandidateStage)
  stage?: CandidateStage;

  @ApiPropertyOptional({ example: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  stageOrder?: number;

  @ApiPropertyOptional({ example: 'Published research on OAuth2 token binding.' })
  @IsOptional()
  @IsString()
  notes?: string;

  @ApiPropertyOptional({ description: 'Assigned Recruiter User ID' })
  @IsOptional()
  @IsString()
  assignedRecruiterId?: string;

  @ApiPropertyOptional({ description: 'Existing StoredFile ID for CV/Resume' })
  @IsOptional()
  @IsString()
  resumeFileId?: string;

  @ApiPropertyOptional({ description: 'Existing StoredFile ID for NDA' })
  @IsOptional()
  @IsString()
  ndaFileId?: string;

  @ApiPropertyOptional({ example: 'elena_rostova_cv.pdf' })
  @IsOptional()
  @IsString()
  resumeFileName?: string;

  @ApiPropertyOptional({ example: 'application/pdf' })
  @IsOptional()
  @IsString()
  resumeMimeType?: string;

  @ApiPropertyOptional({ description: 'Base64-encoded CV/Resume file bytes for inline upload' })
  @IsOptional()
  @IsString()
  resumeBase64?: string;

  @ApiPropertyOptional({ example: 'elena_rostova_nda.pdf' })
  @IsOptional()
  @IsString()
  ndaFileName?: string;

  @ApiPropertyOptional({ example: 'application/pdf' })
  @IsOptional()
  @IsString()
  ndaMimeType?: string;

  @ApiPropertyOptional({ description: 'Base64-encoded NDA file bytes for inline upload' })
  @IsOptional()
  @IsString()
  ndaBase64?: string;
}

export class UpdateCandidateDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  firstName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  lastName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEmail()
  email?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(50)
  phone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  linkedinUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  portfolioUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  source?: string;

  @ApiPropertyOptional({ enum: CandidateStage })
  @IsOptional()
  @IsEnum(CandidateStage)
  stage?: CandidateStage;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  stageOrder?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  assignedRecruiterId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  resumeFileId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  ndaFileId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  resumeFileName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  resumeMimeType?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  resumeBase64?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  ndaFileName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  ndaMimeType?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  ndaBase64?: string;
}

export class UpdateCandidateStageDto {
  @ApiProperty({ enum: CandidateStage, example: CandidateStage.INTERVIEW })
  @IsEnum(CandidateStage)
  stage!: CandidateStage;

  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @IsInt()
  @Min(0)
  stageOrder?: number;

  @ApiPropertyOptional({ example: 'Passed technical screening' })
  @IsOptional()
  @IsString()
  notes?: string;
}

// ============================================================================
// INTERVIEWS & SCORECARDS DTOs
// ============================================================================

export class CreateInterviewDto {
  @ApiPropertyOptional({
    description: 'Interviewer User ID (defaults to authenticated user if omitted)',
  })
  @IsOptional()
  @IsString()
  interviewerId?: string;

  @ApiProperty({ example: 'Technical Architecture & Threat Modeling Deep-Dive' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  title!: string;

  @ApiPropertyOptional({ example: 1, default: 1 })
  @IsOptional()
  @IsInt()
  @Min(1)
  round?: number;

  @ApiProperty({ example: '2026-12-10T14:00:00.000Z' })
  @IsDateString()
  scheduledStart!: string;

  @ApiProperty({ example: '2026-12-10T15:00:00.000Z' })
  @IsDateString()
  scheduledEnd!: string;

  @ApiPropertyOptional({ example: 'UTC', default: 'UTC' })
  @IsOptional()
  @IsString()
  timezone?: string;

  @ApiPropertyOptional({ example: 'Google Meet' })
  @IsOptional()
  @IsString()
  location?: string;

  @ApiPropertyOptional({ example: 'https://meet.google.com/sec-ops-mock' })
  @IsOptional()
  @IsString()
  meetingUrl?: string;

  @ApiPropertyOptional({ example: 'Focus on OWASP API Security Top 10 and distributed IAM.' })
  @IsOptional()
  @IsString()
  notes?: string;
}

export class CreateScorecardDto {
  @ApiProperty({ example: 5, minimum: 1, maximum: 5 })
  @IsInt()
  @Min(1)
  @Max(5)
  technicalScore!: number;

  @ApiProperty({ example: 4, minimum: 1, maximum: 5 })
  @IsInt()
  @Min(1)
  @Max(5)
  communicationScore!: number;

  @ApiProperty({ example: 5, minimum: 1, maximum: 5 })
  @IsInt()
  @Min(1)
  @Max(5)
  problemSolvingScore!: number;

  @ApiProperty({ example: 4, minimum: 1, maximum: 5 })
  @IsInt()
  @Min(1)
  @Max(5)
  cultureFitScore!: number;

  @ApiProperty({ enum: HireRecommendation, example: HireRecommendation.STRONG_HIRE })
  @IsEnum(HireRecommendation)
  recommendation!: HireRecommendation;

  @ApiPropertyOptional({ example: 'Deep expertise in zero-trust IAM and threat modeling.' })
  @IsOptional()
  @IsString()
  strengths?: string;

  @ApiPropertyOptional({ example: 'Limited hands-on Rust experience, strong in Go/TS.' })
  @IsOptional()
  @IsString()
  concerns?: string;

  @ApiPropertyOptional({ example: 'Strong hire for Senior AppSec team.' })
  @IsOptional()
  @IsString()
  feedback?: string;
}

// ============================================================================
// OFFERS & ONBOARDING DTOs
// ============================================================================

export class CreateOfferDto {
  @ApiProperty({ example: 'Senior Application Security Engineer' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  title!: string;

  @ApiProperty({ example: 165000 })
  @IsNumber()
  @Min(0)
  baseSalary!: number;

  @ApiPropertyOptional({ example: 'USD', default: 'USD' })
  @IsOptional()
  @IsString()
  @MaxLength(10)
  currency?: string;

  @ApiPropertyOptional({ example: 15000 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  signingBonus?: number;

  @ApiPropertyOptional({ example: '0.15% RSU over 4 years' })
  @IsOptional()
  @IsString()
  equity?: string;

  @ApiProperty({ example: '2027-01-15T00:00:00.000Z' })
  @IsDateString()
  startDate!: string;

  @ApiPropertyOptional({ example: '2026-12-31T23:59:59.000Z' })
  @IsOptional()
  @IsDateString()
  expiresAt?: string;

  @ApiPropertyOptional({
    example: 'Standard full-time employment agreement, confidentiality & IP assignment NDA.',
  })
  @IsOptional()
  @IsString()
  terms?: string;

  @ApiPropertyOptional({ description: 'Optional target RBAC Role ID' })
  @IsOptional()
  @IsString()
  offeredRoleId?: string;

  @ApiPropertyOptional({ description: 'Optional target RBAC Role name (e.g. DEVELOPER)' })
  @IsOptional()
  @IsString()
  offeredRoleName?: string;
}

export class ListOffersQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  candidateId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  jobId?: string;

  @ApiPropertyOptional({ enum: OfferStatus })
  @IsOptional()
  @IsEnum(OfferStatus)
  status?: OfferStatus;
}

export class OnboardCandidateDto {
  @ApiPropertyOptional({
    example: 'DEVELOPER',
    description: 'Target RBAC role name to assign to the newly created internal User',
  })
  @IsOptional()
  @IsString()
  roleName?: string;

  @ApiPropertyOptional({
    description: 'Optional RBAC Role ID (alternative to roleName)',
  })
  @IsOptional()
  @IsString()
  roleId?: string;

  @ApiPropertyOptional({
    example: 'WelcomeSecOps123!',
    description: 'Initial temporary password (defaults to WelcomeSecOps123!)',
  })
  @IsOptional()
  @IsString()
  @MinLength(8)
  temporaryPassword?: string;

  @ApiPropertyOptional({ description: 'Optional department override' })
  @IsOptional()
  @IsString()
  department?: string;

  @ApiPropertyOptional({ description: 'Optional job title override' })
  @IsOptional()
  @IsString()
  jobTitle?: string;
}
