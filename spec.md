# SYSTEM & DOCUMENTATION SPECIFICATION: ENTERPRISE SEC-OPS, GITOPS & GRC PORTAL

## 1. Monorepo & Infrastructure (Locked Ports)
- **Workspace Structure**:
  - `apps/api`: NestJS (TypeScript, port `4000`), Prisma ORM, PostgreSQL, Redis, MinIO, Gitea REST/Webhook Bridge, Swagger OpenAPI (`/api/docs` & `/api/docs-json`).
  - `apps/web`: Next.js App Router (TypeScript, port `3000`), Tailwind CSS, shadcn/ui, OpenAPI-generated types (`openapi-typescript`).
  - `docs-gen`: PlantUML sources (`*.puml` — 42 strict UML 2.5 diagrams), rendered high-DPI PNGs, and Python `python-docx` builder outputting `docs-gen/report_intern.docx`.
- **`docker-compose.yml` Services (Zero Port Collision)**:
  1. `postgres`: PostgreSQL 16 (`5432:5432`) — stores application DB & Gitea DB.
  2. `redis`: Redis 7 (`6379:6379`) — sessions, refresh token hashes, rate limits, CI/CD job queues.
  3. `minio`: MinIO S3 (`9000:9000`, console `9001:9001`) + `minio-init` auto-creating buckets (`dms-files`, `vuln-pocs`, `ci-artifacts`, `ats-cvs`).
  4. `gitea`: Gitea headless Git engine (`3002:3000`, SSH `2222:22`) — auto-initialized with admin token for real `git clone`/`git push`, branches, commits, PRs, and webhooks to `apps/api`.
  5. `plantuml`: `plantuml/plantuml-server:jetty` (`8080:8080`) — renders strict UML 2.5 diagrams to PNG.

## 2. Shared Core Architecture
- **Authentication & Session**:
  - Local credentials + Google/GitHub OAuth2 (real Passport strategies + deterministic offline callback when `OAUTH_DEV_MODE=true` so offline grading always works).
  - JWT Access Token (15m) + Refresh Token Rotation via `HttpOnly` Cookie, hashed in `sessions` table/Redis with active device/IP revoke UI + Personal Access Tokens (PAT) for Git operations.
  - TOTP 2FA (RFC 6238) enforced for privileged roles (`SUPER_ADMIN`, `EXEC_AUDITOR`, `SECURITY_LEAD`, `INFRA_LEAD`).
- **Authorization (Dynamic RBAC + Department Scope + Resource ACL)**:
  - Tables: `departments`, `department_members`, `users`, `roles`, `permissions`, `role_permissions`, `user_roles`, `resource_acls`.
  - Guards: `@RequirePermissions('module:action')`, `@RequireDepartment(...)`, and `@CheckResourceAcl(...)` preventing cross-department/cross-project IDOR.
- **Polymorphic Approval Engine**:
  - Tables: `approval_workflows`, `approval_steps`, `approval_requests`, `approval_logs`.
  - `entity_type` ENUM: `OFFER` | `DOCUMENT` | `VULN_EXCEPTION` | `DEPLOYMENT`.
  - Status ENUM: `PENDING` | `APPROVED` | `REJECTED` | `CANCELLED`.
- **Unified Storage & File Versioning**:
  - Tables: `files`, `file_versions` (`version_number`, `s3_key`, `sha256`, `size_bytes`, `uploaded_by`). Presigned upload/download URLs via MinIO.
- **Global Audit Log & Soft Delete**:
  - Every domain table includes `created_at`, `updated_at`, `deleted_at`.
  - Global NestJS Interceptor logs `POST/PUT/PATCH/DELETE` into `audit_logs` (`actor_id`, `ip_address`, `department_id`, `action`, `entity_type`, `entity_id`, `old_data`, `new_data`).

## 3. Corporate 6-Department Architecture & 28 UI Screens
Each Enterprise Department maps 1-to-1 to a **Gitea Organization** and a dedicated UI Workspace switched via a top-left **Workspace Switcher**:
- **Global Shared Shell (4 Screens)**:
  1. `/auth/login` & `/auth/2fa` — SSO/OAuth2 Login & TOTP Verification.
  2. `/settings/security` — Active Sessions (IP/Device revoke), 2FA setup & Git PAT tokens.
  3. `/notifications` — Real-time alerts (SLA breaches, PR mentions, pending approvals).
  4. `/directory` — Corporate Org Chart, 6 Departments, Employees & Owned Systems lookup.

- **Dept 1: `EXEC-GRC` — Executive & Governance/Compliance (`/ws/exec` — 4 Screens)**:
  5. `/ws/exec/cockpit` — Enterprise KPIs (SLA compliance, deployment frequency, hiring funnel, system health).
  6. `/ws/exec/approvals` — Unified Polymorphic Approval Inbox (`OFFER`, `DOCUMENT`, `VULN_EXCEPTION`, `DEPLOYMENT`).
  7. `/ws/exec/iam-matrix` — Dynamic Role–Permission–Department matrix & ACL policy editor.
  8. `/ws/exec/audit-logs` — Immutable Audit Trail with JSON before/after diff viewer.

- **Dept 2: `ENG-PROD` — Product Engineering (`/ws/eng` — 4 Screens)**:
  9. `/ws/eng/repos` — Department Git repository catalog, language stats, build status badges.
  10. `/ws/eng/repos/[repo]/code` — GitHub-style file tree, syntax-highlighted code viewer, branch & commit history.
  11. `/ws/eng/repos/[repo]/pulls` — Pull Request creation, unified/split diff viewer, review comments, merge checks.
  12. `/ws/eng/pipelines` — CI pipeline stage graph (`LINT_BUILD -> UNIT_TEST -> SECURITY_SCAN`) & live terminal logs.

- **Dept 3: `CYBER-SEC` — Cybersecurity & AppSec (`/ws/sec` — 4 Screens)**:
  13. `/ws/sec/overview` — CVSS v3.1 risk distribution & department SLA breach countdowns.
  14. `/ws/sec/vulnerabilities` — Vulnerability lifecycle (`DRAFT -> OPEN -> IN_PROGRESS -> READY_FOR_RETEST -> CLOSED | RISK_ACCEPTED`) tied to `repo_id` + `commit_sha`, PoC uploads, `VULN_EXCEPTION` approval trigger.
  15. `/ws/sec/security-gates` — Security rule repositories & CI/CD Gate policies blocking PR merge on Critical vulns.
  16. `/ws/sec/reports` — One-click Security Assessment Report generator pushing `v1.0` directly into DMS.

- **Dept 4: `INFRA-SRE` — Infrastructure, Cloud & GitOps (`/ws/infra` — 4 Screens)**:
  17. `/ws/infra/systems` — Managed Systems catalog (each mapped to a governing Git repo, live commit SHA, `SYNCED` / `OUT_OF_SYNC` health).
  18. `/ws/infra/gitops-repos` — Infrastructure & configuration repositories (`docker`, `k8s`, `firewall`).
  19. `/ws/infra/deployments` — CD Sync & 1-click Rollback console strictly gated by `APPROVED` `DEPLOYMENT` request + QA Sign-off.
  20. `/ws/infra/resources` — MinIO bucket quotas, Redis queues & CI runner health monitor.

- **Dept 5: `QA-REL` — Quality Assurance & Release Management (`/ws/qa` — 4 Screens)**:
  21. `/ws/qa/releases` — Release Train calendar & branch freeze tracker (`ReleaseTrain`).
  22. `/ws/qa/test-runs` — E2E automation test repo runs & artifact reports (`TestSuiteRun`).
  23. `/ws/qa/defects` — Regression defect triage linked to PRs/commits (`QaDefect`).
  24. `/ws/qa/sign-off` — Mandatory QA Release Checklist (`QaSignOff`) required before Production CD unlocks.

- **Dept 6: `PEOPLE-OPS` — HR, Talent Acquisition & Corporate DMS (`/ws/people` — 4 Screens)**:
  25. `/ws/people/requisitions` — Department headcount requisitions (`JobRequisition`).
  26. `/ws/people/ats` — Candidate Kanban (`APPLIED -> SCREENING -> INTERVIEW -> OFFER_PENDING -> OFFERED -> HIRED | REJECTED`), Scorecards, Calendar sync, `OFFER` approval trigger.
  27. `/ws/people/onboarding` — Atomic Onboarding transaction: creates `User`, assigns `Role` + target `Department`, auto-grants Gitea Organization repo access, and archives CV/Offer into DMS.
  28. `/ws/people/dms` — Hierarchical Corporate Document tree, `v1.0`/`v2.0` file versioning, PDF/Markdown preview, Employee Handbook repo sync, `DOCUMENT` approval workflow.

## 4. Zero-Bug Verification Policy
- Zero mocked Prisma/Redis/MinIO/Gitea in E2E tests; all Supertest & Playwright suites run against live Docker containers.
- Frontend API types MUST be auto-generated from Backend `/api/docs-json` via `openapi-typescript`.
- `prisma db seed` populates all 6 Departments, Gitea Organizations, sample real Git repositories with commits/PRs, 8 role demo accounts, managed systems, CI/CD runs, vulnerabilities, QA releases, candidates, DMS folders, and pending approvals.

## 5. Final Word Deliverable (`docs-gen/report_intern.docx`)
Formal technical Vietnamese (dry objective engineering prose, Times New Roman 13pt, A4 margins Left 3cm / Right 2cm / Top 2cm / Bottom 2cm, line spacing 1.3, Word TOC field, styled tables, 42 verified high-DPI PlantUML PNGs following `UML_RULES.md`):
- **Chương 1**: Tổng quan đề tài, mô hình Tập đoàn Công nghệ 6 Khối, khảo sát yêu cầu chức năng & phi chức năng.
- **Chương 2**: Phân tích & Đặc tả hệ thống:
  - Xác định Tác nhân (6 Khối + Hệ thống ngoài) & Ma trận phân quyền RBAC + Department ACL.
  - **01 Biểu đồ Use Case tổng quát** + **06 Biểu đồ Use Case phân rã** (tương ứng 6 Khối nghiệp vụ: `01_uc_general` .. `07_uc_people_ops`).
  - **Bảng đặc tả chi tiết tối thiểu 14 Use Case cốt lõi** (bao gồm cả GitOps CI/CD, Security Gate, QA Sign-off, ATS Onboarding).
- **Chương 3**: Thiết kế hệ thống:
  - **01 Biểu đồ Kiến trúc Thành phần & Triển khai** (`25_arch_component_deployment`: Next.js, NestJS, PostgreSQL, Redis, MinIO, Gitea, PlantUML).
  - **04 Biểu đồ Hoạt động phân làn** (`08_act_*` .. `11_act_*`: Swimlane Activity Diagrams cho các luồng liên phòng ban).
  - **16 Biểu đồ Tuần tự phân rã chi tiết** (`seq_01_*` .. `seq_16_*`: Local Auth & TOTP 2FA, OAuth2 SSO & Refresh Token Rotation, 4-Layer RBAC/Dept/ACL Guard, Eng Repo Commit & PR, Gitea Webhook HMAC & CI/CD Pipeline, PR Merge Security Gate, Vuln Report & MinIO PoC, Vuln Exception 2-Step Approval, Security Report Export to DMS, QA E2E Run & Sign-off, Infra Gated Production CD Sync, Infra 1-Click Rollback, People Requisition & Offer Approval, People Atomic Onboarding, DMS Versioning via Presigned URL & Publish, DMS Gitea Employee Handbook Sync).
  - **05 Biểu đồ Trạng thái** (`20_state_*` .. `24_state_*`: State Machine Diagrams cho `AtsCandidate`, `Vulnerability`, `CiCdPipeline`, `DmsDocumentVersion`, `ApprovalRequest`).
  - **01 Biểu đồ Lớp thiết kế** (`26_class_core_and_domains`) & **08 Lược đồ CSDL Quan hệ phân rã Crow's Foot** (`erd_01_*` .. `erd_08_*` + Từ điển dữ liệu khớp 100% `schema.prisma`).
- **Chương 4**: Triển khai, Kiểm thử E2E/Security (chống IDOR chéo phòng ban, Auth/2FA, Webhook CI/CD) & Hướng dẫn vận hành.