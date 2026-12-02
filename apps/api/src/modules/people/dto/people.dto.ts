import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  AccessLevel,
  CandidateStage,
  DocumentCategory,
  DocumentStatus,
  EmploymentType,
  HireRecommendation,
  JobStatus,
  OfferStatus,
  RequisitionStatus,
} from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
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
// 1. HEADCOUNT REQUISITION DTOs (/ws/people/requisitions)
// ============================================================================

export class ListRequisitionsQueryDto {
  @ApiPropertyOptional({ description: 'Filter by Department ID or code' })
  @IsOptional()
  @IsString()
  department?: string;

  @ApiPropertyOptional({ enum: RequisitionStatus })
  @IsOptional()
  @IsEnum(RequisitionStatus)
  status?: RequisitionStatus;

  @ApiPropertyOptional({ description: 'Search by requisition code, title, or justification' })
  @IsOptional()
  @IsString()
  search?: string;
}

export class CreateRequisitionDto {
  @ApiPropertyOptional({
    example: 'REQ-2026-SEC-03',
    description: 'Unique requisition code (auto-generated if omitted)',
  })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  code?: string;

  @ApiProperty({ example: 'Staff Cloud Security & GitOps Engineer' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  title!: string;

  @ApiPropertyOptional({ description: 'Target Department UUID' })
  @IsOptional()
  @IsString()
  departmentId?: string;

  @ApiPropertyOptional({ example: 'CYBER-SEC', description: 'Target Department Code' })
  @IsOptional()
  @IsString()
  departmentCode?: string;

  @ApiPropertyOptional({ description: 'Target RBAC Role UUID' })
  @IsOptional()
  @IsString()
  targetRoleId?: string;

  @ApiPropertyOptional({ example: 'PENTESTER', description: 'Target RBAC Role Name' })
  @IsOptional()
  @IsString()
  targetRoleName?: string;

  @ApiPropertyOptional({ enum: EmploymentType, default: EmploymentType.FULL_TIME })
  @IsOptional()
  @IsEnum(EmploymentType)
  employmentType?: EmploymentType;

  @ApiPropertyOptional({ example: 2, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  headcount?: number;

  @ApiPropertyOptional({ example: 145000 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  budgetMin?: number;

  @ApiPropertyOptional({ example: 185000 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  budgetMax?: number;

  @ApiPropertyOptional({ example: 'USD', default: 'USD' })
  @IsOptional()
  @IsString()
  @MaxLength(10)
  currency?: string;

  @ApiPropertyOptional({ example: 'HIGH', default: 'HIGH' })
  @IsOptional()
  @IsString()
  @MaxLength(24)
  priority?: string;

  @ApiPropertyOptional({ enum: RequisitionStatus, default: RequisitionStatus.OPEN })
  @IsOptional()
  @IsEnum(RequisitionStatus)
  status?: RequisitionStatus;

  @ApiPropertyOptional({
    example: 'Expand SAST security gate automation and red-team coverage.',
  })
  @IsOptional()
  @IsString()
  justification?: string;

  @ApiPropertyOptional({ example: '2027-01-15T00:00:00.000Z' })
  @IsOptional()
  @IsDateString()
  targetStartDate?: string;
}

export class UpdateRequisitionDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  departmentId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  targetRoleId?: string;

  @ApiPropertyOptional({ enum: EmploymentType })
  @IsOptional()
  @IsEnum(EmploymentType)
  employmentType?: EmploymentType;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  headcount?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  filledCount?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  budgetMin?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  budgetMax?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(10)
  currency?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(24)
  priority?: string;

  @ApiPropertyOptional({ enum: RequisitionStatus })
  @IsOptional()
  @IsEnum(RequisitionStatus)
  status?: RequisitionStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  justification?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  targetStartDate?: string;
}

export class PublishRequisitionJobDto {
  @ApiPropertyOptional({ example: 'Hybrid / Remote' })
  @IsOptional()
  @IsString()
  location?: string;

  @ApiPropertyOptional({ example: 'Lead security engineering and DevSecOps initiatives.' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ example: '5+ years TypeScript/Go, Kubernetes, OWASP ASVS.' })
  @IsOptional()
  @IsString()
  requirements?: string;
}

// ============================================================================
// 2. PEOPLE ATS & KANBAN DTOs (/ws/people/ats)
// ============================================================================

export class PeopleCreateJobDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  code?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  requisitionId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  departmentId?: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  title!: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  department!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  location?: string;

  @ApiPropertyOptional({ enum: EmploymentType })
  @IsOptional()
  @IsEnum(EmploymentType)
  employmentType?: EmploymentType;

  @ApiPropertyOptional({ enum: JobStatus })
  @IsOptional()
  @IsEnum(JobStatus)
  status?: JobStatus;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  description!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  requirements?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  salaryMin?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  salaryMax?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  currency?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  headcount?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  hiringManagerId?: string;
}

export class PeopleListCandidatesQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  jobId?: string;

  @ApiPropertyOptional({ enum: CandidateStage })
  @IsOptional()
  @IsEnum(CandidateStage)
  stage?: CandidateStage;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  search?: string;
}

export class PeopleCreateCandidateDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  jobId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  requisitionId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  targetDepartmentId?: string;

  @ApiProperty({ example: 'Linh' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  firstName!: string;

  @ApiProperty({ example: 'Pham' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  lastName!: string;

  @ApiProperty({ example: 'linh.pham@example.com' })
  @IsEmail()
  email!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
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

  @ApiPropertyOptional({ enum: CandidateStage, default: CandidateStage.APPLIED })
  @IsOptional()
  @IsEnum(CandidateStage)
  stage?: CandidateStage;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;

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
  resumeMarkdown?: string;
}

export class PeopleUpdateStageDto {
  @ApiProperty({ enum: CandidateStage })
  @IsEnum(CandidateStage)
  stage!: CandidateStage;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  stageOrder?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;
}

export class PeopleScheduleInterviewDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  interviewerId?: string;

  @ApiProperty({ example: 'Technical AppSec & GitOps Panel Interview' })
  @IsString()
  @IsNotEmpty()
  title!: string;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  round?: number;

  @ApiProperty({ example: '2026-12-15T09:00:00.000Z' })
  @IsDateString()
  scheduledStart!: string;

  @ApiProperty({ example: '2026-12-15T10:00:00.000Z' })
  @IsDateString()
  scheduledEnd!: string;

  @ApiPropertyOptional({ default: 'UTC' })
  @IsOptional()
  @IsString()
  timezone?: string;

  @ApiPropertyOptional({ default: 'Google Meet' })
  @IsOptional()
  @IsString()
  location?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  meetingUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;
}

export class PeopleSubmitScorecardDto {
  @ApiProperty({ minimum: 1, maximum: 5 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(5)
  technicalScore!: number;

  @ApiProperty({ minimum: 1, maximum: 5 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(5)
  communicationScore!: number;

  @ApiProperty({ minimum: 1, maximum: 5 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(5)
  problemSolvingScore!: number;

  @ApiProperty({ minimum: 1, maximum: 5 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(5)
  cultureFitScore!: number;

  @ApiProperty({ enum: HireRecommendation })
  @IsEnum(HireRecommendation)
  recommendation!: HireRecommendation;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  strengths?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  concerns?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  feedback?: string;
}

export class PeopleCreateOfferDto {
  @ApiProperty({ example: 'Senior Application Security Engineer' })
  @IsString()
  @IsNotEmpty()
  title!: string;

  @ApiProperty({ example: 165000 })
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  baseSalary!: number;

  @ApiPropertyOptional({ default: 'USD' })
  @IsOptional()
  @IsString()
  currency?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  signingBonus?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  equity?: string;

  @ApiProperty({ example: '2027-01-15T00:00:00.000Z' })
  @IsDateString()
  startDate!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  expiresAt?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  terms?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  targetDepartmentId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  offeredRoleId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  offeredRoleName?: string;
}

// ============================================================================
// 3. ATOMIC EMPLOYEE ONBOARDING DTOs (/ws/people/onboarding)
// ============================================================================

export class PeopleOnboardCandidateDto {
  @ApiPropertyOptional({
    example: 'CYBER-SEC',
    description: 'Target Corporate Department code (maps to DepartmentMember + Gitea Org)',
  })
  @IsOptional()
  @IsString()
  departmentCode?: string;

  @ApiPropertyOptional({ description: 'Target Corporate Department UUID' })
  @IsOptional()
  @IsString()
  departmentId?: string;

  @ApiPropertyOptional({
    example: 'PENTESTER',
    description: 'Target RBAC Role name to assign to new User',
  })
  @IsOptional()
  @IsString()
  roleName?: string;

  @ApiPropertyOptional({ description: 'Target RBAC Role UUID' })
  @IsOptional()
  @IsString()
  roleId?: string;

  @ApiPropertyOptional({
    example: 'WelcomeSecOps123!',
    description: 'Initial temporary password for Portal & Gitea account',
  })
  @IsOptional()
  @IsString()
  @MinLength(8)
  temporaryPassword?: string;

  @ApiPropertyOptional({ example: 'jordan-taylor', description: 'Optional Gitea username hint' })
  @IsOptional()
  @IsString()
  giteaUsername?: string;

  @ApiPropertyOptional({ example: 'Senior Application Security Engineer' })
  @IsOptional()
  @IsString()
  jobTitle?: string;
}

// ============================================================================
// 4. CORPORATE DMS & HANDBOOK SYNC DTOs (/ws/people/dms)
// ============================================================================

export class SyncHandbookDto {
  @ApiPropertyOptional({ example: 'main', default: 'main' })
  @IsOptional()
  @IsString()
  branch?: string;

  @ApiPropertyOptional({
    example: 'chapters/01-security-and-acceptable-use.md',
    default: 'chapters/01-security-and-acceptable-use.md',
  })
  @IsOptional()
  @IsString()
  filePath?: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  submitForApproval?: boolean;
}

export class PeopleListDmsDocsQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  folderId?: string;

  @ApiPropertyOptional({ enum: DocumentCategory })
  @IsOptional()
  @IsEnum(DocumentCategory)
  category?: DocumentCategory;

  @ApiPropertyOptional({ enum: DocumentStatus })
  @IsOptional()
  @IsEnum(DocumentStatus)
  status?: DocumentStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  search?: string;
}

export class PeopleCreateDmsFolderDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  parentId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  department?: string;
}

export class PeopleCreateDmsDocDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  title!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  code?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  folderId?: string | null;

  @ApiPropertyOptional({ enum: DocumentCategory })
  @IsOptional()
  @IsEnum(DocumentCategory)
  category?: DocumentCategory;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  fileName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  mimeType?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  contentMarkdown?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  base64Content?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  versionLabel?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  changeLog?: string;
}

export class PeopleUploadDmsVersionDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  fileName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  mimeType?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  versionLabel?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  contentMarkdown?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  base64Content?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  changeLog?: string;
}

export class PeoplePublishDmsDocDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  versionId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  versionNumber?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  summary?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  workflowCode?: string;
}

export class PeopleGrantDmsAclDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  userId!: string;

  @ApiProperty({ enum: AccessLevel })
  @IsEnum(AccessLevel)
  accessLevel!: AccessLevel;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  expiresAt?: string;
}

export class ListPeopleOffersQueryDto {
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
