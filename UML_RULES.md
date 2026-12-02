# STRICT UML 2.5 & PLANTUML RENDERING SPECIFICATION (MANDATORY)

All diagrams MUST be authored in PlantUML (`.puml`), rendered via the local `plantuml` Docker container (`http://localhost:8080/png/...`), verified programmatically (HTTP 200, valid PNG header, zero PlantUML syntax error banners), and visually inspected before embedding into `docs-gen/report_intern.docx` (`report_intern.docx`).

---

## 0. Global PlantUML Header Boilerplate (Include in EVERY `.puml` file)
Every `.puml` file MUST start with this exact styling block so Vietnamese UTF-8 diacritics, crisp academic monochrome borders, and A4 legibility are guaranteed:

```plantuml
@startuml
skinparam dpi 220
skinparam backgroundColor #FFFFFF
skinparam shadowing false
skinparam roundcorner 4
skinparam defaultFontName "DejaVu Sans"
skinparam defaultFontSize 12
skinparam linetype ortho
skinparam packageStyle rectangle
skinparam classAttributeIconSize 0
skinparam sequenceMessageAlign center
skinparam responseMessageBelowArrow true
skinparam maxMessageSize 180
```

*(Note: For Use Case and Sequence diagrams, omit `skinparam linetype ortho` so diagonal association lines and sequence arrows remain clean and non-overlapping. Sequence diagrams may set `skinparam maxMessageSize 140`, `skinparam BoxPadding 10`, and `<style> participant { Padding 20 } </style>` for crisp single-feature layout.)*

---

## 1. Complete Diagram Manifest (42 `.puml` Files Required)
All files MUST be generated in `docs-gen/diagrams/src/` and rendered to `docs-gen/diagrams/out/`:

### A. Use Case Diagrams (07 Diagrams)
- `01_uc_general.puml`: Biểu đồ Use Case tổng quát toàn hệ thống (6 Khối + Tác nhân ngoài).
- `02_uc_exec_grc.puml`: Phân rã Khối Điều hành & Quản trị Tuân thủ (`EXEC-GRC`).
- `03_uc_eng_prod.puml`: Phân rã Khối Phát triển Sản phẩm (`ENG-PROD` — Git Repos, PR, CI).
- `04_uc_cyber_sec.puml`: Phân rã Khối An ninh mạng (`CYBER-SEC` — Vuln Tracker, Security Gate, Report).
- `05_uc_infra_sre.puml`: Phân rã Khối Hạ tầng & GitOps (`INFRA-SRE` — Managed Systems, CD, Rollback).
- `06_uc_qa_rel.puml`: Phân rã Khối Đảm bảo Chất lượng (`QA-REL` — Release Train, E2E Runs, QA Sign-off).
- `07_uc_people_ops.puml`: Phân rã Khối Nhân sự & Hành chính (`PEOPLE-OPS` — Requisitions, ATS, Onboarding, DMS).

### B. Swimlane Activity Diagrams (04 Diagrams)
- `08_act_hiring_to_onboarding.puml`: Quy trình Yêu cầu tuyển dụng -> ATS -> Phê duyệt Offer -> Auto-Onboarding cấp quyền Department/Gitea/DMS.
- `09_act_gitops_ci_secgate.puml`: Quy trình tạo PR -> Chạy CI & Security Gate -> Tự động mở Ticket Lỗ hổng khi phát hiện lỗi.
- `10_act_vuln_retest_exception.puml`: Quy trình xử lý Lỗ hổng, Re-test và xin phê duyệt Ngoại lệ rủi ro (`VULN_EXCEPTION`).
- `11_act_qa_signoff_prod_cd.puml`: Quy trình đóng băng Release -> QA Sign-off -> Duyệt `DEPLOYMENT` -> Đồng bộ Production / Rollback.

### C. Decomposed Crisp Sequence Diagrams (16 Diagrams)
- `seq_01_auth_local_and_2fa.puml`: Đăng nhập Local & Xác thực hai nhân tố TOTP 2FA (`POST /api/auth/login` -> `POST /api/auth/2fa/verify`).
- `seq_02_oauth2_sso_and_refresh_rotation.puml`: Đăng nhập OAuth2 SSO & Xoay vòng Refresh Token chống phát lại (`SessionService.rotateRefreshToken` & thu hồi `familyId`).
- `seq_03_rbac_dept_acl_guard.puml`: Chuỗi kiểm tra phân quyền động 4 lớp chống truy cập chéo phòng ban & IDOR (`JwtAuthGuard` -> `DepartmentGuard` -> `PermissionsGuard` -> `ResourceAclGuard`).
- `seq_04_eng_repo_commit_and_pr.puml`: Commit mã nguồn & khởi tạo Pull Request thực tế qua `EngController` và `GiteaBridgeService`.
- `seq_05_gitea_webhook_cicd_pipeline.puml`: Xác thực chữ ký HMAC-SHA256 Gitea Webhook, kích hoạt `CiCdPipeline` & đánh dấu `ManagedSystem = OUT_OF_SYNC`.
- `seq_06_eng_pr_merge_security_gate.puml`: Kiểm tra `SecurityGatePolicy` & hợp nhất Pull Request trên Gitea (`POST /api/eng/repos/:repo/pulls/:prNumber/merge`).
- `seq_07_sec_vuln_report_and_poc.puml`: Ghi nhận lỗ hổng CVSS v3.1 gắn `repoId`/`commitSha` & tải minh chứng PoC lên MinIO (`SecController`).
- `seq_08_sec_vuln_exception_approval.puml`: Đề xuất & phê duyệt 2 cấp ngoại lệ `VULN_EXCEPTION` qua `ApprovalEngineService` và sự kiện `VULN_EXCEPTION_APPROVED`.
- `seq_09_sec_report_export_to_dms.puml`: Kết xuất Báo cáo Đánh giá An ninh mạng lên MinIO & xuất bản phiên bản `v1.0` vào Corporate DMS (`POST /api/sec/reports/generate`).
- `seq_10_qa_test_run_and_signoff.puml`: Thực thi `TestSuiteRun` & nghiệm thu danh mục `QaSignOff` mở khóa `READY_FOR_DEPLOY` (`QaController`).
- `seq_11_infra_gated_cd_sync.puml`: Phê duyệt `DEPLOYMENT` & đồng bộ Production CD qua 3 chốt chặn bắt buộc (`POST /api/infra/deployments/:id/sync`).
- `seq_12_infra_one_click_rollback.puml`: Khôi phục tức thời phiên bản ổn định Production bằng `1-Click Rollback` (`POST /api/infra/deployments/:id/rollback`).
- `seq_13_people_requisition_and_offer.puml`: Phê duyệt định biên `JobRequisition`, xuất bản `AtsJob` & khởi tạo luồng duyệt `OFFER` (`PeopleController`).
- `seq_14_people_atomic_onboarding.puml`: Giao dịch Onboarding nguyên tử tạo `User`, gán `Department`, cấp quyền Gitea Org & lưu CV/NDA vào DMS (`POST /api/people/onboarding/:candidateId`).
- `seq_15_dms_versioning_and_publish.puml`: Nâng cấp phiên bản tài liệu (`v1.0` -> `v2.0`) qua MinIO Presigned URL & phê duyệt ban hành `DOCUMENT`.
- `seq_16_dms_gitea_handbook_sync.puml`: Đồng bộ Sổ tay Nhân sự từ kho Gitea `people-ops/employee-handbook` vào tài liệu `DOC-POL-2026-001` trên DMS (`POST /api/people/dms/sync-handbook`).

### D. State Machine Diagrams (05 Diagrams)
- `20_state_candidate.puml`: Vòng đời thực thể `AtsCandidate`.
- `21_state_vulnerability.puml`: Vòng đời thực thể `Vulnerability`.
- `22_state_cicd_pipeline.puml`: Vòng đời thực thể `CiCdPipeline`.
- `23_state_document_version.puml`: Vòng đời thực thể `DmsDocumentVersion`.
- `24_state_approval_request.puml`: Vòng đời thực thể `ApprovalRequest`.

### E. Architecture & Domain Class Diagrams (02 Diagrams)
- `25_arch_component_deployment.puml`: Biểu đồ Kiến trúc Thành phần & Triển khai (Next.js, NestJS, PostgreSQL, Redis, MinIO, Gitea, PlantUML).
- `26_class_core_and_domains.puml`: Biểu đồ Lớp thiết kế cho Core & Domain modules.

### F. Decomposed Crisp Crow's Foot ERD Diagrams (08 Diagrams)
- `erd_01_master_architecture_overview.puml`: Lược đồ ERD tổng quan kiến trúc liên phân hệ (6 Phân vùng chủ đề / toàn bộ các bảng vật lý).
- `erd_02_core_iam_and_departments.puml`: Lược đồ ERD vật lý phân hệ Định danh IAM, Phiên bảo mật & 6 Khối Phòng ban (`departments`, `department_members`, `users`, `sessions`, `personal_access_tokens`, `notifications`).
- `erd_03_rbac_acl_and_audit.puml`: Lược đồ ERD vật lý phân hệ Phân quyền động RBAC, Resource ACL & Nhật ký kiểm toán (`roles`, `permissions`, `role_permissions`, `user_roles`, `resource_acls`, `audit_logs`).
- `erd_04_polymorphic_approval_engine.puml`: Lược đồ ERD vật lý phân hệ Động cơ Phê duyệt Đa hình (`approval_workflows`, `approval_steps`, `approval_requests`, `approval_logs`).
- `erd_05_gitops_cicd_and_infra.puml`: Lược đồ ERD vật lý phân hệ Kho mã GitOps, Pull Request, CI/CD & Hệ thống đích (`git_repositories`, `git_pull_requests`, `git_pr_reviews`, `cicd_pipelines`, `security_gate_policies`, `managed_systems`, `system_deployments`).
- `erd_06_qa_release_management.puml`: Lược đồ ERD vật lý phân hệ Quản lý Phát hành & Đảm bảo Chất lượng `QA-REL` (`release_trains`, `test_suite_runs`, `qa_defects`, `qa_sign_offs`).
- `erd_07_cybersec_vuln_tracker.puml`: Lược đồ ERD vật lý phân hệ Quản lý Dự án Pentest & Lỗ hổng An ninh mạng `CYBER-SEC` (`vuln_projects`, `vuln_project_members`, `vulnerabilities`, `vulnerability_pocs`, `vulnerability_comments`).
- `erd_08_people_ats_storage_dms.puml`: Lược đồ ERD vật lý phân hệ Tuyển dụng ATS, Lưu trữ MinIO & Tài liệu Tập đoàn DMS (`job_requisitions`, `ats_jobs`, `ats_candidates`, `ats_interviews`, `ats_scorecards`, `ats_offers`, `files`, `file_versions`, `dms_folders`, `dms_documents`, `dms_document_versions`).

---

## 2. Strict UML 2.5 Notation Rules Per Diagram Type

### Rule 2.1 — Use Case Diagrams (Tổng quát & Phân rã)
- Use `left to right direction` so Use Case ovals stack neatly on A4 portrait pages.
- Place ALL `actor` definitions OUTSIDE `rectangle "Hệ thống Enterprise SEC-OPS, GitOps & GRC Portal" { ... }`.
- Primary human actors go on the LEFT; secondary external systems (`actor "Gitea Engine" as Gitea <<System>>`, `actor "Google OAuth2 / Calendar" as Google <<System>>`) go on the RIGHT.
- **Actor-to-UseCase association**: MUST use a plain solid undirected line `--` (STRICTLY NO arrowheads `-->` between Actor and Use Case).
- **Actor generalization (inheritance)**: `ChildActor --|> ParentActor` (solid line with hollow closed triangle).
- **`<<include>>` (Mandatory sub-function)**: `(UC_Base) ..> (UC_Included) : <<include>>` — dashed arrow pointing **TOWARDS the included sub-use-case**.
- **`<<extend>>` (Optional/conditional behavior)**: `(UC_Extending) ..> (UC_Base) : <<extend>>` — dashed arrow pointing **BACK TOWARDS the base use case** (NEVER invert this direction).
- NEVER chain Use Cases sequentially like a workflow/flowchart.

### Rule 2.2 — Sequence Diagrams (Biểu đồ tuần tự)
- Declare participants in strict left-to-right architectural order using UML stereotypes:
  - `actor "..." as User`
  - `boundary "Next.js Web UI" as UI`
  - `control "NestJS Guard / Controller" as Ctrl`
  - `control "Domain Service" as Svc`
  - `entity "Prisma / PostgreSQL" as DB`
  - `database "Redis / MinIO / Gitea" as Infra`
- Always enable `autonumber "<b>[00]"`.
- **Synchronous call**: `A -> B : methodOrHttpCall()` (solid line, filled arrowhead).
- **Asynchronous webhook/event**: `A ->> B : emitEvent()` (solid line, thin open arrowhead).
- **Return/Response message**: `B --> A : returnPayload / HTTP Status` (dashed line, open arrowhead — NEVER use solid `->` for responses).
- **Lifeline Activation**: Use valid PlantUML syntax `activate Alias` and `deactivate Alias`. Every `activate` MUST have a matching `deactivate` on all `alt/else` branches so lifelines never hang open.
- **Combined Fragments**: Use `alt [Điều kiện hợp lệ] ... else [Vi phạm quyền / Lỗi] ... end` for guard/validation checks, `opt [Tùy chọn] ... end`, and `loop ... end`.

### Rule 2.3 — State Machine Diagrams (Biểu đồ trạng thái)
- Each diagram models the state lifecycle of **EXACTLY ONE single database entity** (never mix multiple entities or UI screens).
- Must begin with `[*] --> INITIAL_STATE` and terminate with `FINAL_STATE --> [*]`.
- Every transition arrow MUST follow UML 2.5 syntax: `triggerEvent [guardCondition] / sideEffectAction` (e.g., `submitException() [cvss >= 7.0] / createApprovalRequest(VULN_EXCEPTION)`).
- State names MUST match the exact Prisma ENUM values in `apps/api/prisma/schema.prisma`.

### Rule 2.4 — Swimlane Activity Diagrams (Biểu đồ hoạt động phân làn)
- Use vertical swimlanes matching exact Enterprise Departments & System (`|PEOPLE-OPS|`, `|EXEC-GRC|`, `|ENG-PROD|`, `|CYBER-SEC|`, `|QA-REL|`, `|INFRA-SRE|`, `|Hệ thống Portal & Gitea|`).
- Must have a single `start` node and explicit `stop` / `end` nodes.
- Action nodes use verb-led Vietnamese labels `:Kiểm tra điều kiện QA Sign-off;`.
- Decision diamonds MUST label both outgoing branches clearly: `if (Đạt Security Gate?) then (Đạt) ... else (Vi phạm Critical) ... endif`.
- Parallel operations MUST use `fork ... fork again ... end fork`.

### Rule 2.5 — Class Diagram & Physical ERD
- **Class Diagram**:
  - `skinparam classAttributeIconSize 0` MUST be active so `+` (public), `-` (private), `#` (protected) render as standard UML text symbols.
  - Relationships: Inheritance (`--|>`), Interface Implementation (`..|>`), Composition (`*--`), Aggregation (`o--`), Directed Association (`-->`), Dependency (`..>`).
- **Physical ERD (Crow's Foot Notation)**:
  - Use `hide circle` and `skinparam linetype ortho`.
  - Define tables with `entity "table_name" as alias { * id : uuid <<PK>> \n -- \n * dept_id : uuid <<FK>> \n ... }`.
  - Use exact Crow's Foot cardinalities: `||--o{`, `||--|{`, `|o--o{`, `||--||`.
  - Every table name, column name, PK/FK, and ENUM MUST match `apps/api/prisma/schema.prisma` 100% verbatim.

### Rule 2.6 — Component & Deployment Diagram
- Wrap containers/hosts inside `node` blocks (`Docker Host`, `Browser Client`), internal modules inside `component` blocks, and data stores inside `database` blocks (`PostgreSQL :5432`, `Redis :6379`, `MinIO :9000`, `Gitea :3002`, `PlantUML :8080`).
- Label every communication link with protocol + port/auth format (`HTTPS :4000 (JWT HttpOnly Cookie)`, `Webhook HTTP POST`, `S3 Presigned PUT/GET`, `TCP :5432 Prisma`).

---

## 3. Mandatory Automated + Visual Verification Gate (Before `.docx` Build)
A diagram is STRICTLY FORBIDDEN from being inserted into `docs-gen/report_intern.docx` until all 4 checks pass:
1. **Syntax & HTTP Check**: Rendering script sends `.puml` to `http://localhost:8080/png`, asserts HTTP `200`, and verifies `X-PlantUML-Diagram-Error` header is absent.
2. **UTF-8 Font Check**: Vietnamese diacritics render cleanly with zero `□` boxes or broken encoding.
3. **Aspect Ratio & Page Fit Check**: Images wider than `1.35 : 1` MUST be placed inside a **Landscape A4 Word Section** (`29.7cm × 21.0cm`) so text remains sharp at 100% zoom.
4. **UML Compliance Self-Audit**: Verify zero arrowheads on Actor-UseCase lines, correct `<<extend>>` direction, dashed `-->` returns on all Sequence diagrams, and exact schema match on ERDs.