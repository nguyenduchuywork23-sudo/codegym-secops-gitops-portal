-- CreateEnum
CREATE TYPE "DepartmentMemberRole" AS ENUM ('HEAD', 'LEAD', 'MEMBER', 'AUDITOR', 'GUEST');

-- CreateEnum
CREATE TYPE "NotificationType" AS ENUM ('SLA_BREACH', 'PR_MENTION', 'APPROVAL_PENDING', 'APPROVAL_DECIDED', 'PIPELINE_FAILED', 'DEPLOYMENT_STATUS', 'ONBOARDING', 'SYSTEM');

-- CreateEnum
CREATE TYPE "AccessLevel" AS ENUM ('READ', 'WRITE', 'ADMIN');

-- CreateEnum
CREATE TYPE "ApprovalEntityType" AS ENUM ('OFFER', 'DOCUMENT', 'VULN_EXCEPTION', 'DEPLOYMENT');

-- CreateEnum
CREATE TYPE "ApprovalStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "ApprovalAction" AS ENUM ('SUBMIT', 'APPROVE', 'REJECT', 'CANCEL');

-- CreateEnum
CREATE TYPE "GitRepoKind" AS ENUM ('APPLICATION', 'INFRA_GITOPS', 'SECURITY_RULES', 'QA_AUTOMATION', 'CORP_DOCS');

-- CreateEnum
CREATE TYPE "PullRequestStatus" AS ENUM ('OPEN', 'MERGED', 'CLOSED', 'DRAFT');

-- CreateEnum
CREATE TYPE "PrReviewState" AS ENUM ('APPROVED', 'CHANGES_REQUESTED', 'COMMENTED');

-- CreateEnum
CREATE TYPE "GateStatus" AS ENUM ('PENDING', 'PASSED', 'BLOCKED');

-- CreateEnum
CREATE TYPE "PipelineTrigger" AS ENUM ('PUSH', 'PULL_REQUEST', 'MANUAL', 'ROLLBACK', 'SCHEDULE');

-- CreateEnum
CREATE TYPE "PipelineStatus" AS ENUM ('PENDING', 'QUEUED', 'RUNNING', 'LINT_BUILD', 'UNIT_TEST', 'SECURITY_SCAN', 'AWAITING_APPROVAL', 'DEPLOYING', 'SUCCESS', 'FAILED', 'BLOCKED_GATE', 'CANCELLED', 'ROLLED_BACK');

-- CreateEnum
CREATE TYPE "DeployEnvironment" AS ENUM ('DEV', 'STAGING', 'UAT', 'PRODUCTION');

-- CreateEnum
CREATE TYPE "SystemSyncStatus" AS ENUM ('SYNCED', 'OUT_OF_SYNC', 'SYNCING', 'DEGRADED', 'ROLLING_BACK');

-- CreateEnum
CREATE TYPE "SystemHealthStatus" AS ENUM ('HEALTHY', 'WARNING', 'CRITICAL', 'OFFLINE');

-- CreateEnum
CREATE TYPE "DeploymentStatus" AS ENUM ('PENDING_APPROVAL', 'READY', 'IN_PROGRESS', 'SUCCEEDED', 'FAILED', 'ROLLED_BACK');

-- CreateEnum
CREATE TYPE "ReleaseTrainStatus" AS ENUM ('PLANNED', 'FROZEN', 'TESTING', 'READY_FOR_DEPLOY', 'RELEASED', 'ABORTED');

-- CreateEnum
CREATE TYPE "TestSuiteType" AS ENUM ('UNIT', 'INTEGRATION', 'E2E_PLAYWRIGHT', 'SECURITY_DAST', 'PERFORMANCE');

-- CreateEnum
CREATE TYPE "TestRunStatus" AS ENUM ('RUNNING', 'PASSED', 'FAILED', 'FLAKY', 'ABORTED');

-- CreateEnum
CREATE TYPE "QaDefectStatus" AS ENUM ('OPEN', 'TRIAGED', 'IN_PROGRESS', 'FIXED_IN_PR', 'VERIFIED', 'WONT_FIX');

-- CreateEnum
CREATE TYPE "QaSignOffStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'REVOKED');

-- CreateEnum
CREATE TYPE "RequisitionStatus" AS ENUM ('DRAFT', 'OPEN', 'APPROVED', 'ON_HOLD', 'FILLED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "EmploymentType" AS ENUM ('FULL_TIME', 'PART_TIME', 'CONTRACT', 'INTERNSHIP');

-- CreateEnum
CREATE TYPE "JobStatus" AS ENUM ('DRAFT', 'OPEN', 'PAUSED', 'CLOSED');

-- CreateEnum
CREATE TYPE "CandidateStage" AS ENUM ('APPLIED', 'SCREENING', 'INTERVIEW', 'OFFER_PENDING', 'OFFERED', 'OFFER', 'HIRED', 'REJECTED');

-- CreateEnum
CREATE TYPE "InterviewStatus" AS ENUM ('SCHEDULED', 'COMPLETED', 'CANCELLED', 'NO_SHOW');

-- CreateEnum
CREATE TYPE "CalendarSyncStatus" AS ENUM ('PENDING', 'SYNCED', 'MOCK_SYNCED', 'FAILED');

-- CreateEnum
CREATE TYPE "HireRecommendation" AS ENUM ('STRONG_HIRE', 'HIRE', 'NO_HIRE', 'STRONG_NO_HIRE');

-- CreateEnum
CREATE TYPE "OfferStatus" AS ENUM ('DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'REJECTED', 'SENT', 'ACCEPTED', 'DECLINED');

-- CreateEnum
CREATE TYPE "VulnProjectStatus" AS ENUM ('PLANNING', 'ACTIVE', 'RETESTING', 'COMPLETED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "VulnProjectRole" AS ENUM ('LEAD', 'PENTESTER', 'DEVELOPER', 'VIEWER');

-- CreateEnum
CREATE TYPE "VulnSeverity" AS ENUM ('CRITICAL', 'HIGH', 'MEDIUM', 'LOW', 'INFO');

-- CreateEnum
CREATE TYPE "VulnStatus" AS ENUM ('DRAFT', 'OPEN', 'IN_PROGRESS', 'READY_FOR_RETEST', 'CLOSED', 'RISK_ACCEPTED');

-- CreateEnum
CREATE TYPE "DocumentCategory" AS ENUM ('POLICY', 'REPORT', 'CONTRACT', 'NDA', 'CV', 'SOP', 'HANDBOOK', 'OTHER');

-- CreateEnum
CREATE TYPE "DocumentStatus" AS ENUM ('DRAFT', 'PENDING_APPROVAL', 'PUBLISHED', 'REJECTED', 'ARCHIVED');

-- CreateTable
CREATE TABLE "departments" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "workspace_path" TEXT NOT NULL,
    "gitea_org_name" TEXT NOT NULL,
    "gitea_org_id" INTEGER,
    "description" TEXT,
    "head_user_id" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "departments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "department_members" (
    "id" TEXT NOT NULL,
    "department_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "member_role" "DepartmentMemberRole" NOT NULL DEFAULT 'MEMBER',
    "is_primary" BOOLEAN NOT NULL DEFAULT false,
    "title" TEXT,
    "joined_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "department_members_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL,
    "employee_code" TEXT,
    "email" TEXT NOT NULL,
    "password_hash" TEXT,
    "full_name" TEXT NOT NULL,
    "avatar_url" TEXT,
    "department" TEXT,
    "primary_department_id" TEXT,
    "job_title" TEXT,
    "gitea_username" TEXT,
    "gitea_user_id" INTEGER,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "email_verified" BOOLEAN NOT NULL DEFAULT false,
    "google_id" TEXT,
    "github_id" TEXT,
    "totp_secret" TEXT,
    "totp_enabled" BOOLEAN NOT NULL DEFAULT false,
    "totp_backup_codes" JSONB,
    "last_login_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sessions" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "refresh_token_hash" TEXT NOT NULL,
    "family_id" TEXT NOT NULL,
    "user_agent" TEXT,
    "device_name" TEXT,
    "ip_address" TEXT,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "last_used_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revoked_at" TIMESTAMP(3),
    "revoked_reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "personal_access_tokens" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "token_prefix" TEXT NOT NULL,
    "token_hash" TEXT NOT NULL,
    "gitea_token_id" INTEGER,
    "scopes" TEXT[],
    "last_used_at" TIMESTAMP(3),
    "expires_at" TIMESTAMP(3),
    "revoked_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "personal_access_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "department_id" TEXT,
    "type" "NotificationType" NOT NULL DEFAULT 'SYSTEM',
    "severity" TEXT NOT NULL DEFAULT 'INFO',
    "title" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "link_url" TEXT,
    "entity_type" TEXT,
    "entity_id" TEXT,
    "is_read" BOOLEAN NOT NULL DEFAULT false,
    "read_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "roles" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "display_name" TEXT NOT NULL,
    "description" TEXT,
    "default_department_code" TEXT,
    "is_system" BOOLEAN NOT NULL DEFAULT false,
    "is_privileged" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "roles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "permissions" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "module" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "description" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "permissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "role_permissions" (
    "id" TEXT NOT NULL,
    "role_id" TEXT NOT NULL,
    "permission_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "role_permissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_roles" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "role_id" TEXT NOT NULL,
    "department_id" TEXT,
    "assigned_by_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "user_roles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "resource_acls" (
    "id" TEXT NOT NULL,
    "resource_type" TEXT NOT NULL,
    "resource_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "department_id" TEXT,
    "access_level" "AccessLevel" NOT NULL DEFAULT 'READ',
    "granted_by_id" TEXT,
    "expires_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "resource_acls_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "approval_workflows" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "entity_type" "ApprovalEntityType" NOT NULL,
    "department_id" TEXT,
    "description" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "steps" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "approval_workflows_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "approval_steps" (
    "id" TEXT NOT NULL,
    "workflow_id" TEXT NOT NULL,
    "step_order" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "required_role" TEXT,
    "department_code" TEXT,
    "approver_user_id" TEXT,
    "require_qa_sign_off" BOOLEAN NOT NULL DEFAULT false,
    "min_approvals" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "approval_steps_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "approval_requests" (
    "id" TEXT NOT NULL,
    "workflow_id" TEXT NOT NULL,
    "department_id" TEXT,
    "entity_type" "ApprovalEntityType" NOT NULL,
    "entity_id" TEXT NOT NULL,
    "title" TEXT,
    "summary" TEXT,
    "current_step" INTEGER NOT NULL DEFAULT 1,
    "total_steps" INTEGER NOT NULL DEFAULT 1,
    "status" "ApprovalStatus" NOT NULL DEFAULT 'PENDING',
    "requester_id" TEXT NOT NULL,
    "context" JSONB,
    "decided_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "approval_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "approval_logs" (
    "id" TEXT NOT NULL,
    "request_id" TEXT NOT NULL,
    "step" INTEGER NOT NULL,
    "actor_id" TEXT NOT NULL,
    "action" "ApprovalAction" NOT NULL,
    "comment" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "approval_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "files" (
    "id" TEXT NOT NULL,
    "department_id" TEXT,
    "original_name" TEXT NOT NULL,
    "mime_type" TEXT NOT NULL,
    "bucket" TEXT NOT NULL,
    "current_version" INTEGER NOT NULL DEFAULT 1,
    "size_bytes" INTEGER NOT NULL DEFAULT 0,
    "uploaded_by" TEXT NOT NULL,
    "module" TEXT,
    "entity_type" TEXT,
    "entity_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "files_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "file_versions" (
    "id" TEXT NOT NULL,
    "file_id" TEXT NOT NULL,
    "version_number" INTEGER NOT NULL,
    "version_label" TEXT NOT NULL DEFAULT 'v1.0',
    "s3_key" TEXT NOT NULL,
    "checksum" TEXT NOT NULL,
    "sha256" TEXT,
    "size_bytes" INTEGER NOT NULL DEFAULT 0,
    "mime_type" TEXT NOT NULL,
    "uploaded_by" TEXT NOT NULL,
    "change_note" TEXT,
    "is_uploaded" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "file_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" TEXT NOT NULL,
    "actor_id" TEXT,
    "department_id" TEXT,
    "ip_address" TEXT,
    "user_agent" TEXT,
    "method" TEXT,
    "path" TEXT,
    "action" TEXT NOT NULL,
    "entity_type" TEXT NOT NULL,
    "entity_id" TEXT,
    "status_code" INTEGER,
    "old_data" JSONB,
    "new_data" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "git_repositories" (
    "id" TEXT NOT NULL,
    "department_id" TEXT NOT NULL,
    "gitea_repo_id" INTEGER,
    "org_name" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "full_name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "description" TEXT,
    "repo_kind" "GitRepoKind" NOT NULL DEFAULT 'APPLICATION',
    "primary_language" TEXT,
    "language_stats" JSONB,
    "default_branch" TEXT NOT NULL DEFAULT 'main',
    "visibility" TEXT NOT NULL DEFAULT 'private',
    "clone_http_url" TEXT,
    "clone_ssh_url" TEXT,
    "web_url" TEXT,
    "latest_commit_sha" TEXT,
    "latest_commit_msg" TEXT,
    "latest_build_status" "PipelineStatus" NOT NULL DEFAULT 'SUCCESS',
    "is_archived" BOOLEAN NOT NULL DEFAULT false,
    "webhook_id" INTEGER,
    "webhook_secret" TEXT,
    "created_by_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "git_repositories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "git_pull_requests" (
    "id" TEXT NOT NULL,
    "repo_id" TEXT NOT NULL,
    "gitea_pr_number" INTEGER NOT NULL,
    "gitea_pr_id" INTEGER,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "source_branch" TEXT NOT NULL,
    "target_branch" TEXT NOT NULL DEFAULT 'main',
    "head_commit_sha" TEXT NOT NULL,
    "base_commit_sha" TEXT,
    "status" "PullRequestStatus" NOT NULL DEFAULT 'OPEN',
    "security_gate_status" "GateStatus" NOT NULL DEFAULT 'PENDING',
    "ci_status" "PipelineStatus" NOT NULL DEFAULT 'PENDING',
    "approvals_count" INTEGER NOT NULL DEFAULT 0,
    "is_mergeable" BOOLEAN NOT NULL DEFAULT true,
    "diff_stats" JSONB,
    "author_id" TEXT NOT NULL,
    "merged_by_id" TEXT,
    "merged_at" TIMESTAMP(3),
    "closed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "git_pull_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "git_pr_reviews" (
    "id" TEXT NOT NULL,
    "pull_request_id" TEXT NOT NULL,
    "reviewer_id" TEXT NOT NULL,
    "state" "PrReviewState" NOT NULL DEFAULT 'COMMENTED',
    "body" TEXT NOT NULL,
    "commit_sha" TEXT,
    "file_path" TEXT,
    "line_number" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "git_pr_reviews_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cicd_pipelines" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "repo_id" TEXT NOT NULL,
    "pull_request_id" TEXT,
    "department_id" TEXT NOT NULL,
    "trigger_event" "PipelineTrigger" NOT NULL DEFAULT 'PUSH',
    "branch" TEXT NOT NULL DEFAULT 'main',
    "commit_sha" TEXT NOT NULL,
    "commit_message" TEXT,
    "status" "PipelineStatus" NOT NULL DEFAULT 'QUEUED',
    "stages" JSONB NOT NULL,
    "logs_text" TEXT,
    "artifact_file_id" TEXT,
    "security_findings_count" INTEGER NOT NULL DEFAULT 0,
    "duration_seconds" INTEGER,
    "triggered_by_id" TEXT,
    "started_at" TIMESTAMP(3),
    "finished_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "cicd_pipelines_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "security_gate_policies" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "department_id" TEXT,
    "rule_repo_id" TEXT,
    "max_critical_vulns" INTEGER NOT NULL DEFAULT 0,
    "max_high_vulns" INTEGER NOT NULL DEFAULT 0,
    "block_pr_merge" BOOLEAN NOT NULL DEFAULT true,
    "block_prod_deploy" BOOLEAN NOT NULL DEFAULT true,
    "require_sast_pass" BOOLEAN NOT NULL DEFAULT true,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "security_gate_policies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "managed_systems" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "department_id" TEXT NOT NULL,
    "governing_repo_id" TEXT NOT NULL,
    "gitops_repo_id" TEXT,
    "environment" "DeployEnvironment" NOT NULL DEFAULT 'PRODUCTION',
    "target_branch" TEXT NOT NULL DEFAULT 'main',
    "desired_commit_sha" TEXT NOT NULL,
    "live_commit_sha" TEXT NOT NULL,
    "sync_status" "SystemSyncStatus" NOT NULL DEFAULT 'SYNCED',
    "health_status" "SystemHealthStatus" NOT NULL DEFAULT 'HEALTHY',
    "endpoint_url" TEXT,
    "owner_id" TEXT NOT NULL,
    "last_synced_at" TIMESTAMP(3),
    "resource_metrics" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "managed_systems_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "system_deployments" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "system_id" TEXT NOT NULL,
    "pipeline_id" TEXT,
    "release_train_id" TEXT,
    "qa_sign_off_id" TEXT,
    "approval_request_id" TEXT,
    "environment" "DeployEnvironment" NOT NULL DEFAULT 'PRODUCTION',
    "version_tag" TEXT,
    "commit_sha" TEXT NOT NULL,
    "previous_commit_sha" TEXT,
    "status" "DeploymentStatus" NOT NULL DEFAULT 'PENDING_APPROVAL',
    "is_rollback" BOOLEAN NOT NULL DEFAULT false,
    "rollback_of_id" TEXT,
    "notes" TEXT,
    "deployed_by_id" TEXT NOT NULL,
    "deployed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "system_deployments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "release_trains" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "version_tag" TEXT NOT NULL,
    "department_id" TEXT NOT NULL,
    "target_system_id" TEXT,
    "repo_id" TEXT,
    "release_branch" TEXT NOT NULL DEFAULT 'release/main',
    "candidate_commit_sha" TEXT,
    "status" "ReleaseTrainStatus" NOT NULL DEFAULT 'PLANNED',
    "freeze_at" TIMESTAMP(3),
    "planned_release_at" TIMESTAMP(3) NOT NULL,
    "released_at" TIMESTAMP(3),
    "notes" TEXT,
    "manager_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "release_trains_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "test_suite_runs" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "release_train_id" TEXT,
    "repo_id" TEXT NOT NULL,
    "pipeline_id" TEXT,
    "suite_name" TEXT NOT NULL,
    "suite_type" "TestSuiteType" NOT NULL DEFAULT 'E2E_PLAYWRIGHT',
    "commit_sha" TEXT NOT NULL,
    "environment" "DeployEnvironment" NOT NULL DEFAULT 'STAGING',
    "status" "TestRunStatus" NOT NULL DEFAULT 'RUNNING',
    "total_tests" INTEGER NOT NULL DEFAULT 0,
    "passed_tests" INTEGER NOT NULL DEFAULT 0,
    "failed_tests" INTEGER NOT NULL DEFAULT 0,
    "skipped_tests" INTEGER NOT NULL DEFAULT 0,
    "coverage_percent" DOUBLE PRECISION,
    "duration_ms" INTEGER,
    "report_file_id" TEXT,
    "triggered_by_id" TEXT NOT NULL,
    "executed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "test_suite_runs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "qa_defects" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "release_train_id" TEXT,
    "test_suite_run_id" TEXT,
    "repo_id" TEXT,
    "pull_request_id" TEXT,
    "commit_sha" TEXT,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "steps_to_reproduce" TEXT,
    "severity" "VulnSeverity" NOT NULL DEFAULT 'MEDIUM',
    "status" "QaDefectStatus" NOT NULL DEFAULT 'OPEN',
    "is_blocker" BOOLEAN NOT NULL DEFAULT false,
    "evidence_file_id" TEXT,
    "reporter_id" TEXT NOT NULL,
    "assignee_id" TEXT,
    "resolved_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "qa_defects_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "qa_sign_offs" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "release_train_id" TEXT NOT NULL,
    "target_system_id" TEXT,
    "commit_sha" TEXT NOT NULL,
    "status" "QaSignOffStatus" NOT NULL DEFAULT 'PENDING',
    "checklist_items" JSONB NOT NULL,
    "all_checks_passed" BOOLEAN NOT NULL DEFAULT false,
    "decision_notes" TEXT,
    "signed_off_by_id" TEXT,
    "signed_off_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "qa_sign_offs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "job_requisitions" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "department_id" TEXT NOT NULL,
    "target_role_id" TEXT,
    "requested_by_id" TEXT NOT NULL,
    "approved_by_id" TEXT,
    "employment_type" "EmploymentType" NOT NULL DEFAULT 'FULL_TIME',
    "headcount" INTEGER NOT NULL DEFAULT 1,
    "filled_count" INTEGER NOT NULL DEFAULT 0,
    "budget_min" DOUBLE PRECISION,
    "budget_max" DOUBLE PRECISION,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "priority" TEXT NOT NULL DEFAULT 'HIGH',
    "status" "RequisitionStatus" NOT NULL DEFAULT 'OPEN',
    "justification" TEXT,
    "target_start_date" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "job_requisitions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ats_jobs" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "requisition_id" TEXT,
    "department_id" TEXT,
    "title" TEXT NOT NULL,
    "department" TEXT NOT NULL,
    "location" TEXT,
    "employment_type" "EmploymentType" NOT NULL DEFAULT 'FULL_TIME',
    "status" "JobStatus" NOT NULL DEFAULT 'DRAFT',
    "description" TEXT NOT NULL,
    "requirements" TEXT,
    "salary_min" DOUBLE PRECISION,
    "salary_max" DOUBLE PRECISION,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "headcount" INTEGER NOT NULL DEFAULT 1,
    "hiring_manager_id" TEXT,
    "created_by_id" TEXT NOT NULL,
    "published_at" TIMESTAMP(3),
    "closed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "ats_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ats_candidates" (
    "id" TEXT NOT NULL,
    "job_id" TEXT NOT NULL,
    "requisition_id" TEXT,
    "target_department_id" TEXT,
    "first_name" TEXT NOT NULL,
    "last_name" TEXT NOT NULL,
    "full_name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "phone" TEXT,
    "linkedin_url" TEXT,
    "portfolio_url" TEXT,
    "source" TEXT,
    "stage" "CandidateStage" NOT NULL DEFAULT 'APPLIED',
    "stage_order" INTEGER NOT NULL DEFAULT 0,
    "notes" TEXT,
    "resume_file_id" TEXT,
    "nda_file_id" TEXT,
    "assigned_recruiter_id" TEXT,
    "onboarded_user_id" TEXT,
    "gitea_access_granted" BOOLEAN NOT NULL DEFAULT false,
    "onboarded_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "ats_candidates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ats_interviews" (
    "id" TEXT NOT NULL,
    "candidate_id" TEXT NOT NULL,
    "interviewer_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "round" INTEGER NOT NULL DEFAULT 1,
    "scheduled_start" TIMESTAMP(3) NOT NULL,
    "scheduled_end" TIMESTAMP(3) NOT NULL,
    "timezone" TEXT NOT NULL DEFAULT 'UTC',
    "meeting_url" TEXT,
    "location" TEXT,
    "status" "InterviewStatus" NOT NULL DEFAULT 'SCHEDULED',
    "google_event_id" TEXT,
    "calendar_sync_status" "CalendarSyncStatus" NOT NULL DEFAULT 'PENDING',
    "calendar_sync_meta" JSONB,
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "ats_interviews_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ats_scorecards" (
    "id" TEXT NOT NULL,
    "interview_id" TEXT NOT NULL,
    "candidate_id" TEXT NOT NULL,
    "reviewer_id" TEXT NOT NULL,
    "technical_score" INTEGER NOT NULL,
    "communication_score" INTEGER NOT NULL,
    "problem_solving_score" INTEGER NOT NULL,
    "culture_fit_score" INTEGER NOT NULL,
    "overall_score" DOUBLE PRECISION NOT NULL,
    "recommendation" "HireRecommendation" NOT NULL,
    "strengths" TEXT,
    "concerns" TEXT,
    "feedback" TEXT,
    "submitted_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "ats_scorecards_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ats_offers" (
    "id" TEXT NOT NULL,
    "candidate_id" TEXT NOT NULL,
    "job_id" TEXT NOT NULL,
    "target_department_id" TEXT,
    "offered_role_id" TEXT,
    "title" TEXT NOT NULL,
    "base_salary" DOUBLE PRECISION NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "signing_bonus" DOUBLE PRECISION,
    "equity" TEXT,
    "start_date" TIMESTAMP(3) NOT NULL,
    "expires_at" TIMESTAMP(3),
    "terms" TEXT,
    "offer_letter_file_id" TEXT,
    "status" "OfferStatus" NOT NULL DEFAULT 'DRAFT',
    "approval_request_id" TEXT,
    "created_by_id" TEXT NOT NULL,
    "sent_at" TIMESTAMP(3),
    "responded_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "ats_offers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vuln_projects" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "department_id" TEXT,
    "repo_id" TEXT,
    "name" TEXT NOT NULL,
    "client_name" TEXT,
    "description" TEXT,
    "scope_assets" JSONB,
    "status" "VulnProjectStatus" NOT NULL DEFAULT 'PLANNING',
    "start_date" TIMESTAMP(3),
    "end_date" TIMESTAMP(3),
    "lead_id" TEXT NOT NULL,
    "dms_folder_id" TEXT,
    "created_by_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "vuln_projects_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vuln_project_members" (
    "id" TEXT NOT NULL,
    "project_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "project_role" "VulnProjectRole" NOT NULL DEFAULT 'PENTESTER',
    "added_by_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "vuln_project_members_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vulnerabilities" (
    "id" TEXT NOT NULL,
    "project_id" TEXT NOT NULL,
    "repo_id" TEXT,
    "pull_request_id" TEXT,
    "pipeline_id" TEXT,
    "commit_sha" TEXT,
    "file_path" TEXT,
    "code" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "impact" TEXT,
    "remediation" TEXT,
    "references" TEXT,
    "affected_asset" TEXT,
    "cwe_id" TEXT,
    "owasp_category" TEXT,
    "cvss_vector" TEXT,
    "cvss_score" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "severity" "VulnSeverity" NOT NULL DEFAULT 'MEDIUM',
    "status" "VulnStatus" NOT NULL DEFAULT 'DRAFT',
    "sla_deadline" TIMESTAMP(3),
    "reported_by_id" TEXT NOT NULL,
    "assigned_to_id" TEXT,
    "verified_by_id" TEXT,
    "resolved_at" TIMESTAMP(3),
    "risk_justification" TEXT,
    "approval_request_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "vulnerabilities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vulnerability_pocs" (
    "id" TEXT NOT NULL,
    "vulnerability_id" TEXT NOT NULL,
    "file_id" TEXT NOT NULL,
    "caption" TEXT,
    "uploaded_by_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "vulnerability_pocs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vulnerability_comments" (
    "id" TEXT NOT NULL,
    "vulnerability_id" TEXT NOT NULL,
    "author_id" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "is_internal" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "vulnerability_comments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "dms_folders" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "description" TEXT,
    "parent_id" TEXT,
    "path" TEXT NOT NULL DEFAULT '/',
    "department" TEXT,
    "department_id" TEXT,
    "synced_repo_id" TEXT,
    "synced_branch" TEXT,
    "is_system" BOOLEAN NOT NULL DEFAULT false,
    "created_by_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "dms_folders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "dms_documents" (
    "id" TEXT NOT NULL,
    "folder_id" TEXT,
    "department_id" TEXT,
    "code" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "category" "DocumentCategory" NOT NULL DEFAULT 'OTHER',
    "mime_type" TEXT NOT NULL,
    "status" "DocumentStatus" NOT NULL DEFAULT 'DRAFT',
    "current_version_label" TEXT NOT NULL DEFAULT 'v1.0',
    "current_file_id" TEXT,
    "synced_repo_id" TEXT,
    "synced_file_path" TEXT,
    "synced_commit_sha" TEXT,
    "tags" TEXT[],
    "owner_id" TEXT NOT NULL,
    "candidate_id" TEXT,
    "vuln_project_id" TEXT,
    "published_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "dms_documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "dms_document_versions" (
    "id" TEXT NOT NULL,
    "document_id" TEXT NOT NULL,
    "file_id" TEXT NOT NULL,
    "file_version_id" TEXT,
    "version_number" INTEGER NOT NULL,
    "version_label" TEXT NOT NULL,
    "git_commit_sha" TEXT,
    "change_log" TEXT,
    "content_markdown" TEXT,
    "status" "DocumentStatus" NOT NULL DEFAULT 'DRAFT',
    "is_official" BOOLEAN NOT NULL DEFAULT false,
    "approval_request_id" TEXT,
    "uploaded_by_id" TEXT NOT NULL,
    "published_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "dms_document_versions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "departments_code_key" ON "departments"("code");

-- CreateIndex
CREATE UNIQUE INDEX "departments_slug_key" ON "departments"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "departments_gitea_org_name_key" ON "departments"("gitea_org_name");

-- CreateIndex
CREATE INDEX "departments_code_idx" ON "departments"("code");

-- CreateIndex
CREATE INDEX "departments_deleted_at_idx" ON "departments"("deleted_at");

-- CreateIndex
CREATE INDEX "department_members_user_id_idx" ON "department_members"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "department_members_department_id_user_id_key" ON "department_members"("department_id", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "users_employee_code_key" ON "users"("employee_code");

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "users_gitea_username_key" ON "users"("gitea_username");

-- CreateIndex
CREATE UNIQUE INDEX "users_google_id_key" ON "users"("google_id");

-- CreateIndex
CREATE UNIQUE INDEX "users_github_id_key" ON "users"("github_id");

-- CreateIndex
CREATE INDEX "users_email_idx" ON "users"("email");

-- CreateIndex
CREATE INDEX "users_primary_department_id_idx" ON "users"("primary_department_id");

-- CreateIndex
CREATE INDEX "users_deleted_at_idx" ON "users"("deleted_at");

-- CreateIndex
CREATE INDEX "sessions_user_id_idx" ON "sessions"("user_id");

-- CreateIndex
CREATE INDEX "sessions_family_id_idx" ON "sessions"("family_id");

-- CreateIndex
CREATE INDEX "sessions_expires_at_idx" ON "sessions"("expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "personal_access_tokens_token_hash_key" ON "personal_access_tokens"("token_hash");

-- CreateIndex
CREATE INDEX "personal_access_tokens_user_id_idx" ON "personal_access_tokens"("user_id");

-- CreateIndex
CREATE INDEX "notifications_user_id_is_read_idx" ON "notifications"("user_id", "is_read");

-- CreateIndex
CREATE INDEX "notifications_department_id_idx" ON "notifications"("department_id");

-- CreateIndex
CREATE UNIQUE INDEX "roles_name_key" ON "roles"("name");

-- CreateIndex
CREATE UNIQUE INDEX "permissions_code_key" ON "permissions"("code");

-- CreateIndex
CREATE UNIQUE INDEX "permissions_module_action_key" ON "permissions"("module", "action");

-- CreateIndex
CREATE UNIQUE INDEX "role_permissions_role_id_permission_id_key" ON "role_permissions"("role_id", "permission_id");

-- CreateIndex
CREATE INDEX "user_roles_user_id_idx" ON "user_roles"("user_id");

-- CreateIndex
CREATE INDEX "user_roles_department_id_idx" ON "user_roles"("department_id");

-- CreateIndex
CREATE UNIQUE INDEX "user_roles_user_id_role_id_key" ON "user_roles"("user_id", "role_id");

-- CreateIndex
CREATE INDEX "resource_acls_resource_type_resource_id_idx" ON "resource_acls"("resource_type", "resource_id");

-- CreateIndex
CREATE INDEX "resource_acls_user_id_idx" ON "resource_acls"("user_id");

-- CreateIndex
CREATE INDEX "resource_acls_department_id_idx" ON "resource_acls"("department_id");

-- CreateIndex
CREATE UNIQUE INDEX "resource_acls_resource_type_resource_id_user_id_key" ON "resource_acls"("resource_type", "resource_id", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "approval_workflows_code_key" ON "approval_workflows"("code");

-- CreateIndex
CREATE INDEX "approval_workflows_entity_type_is_active_idx" ON "approval_workflows"("entity_type", "is_active");

-- CreateIndex
CREATE INDEX "approval_steps_workflow_id_idx" ON "approval_steps"("workflow_id");

-- CreateIndex
CREATE UNIQUE INDEX "approval_steps_workflow_id_step_order_key" ON "approval_steps"("workflow_id", "step_order");

-- CreateIndex
CREATE INDEX "approval_requests_entity_type_entity_id_idx" ON "approval_requests"("entity_type", "entity_id");

-- CreateIndex
CREATE INDEX "approval_requests_status_idx" ON "approval_requests"("status");

-- CreateIndex
CREATE INDEX "approval_requests_requester_id_idx" ON "approval_requests"("requester_id");

-- CreateIndex
CREATE INDEX "approval_requests_department_id_idx" ON "approval_requests"("department_id");

-- CreateIndex
CREATE INDEX "approval_logs_request_id_idx" ON "approval_logs"("request_id");

-- CreateIndex
CREATE INDEX "files_entity_type_entity_id_idx" ON "files"("entity_type", "entity_id");

-- CreateIndex
CREATE INDEX "files_department_id_idx" ON "files"("department_id");

-- CreateIndex
CREATE UNIQUE INDEX "file_versions_s3_key_key" ON "file_versions"("s3_key");

-- CreateIndex
CREATE INDEX "file_versions_file_id_idx" ON "file_versions"("file_id");

-- CreateIndex
CREATE UNIQUE INDEX "file_versions_file_id_version_number_key" ON "file_versions"("file_id", "version_number");

-- CreateIndex
CREATE INDEX "audit_logs_actor_id_idx" ON "audit_logs"("actor_id");

-- CreateIndex
CREATE INDEX "audit_logs_department_id_idx" ON "audit_logs"("department_id");

-- CreateIndex
CREATE INDEX "audit_logs_entity_type_entity_id_idx" ON "audit_logs"("entity_type", "entity_id");

-- CreateIndex
CREATE INDEX "audit_logs_created_at_idx" ON "audit_logs"("created_at");

-- CreateIndex
CREATE UNIQUE INDEX "git_repositories_gitea_repo_id_key" ON "git_repositories"("gitea_repo_id");

-- CreateIndex
CREATE UNIQUE INDEX "git_repositories_full_name_key" ON "git_repositories"("full_name");

-- CreateIndex
CREATE INDEX "git_repositories_org_name_idx" ON "git_repositories"("org_name");

-- CreateIndex
CREATE INDEX "git_repositories_repo_kind_idx" ON "git_repositories"("repo_kind");

-- CreateIndex
CREATE UNIQUE INDEX "git_repositories_department_id_name_key" ON "git_repositories"("department_id", "name");

-- CreateIndex
CREATE INDEX "git_pull_requests_status_idx" ON "git_pull_requests"("status");

-- CreateIndex
CREATE UNIQUE INDEX "git_pull_requests_repo_id_gitea_pr_number_key" ON "git_pull_requests"("repo_id", "gitea_pr_number");

-- CreateIndex
CREATE INDEX "git_pr_reviews_pull_request_id_idx" ON "git_pr_reviews"("pull_request_id");

-- CreateIndex
CREATE UNIQUE INDEX "cicd_pipelines_code_key" ON "cicd_pipelines"("code");

-- CreateIndex
CREATE INDEX "cicd_pipelines_repo_id_status_idx" ON "cicd_pipelines"("repo_id", "status");

-- CreateIndex
CREATE INDEX "cicd_pipelines_department_id_idx" ON "cicd_pipelines"("department_id");

-- CreateIndex
CREATE UNIQUE INDEX "security_gate_policies_code_key" ON "security_gate_policies"("code");

-- CreateIndex
CREATE INDEX "security_gate_policies_is_active_idx" ON "security_gate_policies"("is_active");

-- CreateIndex
CREATE UNIQUE INDEX "managed_systems_code_key" ON "managed_systems"("code");

-- CreateIndex
CREATE INDEX "managed_systems_department_id_idx" ON "managed_systems"("department_id");

-- CreateIndex
CREATE INDEX "managed_systems_sync_status_idx" ON "managed_systems"("sync_status");

-- CreateIndex
CREATE UNIQUE INDEX "system_deployments_code_key" ON "system_deployments"("code");

-- CreateIndex
CREATE INDEX "system_deployments_system_id_status_idx" ON "system_deployments"("system_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "release_trains_code_key" ON "release_trains"("code");

-- CreateIndex
CREATE INDEX "release_trains_status_idx" ON "release_trains"("status");

-- CreateIndex
CREATE UNIQUE INDEX "test_suite_runs_code_key" ON "test_suite_runs"("code");

-- CreateIndex
CREATE INDEX "test_suite_runs_release_train_id_idx" ON "test_suite_runs"("release_train_id");

-- CreateIndex
CREATE INDEX "test_suite_runs_repo_id_status_idx" ON "test_suite_runs"("repo_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "qa_defects_code_key" ON "qa_defects"("code");

-- CreateIndex
CREATE INDEX "qa_defects_release_train_id_status_idx" ON "qa_defects"("release_train_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "qa_sign_offs_code_key" ON "qa_sign_offs"("code");

-- CreateIndex
CREATE INDEX "qa_sign_offs_release_train_id_status_idx" ON "qa_sign_offs"("release_train_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "job_requisitions_code_key" ON "job_requisitions"("code");

-- CreateIndex
CREATE INDEX "job_requisitions_department_id_status_idx" ON "job_requisitions"("department_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "ats_jobs_code_key" ON "ats_jobs"("code");

-- CreateIndex
CREATE INDEX "ats_jobs_status_idx" ON "ats_jobs"("status");

-- CreateIndex
CREATE INDEX "ats_jobs_department_idx" ON "ats_jobs"("department");

-- CreateIndex
CREATE INDEX "ats_jobs_department_id_idx" ON "ats_jobs"("department_id");

-- CreateIndex
CREATE UNIQUE INDEX "ats_candidates_onboarded_user_id_key" ON "ats_candidates"("onboarded_user_id");

-- CreateIndex
CREATE INDEX "ats_candidates_job_id_stage_idx" ON "ats_candidates"("job_id", "stage");

-- CreateIndex
CREATE INDEX "ats_candidates_email_idx" ON "ats_candidates"("email");

-- CreateIndex
CREATE INDEX "ats_candidates_target_department_id_idx" ON "ats_candidates"("target_department_id");

-- CreateIndex
CREATE INDEX "ats_interviews_candidate_id_idx" ON "ats_interviews"("candidate_id");

-- CreateIndex
CREATE INDEX "ats_interviews_interviewer_id_idx" ON "ats_interviews"("interviewer_id");

-- CreateIndex
CREATE INDEX "ats_scorecards_candidate_id_idx" ON "ats_scorecards"("candidate_id");

-- CreateIndex
CREATE UNIQUE INDEX "ats_scorecards_interview_id_reviewer_id_key" ON "ats_scorecards"("interview_id", "reviewer_id");

-- CreateIndex
CREATE INDEX "ats_offers_candidate_id_idx" ON "ats_offers"("candidate_id");

-- CreateIndex
CREATE INDEX "ats_offers_status_idx" ON "ats_offers"("status");

-- CreateIndex
CREATE UNIQUE INDEX "vuln_projects_code_key" ON "vuln_projects"("code");

-- CreateIndex
CREATE INDEX "vuln_projects_status_idx" ON "vuln_projects"("status");

-- CreateIndex
CREATE INDEX "vuln_projects_lead_id_idx" ON "vuln_projects"("lead_id");

-- CreateIndex
CREATE INDEX "vuln_projects_department_id_idx" ON "vuln_projects"("department_id");

-- CreateIndex
CREATE INDEX "vuln_project_members_user_id_idx" ON "vuln_project_members"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "vuln_project_members_project_id_user_id_key" ON "vuln_project_members"("project_id", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "vulnerabilities_code_key" ON "vulnerabilities"("code");

-- CreateIndex
CREATE INDEX "vulnerabilities_project_id_status_idx" ON "vulnerabilities"("project_id", "status");

-- CreateIndex
CREATE INDEX "vulnerabilities_repo_id_idx" ON "vulnerabilities"("repo_id");

-- CreateIndex
CREATE INDEX "vulnerabilities_severity_idx" ON "vulnerabilities"("severity");

-- CreateIndex
CREATE INDEX "vulnerabilities_sla_deadline_idx" ON "vulnerabilities"("sla_deadline");

-- CreateIndex
CREATE UNIQUE INDEX "vulnerability_pocs_vulnerability_id_file_id_key" ON "vulnerability_pocs"("vulnerability_id", "file_id");

-- CreateIndex
CREATE INDEX "vulnerability_comments_vulnerability_id_idx" ON "vulnerability_comments"("vulnerability_id");

-- CreateIndex
CREATE INDEX "dms_folders_parent_id_idx" ON "dms_folders"("parent_id");

-- CreateIndex
CREATE INDEX "dms_folders_path_idx" ON "dms_folders"("path");

-- CreateIndex
CREATE INDEX "dms_folders_department_id_idx" ON "dms_folders"("department_id");

-- CreateIndex
CREATE UNIQUE INDEX "dms_documents_code_key" ON "dms_documents"("code");

-- CreateIndex
CREATE INDEX "dms_documents_folder_id_idx" ON "dms_documents"("folder_id");

-- CreateIndex
CREATE INDEX "dms_documents_department_id_idx" ON "dms_documents"("department_id");

-- CreateIndex
CREATE INDEX "dms_documents_status_idx" ON "dms_documents"("status");

-- CreateIndex
CREATE INDEX "dms_documents_owner_id_idx" ON "dms_documents"("owner_id");

-- CreateIndex
CREATE INDEX "dms_document_versions_document_id_idx" ON "dms_document_versions"("document_id");

-- CreateIndex
CREATE UNIQUE INDEX "dms_document_versions_document_id_version_label_key" ON "dms_document_versions"("document_id", "version_label");

-- CreateIndex
CREATE UNIQUE INDEX "dms_document_versions_document_id_version_number_key" ON "dms_document_versions"("document_id", "version_number");

-- AddForeignKey
ALTER TABLE "departments" ADD CONSTRAINT "departments_head_user_id_fkey" FOREIGN KEY ("head_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "department_members" ADD CONSTRAINT "department_members_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "departments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "department_members" ADD CONSTRAINT "department_members_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_primary_department_id_fkey" FOREIGN KEY ("primary_department_id") REFERENCES "departments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "personal_access_tokens" ADD CONSTRAINT "personal_access_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "departments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_permission_id_fkey" FOREIGN KEY ("permission_id") REFERENCES "permissions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "departments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_assigned_by_id_fkey" FOREIGN KEY ("assigned_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "resource_acls" ADD CONSTRAINT "resource_acls_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "resource_acls" ADD CONSTRAINT "resource_acls_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "departments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "resource_acls" ADD CONSTRAINT "resource_acls_granted_by_id_fkey" FOREIGN KEY ("granted_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "approval_workflows" ADD CONSTRAINT "approval_workflows_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "departments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "approval_steps" ADD CONSTRAINT "approval_steps_workflow_id_fkey" FOREIGN KEY ("workflow_id") REFERENCES "approval_workflows"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "approval_steps" ADD CONSTRAINT "approval_steps_approver_user_id_fkey" FOREIGN KEY ("approver_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "approval_requests" ADD CONSTRAINT "approval_requests_workflow_id_fkey" FOREIGN KEY ("workflow_id") REFERENCES "approval_workflows"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "approval_requests" ADD CONSTRAINT "approval_requests_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "departments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "approval_requests" ADD CONSTRAINT "approval_requests_requester_id_fkey" FOREIGN KEY ("requester_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "approval_logs" ADD CONSTRAINT "approval_logs_request_id_fkey" FOREIGN KEY ("request_id") REFERENCES "approval_requests"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "approval_logs" ADD CONSTRAINT "approval_logs_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "files" ADD CONSTRAINT "files_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "departments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "files" ADD CONSTRAINT "files_uploaded_by_fkey" FOREIGN KEY ("uploaded_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "file_versions" ADD CONSTRAINT "file_versions_file_id_fkey" FOREIGN KEY ("file_id") REFERENCES "files"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "file_versions" ADD CONSTRAINT "file_versions_uploaded_by_fkey" FOREIGN KEY ("uploaded_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "departments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "git_repositories" ADD CONSTRAINT "git_repositories_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "departments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "git_repositories" ADD CONSTRAINT "git_repositories_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "git_pull_requests" ADD CONSTRAINT "git_pull_requests_repo_id_fkey" FOREIGN KEY ("repo_id") REFERENCES "git_repositories"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "git_pull_requests" ADD CONSTRAINT "git_pull_requests_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "git_pull_requests" ADD CONSTRAINT "git_pull_requests_merged_by_id_fkey" FOREIGN KEY ("merged_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "git_pr_reviews" ADD CONSTRAINT "git_pr_reviews_pull_request_id_fkey" FOREIGN KEY ("pull_request_id") REFERENCES "git_pull_requests"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "git_pr_reviews" ADD CONSTRAINT "git_pr_reviews_reviewer_id_fkey" FOREIGN KEY ("reviewer_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cicd_pipelines" ADD CONSTRAINT "cicd_pipelines_repo_id_fkey" FOREIGN KEY ("repo_id") REFERENCES "git_repositories"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cicd_pipelines" ADD CONSTRAINT "cicd_pipelines_pull_request_id_fkey" FOREIGN KEY ("pull_request_id") REFERENCES "git_pull_requests"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cicd_pipelines" ADD CONSTRAINT "cicd_pipelines_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "departments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cicd_pipelines" ADD CONSTRAINT "cicd_pipelines_artifact_file_id_fkey" FOREIGN KEY ("artifact_file_id") REFERENCES "files"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cicd_pipelines" ADD CONSTRAINT "cicd_pipelines_triggered_by_id_fkey" FOREIGN KEY ("triggered_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "security_gate_policies" ADD CONSTRAINT "security_gate_policies_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "departments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "security_gate_policies" ADD CONSTRAINT "security_gate_policies_rule_repo_id_fkey" FOREIGN KEY ("rule_repo_id") REFERENCES "git_repositories"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "security_gate_policies" ADD CONSTRAINT "security_gate_policies_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "managed_systems" ADD CONSTRAINT "managed_systems_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "departments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "managed_systems" ADD CONSTRAINT "managed_systems_governing_repo_id_fkey" FOREIGN KEY ("governing_repo_id") REFERENCES "git_repositories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "managed_systems" ADD CONSTRAINT "managed_systems_gitops_repo_id_fkey" FOREIGN KEY ("gitops_repo_id") REFERENCES "git_repositories"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "managed_systems" ADD CONSTRAINT "managed_systems_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "system_deployments" ADD CONSTRAINT "system_deployments_system_id_fkey" FOREIGN KEY ("system_id") REFERENCES "managed_systems"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "system_deployments" ADD CONSTRAINT "system_deployments_pipeline_id_fkey" FOREIGN KEY ("pipeline_id") REFERENCES "cicd_pipelines"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "system_deployments" ADD CONSTRAINT "system_deployments_release_train_id_fkey" FOREIGN KEY ("release_train_id") REFERENCES "release_trains"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "system_deployments" ADD CONSTRAINT "system_deployments_qa_sign_off_id_fkey" FOREIGN KEY ("qa_sign_off_id") REFERENCES "qa_sign_offs"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "system_deployments" ADD CONSTRAINT "system_deployments_approval_request_id_fkey" FOREIGN KEY ("approval_request_id") REFERENCES "approval_requests"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "system_deployments" ADD CONSTRAINT "system_deployments_deployed_by_id_fkey" FOREIGN KEY ("deployed_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "release_trains" ADD CONSTRAINT "release_trains_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "departments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "release_trains" ADD CONSTRAINT "release_trains_target_system_id_fkey" FOREIGN KEY ("target_system_id") REFERENCES "managed_systems"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "release_trains" ADD CONSTRAINT "release_trains_repo_id_fkey" FOREIGN KEY ("repo_id") REFERENCES "git_repositories"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "release_trains" ADD CONSTRAINT "release_trains_manager_id_fkey" FOREIGN KEY ("manager_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "test_suite_runs" ADD CONSTRAINT "test_suite_runs_release_train_id_fkey" FOREIGN KEY ("release_train_id") REFERENCES "release_trains"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "test_suite_runs" ADD CONSTRAINT "test_suite_runs_repo_id_fkey" FOREIGN KEY ("repo_id") REFERENCES "git_repositories"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "test_suite_runs" ADD CONSTRAINT "test_suite_runs_pipeline_id_fkey" FOREIGN KEY ("pipeline_id") REFERENCES "cicd_pipelines"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "test_suite_runs" ADD CONSTRAINT "test_suite_runs_report_file_id_fkey" FOREIGN KEY ("report_file_id") REFERENCES "files"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "test_suite_runs" ADD CONSTRAINT "test_suite_runs_triggered_by_id_fkey" FOREIGN KEY ("triggered_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "qa_defects" ADD CONSTRAINT "qa_defects_release_train_id_fkey" FOREIGN KEY ("release_train_id") REFERENCES "release_trains"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "qa_defects" ADD CONSTRAINT "qa_defects_test_suite_run_id_fkey" FOREIGN KEY ("test_suite_run_id") REFERENCES "test_suite_runs"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "qa_defects" ADD CONSTRAINT "qa_defects_repo_id_fkey" FOREIGN KEY ("repo_id") REFERENCES "git_repositories"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "qa_defects" ADD CONSTRAINT "qa_defects_pull_request_id_fkey" FOREIGN KEY ("pull_request_id") REFERENCES "git_pull_requests"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "qa_defects" ADD CONSTRAINT "qa_defects_evidence_file_id_fkey" FOREIGN KEY ("evidence_file_id") REFERENCES "files"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "qa_defects" ADD CONSTRAINT "qa_defects_reporter_id_fkey" FOREIGN KEY ("reporter_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "qa_defects" ADD CONSTRAINT "qa_defects_assignee_id_fkey" FOREIGN KEY ("assignee_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "qa_sign_offs" ADD CONSTRAINT "qa_sign_offs_release_train_id_fkey" FOREIGN KEY ("release_train_id") REFERENCES "release_trains"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "qa_sign_offs" ADD CONSTRAINT "qa_sign_offs_target_system_id_fkey" FOREIGN KEY ("target_system_id") REFERENCES "managed_systems"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "qa_sign_offs" ADD CONSTRAINT "qa_sign_offs_signed_off_by_id_fkey" FOREIGN KEY ("signed_off_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "job_requisitions" ADD CONSTRAINT "job_requisitions_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "departments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "job_requisitions" ADD CONSTRAINT "job_requisitions_target_role_id_fkey" FOREIGN KEY ("target_role_id") REFERENCES "roles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "job_requisitions" ADD CONSTRAINT "job_requisitions_requested_by_id_fkey" FOREIGN KEY ("requested_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "job_requisitions" ADD CONSTRAINT "job_requisitions_approved_by_id_fkey" FOREIGN KEY ("approved_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ats_jobs" ADD CONSTRAINT "ats_jobs_requisition_id_fkey" FOREIGN KEY ("requisition_id") REFERENCES "job_requisitions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ats_jobs" ADD CONSTRAINT "ats_jobs_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "departments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ats_jobs" ADD CONSTRAINT "ats_jobs_hiring_manager_id_fkey" FOREIGN KEY ("hiring_manager_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ats_jobs" ADD CONSTRAINT "ats_jobs_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ats_candidates" ADD CONSTRAINT "ats_candidates_job_id_fkey" FOREIGN KEY ("job_id") REFERENCES "ats_jobs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ats_candidates" ADD CONSTRAINT "ats_candidates_requisition_id_fkey" FOREIGN KEY ("requisition_id") REFERENCES "job_requisitions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ats_candidates" ADD CONSTRAINT "ats_candidates_target_department_id_fkey" FOREIGN KEY ("target_department_id") REFERENCES "departments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ats_candidates" ADD CONSTRAINT "ats_candidates_resume_file_id_fkey" FOREIGN KEY ("resume_file_id") REFERENCES "files"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ats_candidates" ADD CONSTRAINT "ats_candidates_nda_file_id_fkey" FOREIGN KEY ("nda_file_id") REFERENCES "files"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ats_candidates" ADD CONSTRAINT "ats_candidates_assigned_recruiter_id_fkey" FOREIGN KEY ("assigned_recruiter_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ats_candidates" ADD CONSTRAINT "ats_candidates_onboarded_user_id_fkey" FOREIGN KEY ("onboarded_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ats_interviews" ADD CONSTRAINT "ats_interviews_candidate_id_fkey" FOREIGN KEY ("candidate_id") REFERENCES "ats_candidates"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ats_interviews" ADD CONSTRAINT "ats_interviews_interviewer_id_fkey" FOREIGN KEY ("interviewer_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ats_scorecards" ADD CONSTRAINT "ats_scorecards_interview_id_fkey" FOREIGN KEY ("interview_id") REFERENCES "ats_interviews"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ats_scorecards" ADD CONSTRAINT "ats_scorecards_candidate_id_fkey" FOREIGN KEY ("candidate_id") REFERENCES "ats_candidates"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ats_scorecards" ADD CONSTRAINT "ats_scorecards_reviewer_id_fkey" FOREIGN KEY ("reviewer_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ats_offers" ADD CONSTRAINT "ats_offers_candidate_id_fkey" FOREIGN KEY ("candidate_id") REFERENCES "ats_candidates"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ats_offers" ADD CONSTRAINT "ats_offers_job_id_fkey" FOREIGN KEY ("job_id") REFERENCES "ats_jobs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ats_offers" ADD CONSTRAINT "ats_offers_target_department_id_fkey" FOREIGN KEY ("target_department_id") REFERENCES "departments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ats_offers" ADD CONSTRAINT "ats_offers_offered_role_id_fkey" FOREIGN KEY ("offered_role_id") REFERENCES "roles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ats_offers" ADD CONSTRAINT "ats_offers_offer_letter_file_id_fkey" FOREIGN KEY ("offer_letter_file_id") REFERENCES "files"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ats_offers" ADD CONSTRAINT "ats_offers_approval_request_id_fkey" FOREIGN KEY ("approval_request_id") REFERENCES "approval_requests"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ats_offers" ADD CONSTRAINT "ats_offers_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vuln_projects" ADD CONSTRAINT "vuln_projects_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "departments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vuln_projects" ADD CONSTRAINT "vuln_projects_repo_id_fkey" FOREIGN KEY ("repo_id") REFERENCES "git_repositories"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vuln_projects" ADD CONSTRAINT "vuln_projects_lead_id_fkey" FOREIGN KEY ("lead_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vuln_projects" ADD CONSTRAINT "vuln_projects_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vuln_projects" ADD CONSTRAINT "vuln_projects_dms_folder_id_fkey" FOREIGN KEY ("dms_folder_id") REFERENCES "dms_folders"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vuln_project_members" ADD CONSTRAINT "vuln_project_members_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "vuln_projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vuln_project_members" ADD CONSTRAINT "vuln_project_members_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vuln_project_members" ADD CONSTRAINT "vuln_project_members_added_by_id_fkey" FOREIGN KEY ("added_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vulnerabilities" ADD CONSTRAINT "vulnerabilities_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "vuln_projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vulnerabilities" ADD CONSTRAINT "vulnerabilities_repo_id_fkey" FOREIGN KEY ("repo_id") REFERENCES "git_repositories"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vulnerabilities" ADD CONSTRAINT "vulnerabilities_pull_request_id_fkey" FOREIGN KEY ("pull_request_id") REFERENCES "git_pull_requests"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vulnerabilities" ADD CONSTRAINT "vulnerabilities_pipeline_id_fkey" FOREIGN KEY ("pipeline_id") REFERENCES "cicd_pipelines"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vulnerabilities" ADD CONSTRAINT "vulnerabilities_reported_by_id_fkey" FOREIGN KEY ("reported_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vulnerabilities" ADD CONSTRAINT "vulnerabilities_assigned_to_id_fkey" FOREIGN KEY ("assigned_to_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vulnerabilities" ADD CONSTRAINT "vulnerabilities_verified_by_id_fkey" FOREIGN KEY ("verified_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vulnerabilities" ADD CONSTRAINT "vulnerabilities_approval_request_id_fkey" FOREIGN KEY ("approval_request_id") REFERENCES "approval_requests"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vulnerability_pocs" ADD CONSTRAINT "vulnerability_pocs_vulnerability_id_fkey" FOREIGN KEY ("vulnerability_id") REFERENCES "vulnerabilities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vulnerability_pocs" ADD CONSTRAINT "vulnerability_pocs_file_id_fkey" FOREIGN KEY ("file_id") REFERENCES "files"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vulnerability_pocs" ADD CONSTRAINT "vulnerability_pocs_uploaded_by_id_fkey" FOREIGN KEY ("uploaded_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vulnerability_comments" ADD CONSTRAINT "vulnerability_comments_vulnerability_id_fkey" FOREIGN KEY ("vulnerability_id") REFERENCES "vulnerabilities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vulnerability_comments" ADD CONSTRAINT "vulnerability_comments_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dms_folders" ADD CONSTRAINT "dms_folders_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "dms_folders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dms_folders" ADD CONSTRAINT "dms_folders_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "departments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dms_folders" ADD CONSTRAINT "dms_folders_synced_repo_id_fkey" FOREIGN KEY ("synced_repo_id") REFERENCES "git_repositories"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dms_folders" ADD CONSTRAINT "dms_folders_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dms_documents" ADD CONSTRAINT "dms_documents_folder_id_fkey" FOREIGN KEY ("folder_id") REFERENCES "dms_folders"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dms_documents" ADD CONSTRAINT "dms_documents_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "departments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dms_documents" ADD CONSTRAINT "dms_documents_current_file_id_fkey" FOREIGN KEY ("current_file_id") REFERENCES "files"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dms_documents" ADD CONSTRAINT "dms_documents_synced_repo_id_fkey" FOREIGN KEY ("synced_repo_id") REFERENCES "git_repositories"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dms_documents" ADD CONSTRAINT "dms_documents_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dms_documents" ADD CONSTRAINT "dms_documents_candidate_id_fkey" FOREIGN KEY ("candidate_id") REFERENCES "ats_candidates"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dms_documents" ADD CONSTRAINT "dms_documents_vuln_project_id_fkey" FOREIGN KEY ("vuln_project_id") REFERENCES "vuln_projects"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dms_document_versions" ADD CONSTRAINT "dms_document_versions_document_id_fkey" FOREIGN KEY ("document_id") REFERENCES "dms_documents"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dms_document_versions" ADD CONSTRAINT "dms_document_versions_file_id_fkey" FOREIGN KEY ("file_id") REFERENCES "files"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dms_document_versions" ADD CONSTRAINT "dms_document_versions_file_version_id_fkey" FOREIGN KEY ("file_version_id") REFERENCES "file_versions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dms_document_versions" ADD CONSTRAINT "dms_document_versions_approval_request_id_fkey" FOREIGN KEY ("approval_request_id") REFERENCES "approval_requests"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dms_document_versions" ADD CONSTRAINT "dms_document_versions_uploaded_by_id_fkey" FOREIGN KEY ("uploaded_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
