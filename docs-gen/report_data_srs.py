"""Chapter 1 & Chapter 2 formal technical Vietnamese SRS content, 6-Department model, RBAC/Department-ACL matrices, and 16 core Use Case specifications."""
from __future__ import annotations

ABBREVIATIONS = [
    ("ACL", "Access Control List", "Danh sách kiểm soát truy cập chi tiết ở cấp độ từng bản ghi tài nguyên (PROJECT, DOCUMENT, FOLDER)"),
    ("API", "Application Programming Interface", "Giao diện lập trình ứng dụng chuẩn RESTful HTTP/JSON theo đặc tả OpenAPI 3.0"),
    ("ATS", "Applicant Tracking System", "Phân hệ quản lý tuyển dụng Kanban 7 giai đoạn và tiếp nhận nhân sự nguyên tử"),
    ("CD", "Continuous Delivery / Deployment", "Triển khai liên tục có kiểm soát đa chốt chặn lên môi trường Production"),
    ("CI", "Continuous Integration", "Tích hợp liên tục tự động thực thi LINT_BUILD, UNIT_TEST và SECURITY_SCAN"),
    ("CVSS", "Common Vulnerability Scoring System", "Hệ thống định lượng mức độ nghiêm trọng lỗ hổng bảo mật chuẩn quốc tế (v3.1)"),
    ("DMS", "Document Management System", "Hệ thống quản lý cây thư mục, đa phiên bản tài liệu và đồng bộ Sổ tay Nhân sự từ Git"),
    ("ERD", "Entity-Relationship Diagram", "Lược đồ thực thể liên kết vật lý biểu diễn cấu trúc CSDL quan hệ (Crow's Foot)"),
    ("GitOps", "Git-based Operations", "Mô hình vận hành hạ tầng khai báo lấy kho mã Git làm nguồn chân lý duy nhất"),
    ("GRC", "Governance, Risk, and Compliance", "Quản trị điều hành, quản lý rủi ro và giám sát tuân thủ kiểm toán nội bộ"),
    ("IAM", "Identity and Access Management", "Phân hệ quản lý định danh, xác thực SSO/OAuth2, 2FA và vòng đời phiên đăng nhập"),
    ("IDOR", "Insecure Direct Object Reference", "Lỗ hổng tham chiếu trực tiếp đối tượng trái phép liên phòng ban / liên dự án (OWASP API1:2023)"),
    ("JWT", "JSON Web Token", "Mã thông báo truy cập có chữ ký số ngắn hạn (15 phút) theo chuẩn RFC 7519"),
    ("PAT", "Personal Access Token", "Mã thông báo truy cập cá nhân phục vụ thao tác dòng lệnh Git và tích hợp tự động"),
    ("PoC", "Proof of Concept", "Tệp bằng chứng khai thác lỗ hổng lưu trữ trên kho đối tượng MinIO S3"),
    ("RBAC", "Role-Based Access Control", "Cơ chế kiểm soát truy cập động dựa trên vai trò và tập quyền nguyên tử"),
    ("SAST", "Static Application Security Testing", "Phân tích tĩnh mã nguồn tự động phát hiện lỗ hổng bảo mật qua bộ luật Semgrep"),
    ("SLA", "Service Level Agreement", "Cam kết thời hạn tối đa phải khắc phục lỗ hổng bảo mật theo mức độ nghiêm trọng"),
    ("SRE", "Site Reliability Engineering", "Kỹ thuật đảm bảo độ tin cậy, tính sẵn sàng hạ tầng và khôi phục sự cố tức thời"),
    ("TOTP", "Time-Based One-Time Password", "Thuật toán mật khẩu một lần theo thời gian chu kỳ 30 giây chuẩn RFC 6238"),
]

SIX_DEPARTMENTS_OVERVIEW = [
    (
        "1. EXEC-GRC",
        "`/ws/exec`",
        "`exec-grc`",
        "`SUPER_ADMIN`, `ADMIN`, `EXEC_AUDITOR`",
        "Điều hành KPI toàn Tập đoàn (`/cockpit`), Hộp thư Phê duyệt Đa hình 4 luồng (`/approvals`), Ma trận IAM & ACL động (`/iam-matrix`), Nhật ký Kiểm toán JSON Diff bất biến (`/audit-logs`).",
    ),
    (
        "2. ENG-PROD",
        "`/ws/eng`",
        "`eng-prod`",
        "`ENG_LEAD`, `DEVELOPER`",
        "Quản lý danh mục kho mã ứng dụng (`/repos`), trình duyệt cây mã nguồn & lịch sử Commit (`/code`), Pull Request Unified/Split Diff & Merge Gate (`/pulls`), Pipeline CI 3 chặng (`/pipelines`).",
    ),
    (
        "3. CYBER-SEC",
        "`/ws/sec`",
        "`cyber-sec`",
        "`SECURITY_LEAD`, `PENTESTER`",
        "Phân tích rủi ro CVSS v3.1 & đếm ngược SLA (`/overview`), quản lý vòng đời Lỗ hổng gắn Commit SHA & ngoại lệ `VULN_EXCEPTION` (`/vulnerabilities`), chính sách Security Gate & Semgrep (`/security-gates`), xuất báo cáo sang DMS (`/reports`).",
    ),
    (
        "4. INFRA-SRE",
        "`/ws/infra`",
        "`infra-sre`",
        "`INFRA_LEAD`",
        "Danh mục hệ thống vận hành `SYNCED`/`OUT_OF_SYNC` (`/systems`), kho cấu hình GitOps K8s/Docker/Firewall (`/gitops-repos`), bảng điều khiển Production CD khóa 3 chốt chặn & 1-Click Rollback (`/deployments`), giám sát tài nguyên MinIO/Redis/Gitea (`/resources`).",
    ),
    (
        "5. QA-REL",
        "`/ws/qa`",
        "`qa-rel`",
        "`QA_LEAD`",
        "Lịch trình đóng băng nhánh Release Train (`/releases`), thực thi bộ kiểm thử tự động Playwright E2E (`/test-runs`), phân loại lỗi hồi quy gắn PR (`/defects`), danh mục kiểm tra bắt buộc QA Sign-off mở khóa CD (`/sign-off`).",
    ),
    (
        "6. PEOPLE-OPS",
        "`/ws/people`",
        "`people-ops`",
        "`HR`",
        "Quản lý yêu cầu định biên & xuất bản tin tuyển dụng 1-Click (`/requisitions`), bảng kéo thả Kanban 7 giai đoạn kèm lịch Google Calendar & duyệt `OFFER` (`/ats`), giao dịch Onboarding nguyên tử cấp User + Gitea Org + DMS (`/onboarding`), quản trị tài liệu DMS & đồng bộ Sổ tay Nhân sự từ Gitea (`/dms`).",
    ),
]

CHAPTER_1_SECTIONS = {
    "1.1": {
        "title": "1.1. Bối cảnh thực tiễn và bài toán quản trị Tập đoàn Công nghệ 6 Khối",
        "paragraphs": [
            "Trong các tập đoàn công nghệ và tổ chức tài chính số quy mô lớn, hoạt động phát triển sản phẩm phần mềm, kiểm soát an ninh ứng dụng (AppSec), vận hành hạ tầng đám mây theo mô hình GitOps, đảm bảo chất lượng phát hành (QA Release) và quản trị nguồn nhân lực - tuân thủ (GRC) có mối liên hệ nhân quả chặt chẽ. Tuy nhiên, việc triển khai rời rạc từng công cụ riêng lẻ cho từng phòng ban làm phát sinh bốn điểm nghẽn kỹ thuật nghiêm trọng.",
            "Thứ nhất, khoảng trống truy xuất nguồn gốc giữa mã nguồn Git, lỗ hổng bảo mật và phiên bản đang chạy trên Production: khi kiểm thử viên phát hiện lỗ hổng hoặc pipeline CI quét thấy vi phạm SAST, dữ liệu thường không liên kết trực tiếp tới `repo_id`, `commit_sha` và `pull_request_id`, dẫn đến tình trạng mã nguồn chứa lỗi nghiêm trọng (`CRITICAL`) vẫn được hợp nhất hoặc triển khai lên môi trường thực tế.",
            "Thứ hai, rủi ro rò rỉ dữ liệu chéo phòng ban và tham chiếu đối tượng trực tiếp không an toàn (Cross-Department & Cross-Project IDOR — OWASP API1:2023): nhân sự khối Phát triển sản phẩm (`ENG-PROD`) hoặc khối Nhân sự (`PEOPLE-OPS`) không được phép đọc thông tin cấu hình hạ tầng (`INFRA-SRE`), bảng điều khiển điều hành (`EXEC-GRC`) hay các dự án kiểm thử xâm nhập chưa được phân quyền.",
            "Thứ ba, quy trình tiếp nhận nhân sự kỹ thuật (Employee Onboarding) thủ công và phân mảnh: sau khi đề xuất lương thưởng được phê duyệt, bộ phận nhân sự phải thao tác rời rạc để tạo tài khoản cổng nội bộ, gán vai trò RBAC, cấp quyền truy cập vào Tổ chức Git của phòng ban đích và lưu trữ hồ sơ pháp lý (CV, NDA) vào kho tài liệu kiểm soát.",
            "Thứ tư, thiếu cơ chế phê duyệt đa hình thống nhất và dấu vết kiểm toán bất biến (Immutable Audit Trail): bốn quyết định trọng yếu gồm duyệt đãi ngộ tuyển dụng (`OFFER`), ban hành tài liệu chính sách (`DOCUMENT`), chấp nhận ngoại lệ rủi ro bảo mật (`VULN_EXCEPTION`) và mở khóa triển khai Production (`DEPLOYMENT`) đòi hỏi một bộ máy quy trình đa bước tập trung kèm ghi nhận chênh lệch JSON (`old_data` / `new_data`) tự động.",
        ],
    },
    "1.2": {
        "title": "1.2. Mô hình kiến trúc Tập đoàn 6 Khối nghiệp vụ và 28 màn hình chức năng",
        "paragraphs": [
            "Đề tài xây dựng nền tảng hợp nhất Enterprise SEC-OPS, GitOps & GRC Portal theo kiến trúc Monorepo gồm máy chủ dịch vụ `@secops/api` (NestJS, cổng `4000`) và ứng dụng giao diện `@secops/web` (Next.js 14 App Router, cổng `3000`). Mỗi Khối nghiệp vụ của Tập đoàn được ánh xạ 1-1 với một Tổ chức Gitea (`Gitea Organization`) thực tế và một Không gian làm việc chuyên biệt trên giao diện được chuyển đổi qua bộ chọn `Workspace Switcher` góc trên bên trái.",
            "Toàn bộ hệ thống cung cấp chính xác 28 màn hình chức năng phân chia thành Khung dùng chung toàn cục (Global Shared Shell — 04 nhóm màn hình: `/auth/login` & `/auth/2fa`, `/settings/security`, `/notifications`, `/directory`) và 06 Không gian làm việc chuyên môn (mỗi Khối gồm 04 màn hình chuyên sâu).",
        ],
        "bullets": [
            "Tầng nền tảng lõi dùng chung (`@Global CoreModule`): Xác thực Local/OAuth2 + JWT 15 phút + xoay vòng Refresh Token qua `HttpOnly` Cookie + bắt buộc TOTP 2FA cho vai trò đặc quyền; kiểm soát truy cập 3 lớp (`PermissionsGuard`, `DepartmentGuard`, `ResourceAclGuard`); Bộ máy Phê duyệt Đa hình (`ApprovalEngineService`); Lưu trữ đa phiên bản MinIO S3 (`StorageService`); Cầu nối Git/Webhook thời gian thực (`GiteaBridgeService`); và Bộ chặn Kiểm toán Toàn cục (`AuditLogInterceptor`).",
            "Liên thông dữ liệu tự động xuyên suốt 6 Khối: Từ yêu cầu định biên `JobRequisition` -> tuyển dụng ATS -> duyệt `OFFER` -> giao dịch `Atomic Onboarding` tạo `User`, gán `DepartmentMember`, cấp quyền Tổ chức trên Gitea (`gitea:3002`) và lưu hồ sơ vào DMS; từ `git push`/PR trên Gitea -> Webhook chạy CI `SECURITY_SCAN` -> tự động chặn Merge/mở lỗ hổng `Vulnerability` -> `QA Sign-off` + duyệt `DEPLOYMENT` -> đồng bộ `ManagedSystem` lên Production kèm khôi phục `1-Click Rollback`.",
        ],
    },
    "1.3": {
        "title": "1.3. Hạ tầng kỹ thuật không xung đột cổng (Zero-Port-Collision Infrastructure)",
        "paragraphs": [
            "Hệ thống vận hành trên 5 dịch vụ hạ tầng đóng gói bằng Docker Compose hoạt động đồng thời, tuyệt đối không sử dụng dữ liệu giả lập (Zero Mocks) trong kiểm thử tích hợp và kiểm thử giao diện đầu-cuối: PostgreSQL 16 (`5432`), Redis 7 (`6379`), MinIO S3 (`9000`/`9001` với các bucket `dms-files`, `vuln-pocs`, `ci-artifacts`, `ats-cvs`), Gitea Git Engine (`3002`, SSH `2222`) và PlantUML Server (`8080`). Hợp đồng kiểu dữ liệu giữa Backend và Frontend được đồng bộ tự động từ `/api/docs-json` sang TypeScript thông qua `openapi-typescript`.",
        ],
    },
}

TECH_STACK_TABLE = [
    ("Giao diện Web (Frontend)", "Next.js 14 App Router, React 18, TypeScript 5 (`:3000`)", "Kết xuất 28 màn hình doanh nghiệp, bộ chuyển đổi 6 Workspace, trình xem mã nguồn/Split Diff và bảng kéo thả Kanban"),
    ("Đồng bộ Kiểu Hợp đồng API", "`openapi-typescript`, Swagger OpenAPI 3.0", "Sinh tự động kiểu dữ liệu tĩnh `openapi-types.d.ts` trực tiếp từ đặc tả `/api/docs-json` của máy chủ NestJS"),
    ("Máy chủ Nghiệp vụ (Backend)", "NestJS 10, Passport, class-validator, EventEmitter2 (`:4000`)", "Thực thi kiến trúc 4 Module miền + CoreModule toàn cục, chuỗi Guard 3 lớp và xử lý sự kiện phê duyệt đồng bộ"),
    ("CSDL Quan hệ & ORM", "PostgreSQL 16 (`:5432`), Prisma ORM 5.22", "Lưu trữ nhất quán 43 bảng thực thể, 35 kiểu ENUM, 682 cột vật lý và giao dịch nguyên tử `$transaction`"),
    ("Bộ nhớ đệm & Hàng đợi", "Redis 7 AOF (`:6379`), ioredis", "Quản lý phiên thách thức 2FA, băm phiên đăng nhập, giới hạn tần suất và thông tin hàng đợi CI/CD"),
    ("Lưu trữ Đối tượng S3", "MinIO S3 (`:9000`, Console `:9001`)", "Lưu trữ đa phiên bản tệp tin trên các bucket `dms-files`, `vuln-pocs`, `ci-artifacts`, `ats-cvs` kèm Presigned URL"),
    ("Máy chủ Quản lý Mã nguồn", "Gitea Headless Git Engine (`:3002`, SSH `:2222`)", "Quản lý 6 Tổ chức tương ứng 6 Khối, kho mã thực, nhánh, Commit, Pull Request Diff và Webhook HMAC-SHA256"),
    ("Kết xuất Tài liệu & UML", "PlantUML Jetty (`:8080`), Python `python-docx`", "Biên dịch tự động 42 biểu đồ chuẩn UML 2.5 độ phân giải 220 DPI và đóng gói báo cáo kỹ thuật `report_intern.docx`"),
    ("Kiểm thử Chất lượng & Bảo mật", "Jest, Supertest, Playwright E2E (Live Chromium)", "Kiểm thử đơn vị, tích hợp API trực tiếp với Docker thật và kiểm thử trình duyệt 28 màn hình + ma trận chống IDOR 403"),
]

ACTORS_TABLE = [
    ("Employee\n(Nhân sự nội bộ cơ sở)", "Tác nhân tổng quát đại diện cho mọi tài khoản đang hoạt động (`is_active = true`).", "Đăng nhập Local/OAuth2, thiết lập TOTP 2FA & PAT tại `/settings/security`, nhận cảnh báo tại `/notifications`, tra cứu sơ đồ 6 Khối tại `/directory`."),
    ("SUPER_ADMIN / ADMIN\n(`EXEC-GRC`)", "Quản trị viên cấp cao nhất Tập đoàn (`admin@secops.local`), bắt buộc bảo vệ TOTP 2FA.", "Toàn quyền điều phối cả 6 Khối, cấu hình Ma trận IAM & Resource ACL, phê duyệt cấp cuối các quy trình đa hình và hậu kiểm Audit Trail."),
    ("EXEC_AUDITOR\n(`EXEC-GRC`)", "Kiểm toán viên độc lập tuân thủ & rủi ro (`auditor@secops.local`).", "Giám sát chỉ số KPI tuân thủ SLA trên Executive Cockpit, kiểm tra ma trận phân quyền, đối chiếu JSON Diff nhật ký kiểm toán và tham gia duyệt tuân thủ."),
    ("ENG_LEAD / DEVELOPER\n(`ENG-PROD`)", "Trưởng khối Kỹ thuật (`englead@secops.local`) và Kỹ sư Phần mềm (`developer@secops.local`).", "Quản lý kho mã trong tổ chức `eng-prod`, duyệt cây mã nguồn, đẩy Commit, tạo/review/merge Pull Request qua chốt chặn Security Gate và chạy CI Pipeline."),
    ("SECURITY_LEAD / PENTESTER\n(`CYBER-SEC`)", "Trưởng khối An ninh (`seclead@secops.local`) và Kiểm thử viên xâm nhập (`pentester@secops.local`).", "Theo dõi rủi ro CVSS v3.1 & SLA, ghi nhận lỗ hổng gắn Git Commit + PoC, kiểm thử lại (Retest), quản trị luật Semgrep Security Gate, duyệt `VULN_EXCEPTION` và xuất báo cáo sang DMS."),
    ("INFRA_LEAD\n(`INFRA-SRE`)", "Trưởng khối Hạ tầng Đám mây & GitOps (`infra@secops.local`).", "Quản lý danh mục `ManagedSystem`, kho cấu hình `infra-sre/k8s-gitops-manifests`, thực thi đồng bộ Production CD khóa 3 chốt chặn, `1-Click Rollback` và giám sát MinIO/Redis/Gitea."),
    ("QA_LEAD\n(`QA-REL`)", "Trưởng khối Đảm bảo Chất lượng & Phát hành (`qa@secops.local`).", "Điều phối lịch đóng băng `ReleaseTrain`, kích hoạt bộ kiểm thử tự động `qa-rel/playwright-e2e-suite`, phân loại `QaDefect` và ký xác nhận `QaSignOff` mở khóa triển khai Production."),
    ("HR\n(`PEOPLE-OPS`)", "Trưởng khối Nhân sự & Quản trị Tài liệu (`hr@secops.local`).", "Quản lý định biên `JobRequisition`, xuất bản tin ATS, điều phối Kanban 7 cột, lịch phỏng vấn, trình duyệt `OFFER`, chạy `Atomic Onboarding` và đồng bộ Sổ tay Nhân sự từ `people-ops/employee-handbook`."),
    ("Gitea Engine, Google OAuth2/Calendar & MinIO S3", "Các hệ thống dịch vụ tích hợp thông qua REST API, Webhook HMAC-SHA256 và S3 Presigned URL.", "Cung cấp dữ liệu kho mã/PR/Webhook thời gian thực, xác thực định danh SSO/đồng bộ sự kiện lịch phỏng vấn và lưu trữ đối tượng tệp đa phiên bản."),
]

FUNCTIONAL_REQUIREMENTS = [
    ("FR-CORE-01", "Auth & 2FA", "Hỗ trợ đăng nhập Local (`bcrypt`) và Google/GitHub OAuth2 (tích hợp chiến lược Passport thật kèm chế độ offline tất định `OAUTH_DEV_MODE=true`).", "Bắt buộc"),
    ("FR-CORE-02", "Session & PAT", "Cấp JWT Access Token (15 phút) + xoay vòng Refresh Token qua `HttpOnly` Cookie lưu băm trong `sessions`/Redis; quản lý thu hồi thiết bị/IP và cấp phát khóa Git `PersonalAccessToken`.", "Bắt buộc"),
    ("FR-CORE-03", "TOTP 2FA", "Thực thi xác thực hai yếu tố TOTP (RFC 6238) kèm 8 mã dự phòng dùng một lần đối với các vai trò đặc quyền (`SUPER_ADMIN`, `EXEC_AUDITOR`, `SECURITY_LEAD`, `INFRA_LEAD`).", "Bắt buộc"),
    ("FR-CORE-04", "RBAC + Dept + ACL", "Bảo vệ mọi điểm cuối qua 3 lớp: `@RequirePermissions('module:action')`, `@RequireDepartment(...)` cô lập 6 Khối và `@CheckResourceAcl(...)` chống IDOR cấp bản ghi.", "Bắt buộc"),
    ("FR-CORE-05", "Approval Engine", "Vận hành bộ máy phê duyệt đa hình (`approval_workflows`, `approval_steps`, `approval_requests`, `approval_logs`) cho 4 loại thực thể: `OFFER`, `DOCUMENT`, `VULN_EXCEPTION`, `DEPLOYMENT`.", "Bắt buộc"),
    ("FR-CORE-06", "Storage & Audit", "Lưu trữ đa phiên bản tệp tin qua MinIO (`files`, `file_versions`) và tự động ghi nhật ký bất biến `audit_logs` (kèm `department_id`, `old_data`, `new_data` đã che trường mật) cho mọi thao tác biến đổi.", "Bắt buộc"),
    ("FR-EXEC-01", "EXEC-GRC", "Cung cấp Executive Cockpit tổng hợp tỷ lệ tuân thủ SLA, tần suất triển khai, phễu tuyển dụng, sức khỏe hệ thống và Hộp thư Phê duyệt Đa hình hợp nhất.", "Bắt buộc"),
    ("FR-EXEC-02", "EXEC-GRC", "Cho phép chỉnh sửa trực tiếp Ma trận Vai trò – Quyền – Phòng ban, chính sách `ResourceAcl` và đối chiếu chênh lệch JSON trước/sau trên Nhật ký Kiểm toán.", "Bắt buộc"),
    ("FR-ENG-01", "ENG-PROD", "Đồng bộ kho mã với tổ chức Gitea `eng-prod`, hiển thị cây thư mục đệ quy, nội dung tệp có đánh số dòng, nhánh và lịch sử Commit/Diff trực tiếp từ Gitea.", "Bắt buộc"),
    ("FR-ENG-02", "ENG-PROD", "Hỗ trợ tạo Pull Request, xem so sánh Unified & Split Diff, bình luận đánh giá mã nguồn, chạy Pipeline CI (`LINT_BUILD -> UNIT_TEST -> SECURITY_SCAN`) và chặn Merge PR khi vi phạm `SecurityGatePolicy`.", "Bắt buộc"),
    ("FR-SEC-01", "CYBER-SEC", "Quản lý vòng đời lỗ hổng (`DRAFT -> OPEN -> IN_PROGRESS -> READY_FOR_RETEST -> CLOSED | RISK_ACCEPTED`) gắn chặt với `repo_id`, `commit_sha`, `file_path`, máy tính điểm CVSS v3.1 và đính kèm PoC.", "Bắt buộc"),
    ("FR-SEC-02", "CYBER-SEC", "Quản lý tập luật Semgrep từ kho `cyber-sec/semgrep-security-rules`, kích hoạt quy trình ngoại lệ `VULN_EXCEPTION` và kết xuất báo cáo đánh giá an ninh `v1.0`+ trực tiếp vào thư mục `/security-assessments` của DMS.", "Bắt buộc"),
    ("FR-INF-01", "INFRA-SRE", "Quản lý danh mục `ManagedSystem` liên kết kho mã nguồn và kho GitOps (`infra-sre/k8s-gitops-manifests`), đối chiếu `live_commit_sha` với `desired_commit_sha` (`SYNCED` / `OUT_OF_SYNC`).", "Bắt buộc"),
    ("FR-INF-02", "INFRA-SRE", "Thực thi đồng bộ Production CD chỉ khi thỏa mãn đồng thời 3 chốt chặn (`DEPLOYMENT` Approved + `QaSignOff` Approved + 0 lỗ hổng `CRITICAL`), hỗ trợ `1-Click Rollback` và giám sát tài nguyên MinIO/Redis/Gitea.", "Bắt buộc"),
    ("FR-QA-01", "QA-REL", "Quản lý lịch phát hành `ReleaseTrain`, chạy bộ kiểm thử tự động `TestSuiteRun`, phân loại lỗi hồi quy `QaDefect` gắn PR/Commit và ký duyệt danh mục kiểm tra `QaSignOff`.", "Bắt buộc"),
    ("FR-PPL-01", "PEOPLE-OPS", "Quản lý yêu cầu định biên `JobRequisition`, xuất bản tin tuyển dụng 1-Click, điều phối bảng Kanban 7 giai đoạn (`APPLIED -> SCREENING -> INTERVIEW -> OFFER_PENDING -> OFFERED -> HIRED | REJECTED`), đồng bộ lịch phỏng vấn và trình duyệt `OFFER`.", "Bắt buộc"),
    ("FR-PPL-02", "PEOPLE-OPS", "Thực thi giao dịch nguyên tử `Atomic Onboarding` tạo `User`, gán `Role` + `DepartmentMember`, cấp tài khoản & quyền Tổ chức trên Gitea (`gitea_access_granted = true`) và lưu trữ CV + NDA vào `/hr-onboarding` của DMS.", "Bắt buộc"),
    ("FR-PPL-03", "PEOPLE-OPS", "Quản trị cây thư mục tài liệu Tập đoàn DMS, phiên bản `v1.0`/`v2.0`, xem trước Markdown/PDF, chia sẻ `ResourceAcl`, trình duyệt `DOCUMENT` và đồng bộ Sổ tay Nhân sự từ kho `people-ops/employee-handbook` vào `DOC-POL-2026-001`.", "Bắt buộc"),
]

NON_FUNCTIONAL_REQUIREMENTS = [
    ("NFR-SEC-01", "Cô lập Đa phòng ban", "Mọi yêu cầu API tới không gian chuyên biệt (`/api/exec/*`, `/api/eng/*`, `/api/sec/*`, `/api/infra/*`, `/api/qa/*`, `/api/people/*`) phải được `DepartmentGuard` xác thực mã phòng ban; truy cập chéo trái phép bắt buộc trả về `403 Forbidden`."),
    ("NFR-SEC-02", "Toàn vẹn Mật mã & Webhook", "Mật khẩu băm `bcrypt` (cost=10); Refresh Token chỉ lưu băm SHA-256 kèm phát hiện tái sử dụng theo `family_id`; sự kiện Webhook từ Gitea được kiểm tra chữ ký `HMAC-SHA256` bằng phép so sánh hằng thời gian `timingSafeEqual`."),
    ("NFR-REL-01", "Nguyên tử Giao dịch ACID", "Các luồng liên phân hệ như `Atomic Onboarding` và `Gated Production CD Sync` phải thực thi trong giao dịch cơ sở dữ liệu nguyên tử để đảm bảo tính nhất quán tuyệt đối giữa IAM, Gitea metadata và DMS."),
    ("NFR-DAT-01", "Xóa mềm & Hậu kiểm Bất biến", "100% bảng dữ liệu trong `schema.prisma` (43 bảng) đều trang bị `created_at`, `updated_at`, `deleted_at` và mọi biến đổi trạng thái được lưu vết trước/sau trong bảng `audit_logs`."),
    ("NFR-QA-01", "Kiểm chứng Thực thi Không Giả lập", "100% kịch bản kiểm thử tích hợp Supertest và kiểm thử trình duyệt Playwright phải chạy trực tiếp với PostgreSQL, Redis, MinIO và Gitea thật, đạt 0 lỗi HTTP `5xx` và 0 ngoại lệ JavaScript trên cả 28 màn hình."),
]

# Role & Department RBAC Summary Matrix matching seed.ts (10 system roles across 36 permission codes)
RBAC_ROLE_SUMMARY_ROWS = [
    ("`SUPER_ADMIN` / `ADMIN`", "`EXEC-GRC` (Toàn cục)", "Có", "Toàn bộ 36 mã quyền (`iam:*`, `roles:*`, `acl:*`, `approvals:*`, `git:*`, `cicd:*`, `infra:*`, `qa:*`, `vuln:*`, `ats:*`, `dms:*`, `storage:*`, `audit:read`)."),
    ("`EXEC_AUDITOR`", "`EXEC-GRC`", "Có", "14 quyền đọc kiểm toán toàn hệ thống (`*:read`, `audit:read`, `approvals:read`, `approvals:decide`)."),
    ("`ENG_LEAD`", "`ENG-PROD`", "Không", "14 quyền kỹ thuật sản phẩm (`git:read/write/manage`, `cicd:read/manage`, `vuln:read/write`, `qa:read`, `approvals:read/create/decide`, `dms:read`, `storage:read/upload`)."),
    ("`DEVELOPER`", "`ENG-PROD`", "Không", "10 quyền phát triển & vá lỗi (`git:read/write`, `cicd:read`, `vuln:read/write`, `qa:read`, `dms:read`, `approvals:read/create`, `storage:read/upload`)."),
    ("`SECURITY_LEAD`", "`CYBER-SEC`", "Có", "21 quyền điều hành an ninh (`vuln:read/write/manage/export`, `acl:read/manage`, `git:read/write`, `dms:read/write/publish/manage`, `approvals:read/create/decide`, `audit:read`)."),
    ("`PENTESTER`", "`CYBER-SEC`", "Không", "12 quyền kiểm thử xâm nhập (`vuln:read/write/export`, `git:read`, `cicd:read`, `dms:read/write/publish`, `approvals:read/create`, `storage:read/upload`)."),
    ("`INFRA_LEAD`", "`INFRA-SRE`", "Có", "17 quyền vận hành hạ tầng & CD (`infra:read/deploy/manage`, `git:read/write/manage`, `cicd:read/manage`, `qa:read`, `approvals:read/create/decide`, `audit:read`)."),
    ("`QA_LEAD`", "`QA-REL`", "Không", "15 quyền quản lý chất lượng & phát hành (`qa:read/write/signoff`, `git:read/write`, `cicd:read/manage`, `infra:read`, `vuln:read`, `approvals:read/create/decide`)."),
    ("`HR`", "`PEOPLE-OPS`", "Không", "17 quyền nhân sự & tài liệu (`ats:read/write/manage/onboard`, `dms:read/write/publish/manage`, `iam:read/write`, `roles:read`, `git:read/write`, `approvals:read/create/decide`)."),
]

DEPT_ACL_ISOLATION_ROWS = [
    ("`@RequireDepartment('EXEC-GRC')`", "`/api/exec/{cockpit,iam-matrix,audit-logs}`", "`EXEC-GRC` (`ADMIN`, `SUPER_ADMIN`, `EXEC_AUDITOR`)", "Tài khoản `hr@secops.local`, `developer@secops.local`, `pentester@secops.local` bị chặn `403 Forbidden`."),
    ("`@RequireDepartment('ENG-PROD')`", "`/api/eng/*`", "`ENG-PROD` + Quản trị/Kiểm toán cấp cao", "Nhân sự `PEOPLE-OPS`, `CYBER-SEC`, `QA-REL`, `INFRA-SRE` bị chặn `403 Forbidden` khi gọi trực tiếp API kho mã ứng dụng."),
    ("`@RequireDepartment('CYBER-SEC')`", "`/api/sec/*`", "`CYBER-SEC` + Quản trị/Kiểm toán cấp cao", "Nhân sự `PEOPLE-OPS` (`hr@secops.local`) hoặc `ENG-PROD` bị chặn `403 Forbidden` trên `/api/sec/overview`."),
    ("`@RequireDepartment('INFRA-SRE')`", "`/api/infra/*`", "`INFRA-SRE` + Quản trị/Kiểm toán cấp cao", "Nhân sự `ENG-PROD`, `CYBER-SEC`, `PEOPLE-OPS` bị chặn `403 Forbidden` trên `/api/infra/systems` & `/api/infra/deployments`."),
    ("`@RequireDepartment('QA-REL')`", "`/api/qa/*`", "`QA-REL` + Quản trị/Kiểm toán cấp cao", "Nhân sự ngoài khối QA không thể tự ký duyệt `QaSignOff` hoặc sửa đổi `ReleaseTrain` (`403 Forbidden`)."),
    ("`@RequireDepartment('PEOPLE-OPS')`", "`/api/people/*`", "`PEOPLE-OPS` + Quản trị/Kiểm toán cấp cao", "Nhân sự `developer@secops.local` và `pentester@secops.local` bị chặn `403 Forbidden` trên `/api/people/requisitions` & `/api/people/onboarding`."),
    ("`@CheckResourceAcl('PROJECT' / 'DOCUMENT')`", "`/api/vulns/projects/:id`, `/api/dms/documents/:id`", "Thành viên có bản ghi `resource_acls` hợp lệ (`READ < WRITE < ADMIN`)", "Chặn triệt để tấn công IDOR cùng phòng ban/khác dự án khi người dùng cố tình thay đổi UUID trên đường dẫn URL."),
]

USE_CASE_SPECS = [
    {
        "id": "UC-01",
        "name": "Đăng nhập OAuth2/Local, xác thực TOTP 2FA và xoay vòng Refresh Token",
        "actors": "Employee (6 Khối), Google / GitHub OAuth2 Provider",
        "summary": "Xác thực thông tin định danh nội bộ hoặc SSO OAuth2, kiểm tra thử thách TOTP 2FA (RFC 6238) và cấp cặp JWT Access Token 15 phút kèm HttpOnly Refresh Cookie có phát hiện tái sử dụng chuỗi phiên.",
        "preconditions": "Tài khoản tồn tại trong bảng `users`, `is_active = true`, `deleted_at IS NULL`.",
        "postconditions": "Bản ghi `sessions` được khởi tạo kèm `family_id` và `refresh_token_hash` (SHA-256); người dùng được điều hướng vào đúng Workspace mặc định của Khối trực thuộc.",
        "main_flow": [
            "1. Người dùng truy cập `/auth/login`, nhập Email/Mật khẩu hoặc chọn đăng nhập qua Google/GitHub OAuth2 và gửi `POST /api/auth/login`.",
            "2. `AuthService` đối chiếu mật khẩu qua `bcrypt.compare()` và nạp danh sách vai trò `user_roles` cùng phòng ban `department_members`.",
            "3. Nếu `totp_enabled == true`, hệ thống tạo mã thách thức tạm lưu vào Redis (TTL 300s) và chuyển hướng sang `/auth/2fa` để người dùng nhập mã TOTP 6 chữ số.",
            "4. `TotpService` xác minh mã RFC 6238; `SessionService` tạo phiên mới, đặt Cookie `HttpOnly` và trả về `accessToken`.",
            "5. Khi `accessToken` hết hạn, `apiFetch` tự động gọi `POST /api/auth/refresh` để xoay vòng mã băm Refresh Token mới trên cùng `family_id`.",
        ],
        "alt_flow": [
            "3a. Tài khoản chưa bật 2FA được cấp thẳng cặp Token và điều hướng tới Workspace của phòng ban chính (`primary_department_id`).",
        ],
        "exc_flow": [
            "E1. Sai mật khẩu hoặc mã TOTP không hợp lệ: Trả về `401 Unauthorized`.",
            "E2. Phát hiện sử dụng lại Refresh Token cũ đã xoay vòng: Thu hồi toàn bộ các phiên cùng `family_id` (`TOKEN_REUSE_DETECTED`) và trả về `401 Unauthorized`.",
        ],
        "rules": "Bảng liên quan: `users`, `sessions`, `department_members`, `user_roles`, `audit_logs`.",
    },
    {
        "id": "UC-02",
        "name": "Kiểm soát phân quyền 3 lớp RBAC, Department Scope và Resource ACL chống IDOR",
        "actors": "Employee, SUPER_ADMIN, SECURITY_LEAD",
        "summary": "Thực thi đồng thời ba lớp kiểm tra quyền hạn trên từng yêu cầu HTTP nhằm cô lập dữ liệu giữa 6 Khối nghiệp vụ và bảo vệ từng bản ghi dự án/tài liệu nhạy cảm.",
        "preconditions": "Người gọi đã xác thực JWT hợp lệ qua `JwtAuthGuard`.",
        "postconditions": "Yêu cầu hợp lệ được phép truy cập dịch vụ miền; mọi truy cập trái phép liên phòng ban hoặc thiếu ACL bị từ chối tức thì với mã `403 Forbidden`.",
        "main_flow": [
            "1. Yêu cầu HTTP đi vào Controller được gắn `@UseGuards(DepartmentGuard, PermissionsGuard, ResourceAclGuard)`.",
            "2. `DepartmentGuard` đối chiếu `user.departmentCodes` với `@RequireDepartment(...)` (cho phép `SUPER_ADMIN`, `ADMIN`, `EXEC_AUDITOR` đi qua phục vụ quản trị/kiểm toán).",
            "3. `PermissionsGuard` kiểm tra tập quyền hiệu lực của vai trò trong bảng `role_permissions` so với `@RequirePermissions(...)`.",
            "4. `ResourceAclGuard` trích xuất UUID mục tiêu trên URL và kiểm tra bảng `resource_acls` thỏa mãn thứ bậc `READ < WRITE < ADMIN`.",
        ],
        "alt_flow": [
            "2a. Quản trị viên cập nhật nóng quyền vai trò tại `/ws/exec/iam-matrix` (`PUT /api/rbac/roles/:id/permissions`), hiệu lực áp dụng ngay ở truy vấn kế tiếp.",
        ],
        "exc_flow": [
            "E1. Nhân sự khác phòng ban (ví dụ `hr@secops.local` gọi `/api/sec/overview`): `DepartmentGuard` ném `403 Forbidden`.",
            "E2. Kỹ sư truy cập dự án Pentest không được gán thành viên: `ResourceAclGuard` ném `403 Forbidden`.",
        ],
        "rules": "Bảng liên quan: `departments`, `department_members`, `roles`, `permissions`, `role_permissions`, `resource_acls`.",
    },
    {
        "id": "UC-03",
        "name": "Giám sát Executive Cockpit, duyệt đa hình hợp nhất và hậu kiểm Audit JSON Diff",
        "actors": "SUPER_ADMIN, ADMIN, EXEC_AUDITOR",
        "summary": "Cung cấp bức tranh toàn cảnh về rủi ro SLA, hiệu suất CI/CD, tuyển dụng trên toàn Tập đoàn, xử lý tập trung 4 luồng phê duyệt đa hình và tra cứu chênh lệch dữ liệu kiểm toán.",
        "preconditions": "Người dùng thuộc khối `EXEC-GRC` hoặc mang vai trò quản trị/kiểm toán cấp cao.",
        "postconditions": "Quyết định phê duyệt được lưu vào `approval_logs`, phát sự kiện đồng bộ tới phân hệ đích và lưu vết đầy đủ trong `audit_logs`.",
        "main_flow": [
            "1. Người dùng mở `/ws/exec/cockpit` (`GET /api/exec/cockpit`) để theo dõi tỷ lệ tuân thủ SLA, lỗ hổng quá hạn, tần suất triển khai và trạng thái đồng bộ của các `ManagedSystem`.",
            "2. Tại `/ws/exec/approvals`, người duyệt lọc các yêu cầu `PENDING` thuộc 4 loại (`OFFER`, `DOCUMENT`, `VULN_EXCEPTION`, `DEPLOYMENT`) và thực hiện `Approve` / `Reject` kèm nhận xét.",
            "3. Tại `/ws/exec/audit-logs`, kiểm toán viên lọc theo phòng ban/phương thức HTTP và mở hộp thoại JSON Diff để đối chiếu `old_data` và `new_data`.",
        ],
        "alt_flow": [
            "2a. Nếu quy trình có nhiều bước (`current_step < total_steps`), hệ thống tăng `current_step` để chuyển tới cấp phê duyệt kế tiếp.",
        ],
        "exc_flow": [
            "E1. Người duyệt không mang vai trò yêu cầu của bước hiện tại: `ApprovalEngineService` trả về `403 Forbidden`.",
        ],
        "rules": "Bảng liên quan: `approval_workflows`, `approval_steps`, `approval_requests`, `approval_logs`, `audit_logs`.",
    },
    {
        "id": "UC-04",
        "name": "Duyệt kho mã nguồn Git, tạo Pull Request Split Diff và kiểm tra chốt chặn Merge Gate",
        "actors": "DEVELOPER, ENG_LEAD, Gitea Git Engine",
        "summary": "Quản lý kho mã ứng dụng trong tổ chức `eng-prod`, duyệt cây tệp/lịch sử Commit trực tiếp từ Gitea, thực hiện đánh giá mã nguồn và chặn hợp nhất PR nếu vi phạm chính sách an ninh.",
        "preconditions": "Tài khoản thuộc khối `ENG-PROD` có quyền `git:read` / `git:write`; kho mã đã đồng bộ trên Gitea (`gitea:3002`).",
        "postconditions": "Pull Request đạt chuẩn CI và Security Gate được hợp nhất trên Gitea, cập nhật `status = MERGED` và kích hoạt Pipeline sau hợp nhất.",
        "main_flow": [
            "1. Kỹ sư truy cập `/ws/eng/repos/core-payment-gateway/code` (`GET /api/eng/repos/:repo/overview` & `/blob`) để xem cây mã nguồn, nhánh và nội dung tệp thời gian thực từ Gitea.",
            "2. Kỹ sư commit thay đổi lên nhánh tính năng và mở Pull Request tại `/ws/eng/repos/core-payment-gateway/pulls` (`POST /api/eng/repos/:repo/pulls`).",
            "3. Trưởng nhóm kỹ thuật xem so sánh Unified / Split Diff (`GET /api/eng/repos/:repo/pulls/:prNumber/diff`), gửi đánh giá `APPROVED` và nhấn `Merge Pull Request`.",
            "4. `EngQaService.mergePullRequest()` kiểm tra `SecurityGatePolicy` đang kích hoạt: xác nhận `security_gate_status != BLOCKED` và số lỗ hổng `CRITICAL` mở bằng 0 trước khi gọi Gitea API hợp nhất.",
        ],
        "alt_flow": [
            "3a. Người đánh giá gửi trạng thái `CHANGES_REQUESTED` kèm bình luận dòng mã để yêu cầu tác giả chỉnh sửa bổ sung.",
        ],
        "exc_flow": [
            "E1. Kho mã đang tồn tại lỗ hổng `CRITICAL` mở hoặc `block_pr_merge == true` bị vi phạm: Hệ thống từ chối hợp nhất với mã `400 Bad Request`.",
        ],
        "rules": "Bảng liên quan: `git_repositories`, `git_pull_requests`, `git_pr_reviews`, `security_gate_policies`, `cicd_pipelines`.",
    },
    {
        "id": "UC-05",
        "name": "Xử lý Gitea Push/PR Webhook, thực thi Pipeline CI 3 chặng và tự động mở Ticket Lỗ hổng",
        "actors": "Gitea Git Engine, ENG_LEAD, SECURITY_LEAD",
        "summary": "Tiếp nhận sự kiện Push/PR có chữ ký HMAC-SHA256 từ Gitea, khởi chạy chuỗi chặng `LINT_BUILD -> UNIT_TEST -> SECURITY_SCAN` và tự động sinh bản ghi lỗ hổng khi phát hiện vi phạm.",
        "preconditions": "Kho mã đã đăng ký Webhook trỏ tới `/api/gitea/webhooks` kèm khóa bí mật `webhook_secret`.",
        "postconditions": "Bản ghi `cicd_pipelines` lưu đầy đủ trạng thái từng chặng và `logs_text`; hệ thống đích được đánh dấu `OUT_OF_SYNC` nếu nhánh `main` có Commit mới.",
        "main_flow": [
            "1. Khi có `git push` lên Gitea hoặc kích hoạt thủ công tại `/ws/eng/pipelines`, hệ thống xác thực chữ ký `X-Gitea-Signature` bằng thuật toán `HMAC-SHA256`.",
            "2. Dịch vụ khởi tạo `CiCdPipeline` và thực thi tuần tự 3 chặng: `LINT_BUILD`, `UNIT_TEST` và `SECURITY_SCAN`.",
            "3. Ở chặng `SECURITY_SCAN`, hệ thống đối chiếu kết quả quét với `SecurityGatePolicy` hiện hành.",
            "4. Nếu hoàn tất sạch, `PipelineStatus` chuyển sang `SUCCESS` và cập nhật `latest_commit_sha` cho kho mã.",
        ],
        "alt_flow": [
            "3a. Nếu phát hiện lỗi bảo mật vượt ngưỡng `max_critical_vulns`, hệ thống đặt `PipelineStatus = BLOCKED_GATE`, tự động ghi nhận `Vulnerability` gắn `commit_sha` và phát thông báo `SLA_BREACH` / `PIPELINE_FAILED`.",
        ],
        "exc_flow": [
            "E1. Chữ ký HMAC-SHA256 của gói tin Webhook không khớp: Từ chối ngay với mã `401 Unauthorized`.",
        ],
        "rules": "Bảng liên quan: `git_repositories`, `cicd_pipelines`, `managed_systems`, `vulnerabilities`, `notifications`.",
    },
    {
        "id": "UC-06",
        "name": "Ghi nhận lỗ hổng gắn Git Commit, định lượng CVSS v3.1/SLA và kiểm thử xác minh lại (Retest)",
        "actors": "PENTESTER, DEVELOPER, SECURITY_LEAD",
        "summary": "Quản lý khép kín vòng đời lỗ hổng bảo mật từ lúc phát hiện trên tệp/commit mã nguồn, đính kèm bằng chứng PoC trên MinIO cho tới khi kiểm chứng bản vá độc lập.",
        "preconditions": "Người thực hiện thuộc `CYBER-SEC` (hoặc thành viên dự án có quyền `vuln:write`).",
        "postconditions": "Lỗ hổng được tính điểm CVSS v3.1 chính xác, gán hạn `sla_deadline` và chỉ chuyển sang `CLOSED` sau khi Kiểm thử viên xác nhận bản vá thành công.",
        "main_flow": [
            "1. Tại `/ws/sec/vulnerabilities`, Kiểm thử viên tạo lỗ hổng mới gắn `repoId`, `commitSha`, `filePath` và chuỗi vector CVSS v3.1 (`POST /api/sec/vulnerabilities`).",
            "2. Hệ thống tự động tính `cvss_score`, phân loại `severity` và tính thời hạn khắc phục `sla_deadline`; người dùng tải tệp PoC lên MinIO (`POST /api/sec/vulnerabilities/:id/pocs`).",
            "3. Kỹ sư `ENG-PROD` vá lỗi trên mã nguồn, cập nhật `commitSha` bản vá và chuyển trạng thái sang `READY_FOR_RETEST`.",
            "4. Kiểm thử viên thực hiện kiểm thử lại trên Commit mới và xác nhận chuyển trạng thái sang `CLOSED` (`resolved_at = now()`).",
        ],
        "alt_flow": [
            "4a. Nếu bản vá chưa khắc phục triệt để, Kiểm thử viên chuyển trạng thái quay về `IN_PROGRESS` kèm bình luận kỹ thuật.",
        ],
        "exc_flow": [
            "E1. Lập trình viên tự ý gọi API đặt trạng thái `CLOSED`: Bị từ chối `403 Forbidden` theo nguyên tắc phân tách nhiệm vụ.",
        ],
        "rules": "Bảng liên quan: `vuln_projects`, `vulnerabilities`, `vulnerability_pocs`, `vulnerability_comments`.",
    },
    {
        "id": "UC-07",
        "name": "Trình duyệt ngoại lệ chấp nhận rủi ro bảo mật (VULN_EXCEPTION Workflow)",
        "actors": "SECURITY_LEAD, ADMIN",
        "summary": "Kiểm soát chặt chẽ việc tạm chấp nhận rủi ro đối với lỗ hổng chưa thể khắc phục ngay thông qua quy trình phê duyệt đa hình 2 cấp.",
        "preconditions": "Lỗ hổng đang mở; người đề xuất cung cấp đầy đủ giải trình kỹ thuật và biện pháp kiểm soát bù trừ.",
        "postconditions": "Lỗ hổng chỉ chuyển sang `RISK_ACCEPTED` sau khi cả `SECURITY_LEAD` và `ADMIN` phê duyệt hoàn tất trên Approval Engine.",
        "main_flow": [
            "1. Từ giao diện chi tiết lỗ hổng tại `/ws/sec/vulnerabilities`, người dùng gửi yêu cầu ngoại lệ (`POST /api/sec/vulnerabilities/:id/request-exception`).",
            "2. `SecInfraService` lưu `risk_justification` và khởi tạo `ApprovalRequest` loại `VULN_EXCEPTION` (`DEFAULT_VULN_EXCEPTION_WORKFLOW` 2 bước).",
            "3. `SECURITY_LEAD` duyệt Bước 1 và `ADMIN` duyệt Bước 2 tại `/ws/exec/approvals`.",
            "4. Sự kiện `ApprovalEvents.VULN_EXCEPTION_APPROVED` tự động chuyển trạng thái lỗ hổng sang `RISK_ACCEPTED`.",
        ],
        "alt_flow": [
            "3a. Nếu cấp thẩm quyền từ chối (`REJECTED`), lỗ hổng giữ nguyên trạng thái đang mở và tiếp tục tính cam kết SLA.",
        ],
        "exc_flow": [
            "E1. Gọi `PATCH` đặt trực tiếp `status = RISK_ACCEPTED` mà không có yêu cầu `VULN_EXCEPTION` đã duyệt: Hệ thống chặn với mã `400 Bad Request`.",
        ],
        "rules": "Bảng liên quan: `vulnerabilities`, `approval_requests`, `approval_logs`, `audit_logs`.",
    },
    {
        "id": "UC-08",
        "name": "Kết xuất báo cáo đánh giá an ninh mạng tự động sang kho tài liệu Tập đoàn DMS",
        "actors": "SECURITY_LEAD, PENTESTER",
        "summary": "Tổng hợp tự động số liệu rủi ro CVSS v3.1, tình trạng tuân thủ SLA và chi tiết kỹ thuật các lỗ hổng thành báo cáo chính thức lưu trữ đa phiên bản trên MinIO và DMS.",
        "preconditions": "Người thực hiện thuộc `CYBER-SEC` có quyền `vuln:export`.",
        "postconditions": "Tài liệu báo cáo (`v1.0`, `v2.0`...) được tải lên bucket `dms-files` của MinIO và phát hành vào thư mục `/security-assessments` của DMS kèm phân quyền `ResourceAcl`.",
        "main_flow": [
            "1. Người dùng xem trước nội dung tại `/ws/sec/reports` (`GET /api/sec/reports/preview`) và nhấn `Push Report to Corporate DMS` (`POST /api/sec/reports/generate`).",
            "2. Dịch vụ truy vấn toàn bộ dự án, lỗ hổng, điểm CVSS và kết xuất văn bản Markdown chuẩn hóa.",
            "3. Tệp báo cáo được tải lên MinIO qua `StorageService.uploadBuffer()` kèm mã băm toàn vẹn SHA-256.",
            "4. Hệ thống tạo mới hoặc nâng phiên bản `DmsDocument` + `DmsDocumentVersion` trong thư mục `/security-assessments` và trả về mã tài liệu DMS.",
        ],
        "alt_flow": [
            "4a. Nếu xuất lại báo cáo cho cùng dự án sau đợt Retest, hệ thống tự động tạo phiên bản kế tiếp (`v2.0`) bảo toàn lịch sử `v1.0`.",
        ],
        "exc_flow": [
            "E1. Tài khoản không có quyền `vuln:export` hoặc khác phòng ban: Bị chặn `403 Forbidden`.",
        ],
        "rules": "Bảng liên quan: `vuln_projects`, `vulnerabilities`, `files`, `file_versions`, `dms_folders`, `dms_documents`, `dms_document_versions`.",
    },
    {
        "id": "UC-09",
        "name": "Quản lý danh mục Managed Systems và kho cấu hình khai báo GitOps",
        "actors": "INFRA_LEAD, Gitea Git Engine",
        "summary": "Theo dõi trạng thái đồng bộ giữa phiên bản đang vận hành (`live_commit_sha`) và phiên bản mong muốn trên Git (`desired_commit_sha`), đồng thời duyệt cấu hình Kubernetes/Docker/Firewall trực tiếp từ Gitea.",
        "preconditions": "Người thực hiện thuộc khối `INFRA-SRE` có quyền `infra:read` / `infra:manage`.",
        "postconditions": "Hệ thống phản ánh chính xác trạng thái `SYNCED` hoặc `OUT_OF_SYNC` và hiển thị nội dung tệp YAML thực tế từ kho `infra-sre/k8s-gitops-manifests`.",
        "main_flow": [
            "1. Kỹ sư SRE mở `/ws/infra/systems` (`GET /api/infra/systems`) để kiểm tra các hệ thống trọng yếu (`SYS-PAY-PROD`, `SYS-PORTAL-PROD`), chỉ số CPU/RAM và độ lệch Commit SHA.",
            "2. Kỹ sư mở `/ws/infra/gitops-repos` (`GET /api/infra/gitops-repos/:repo/manifests`) để kiểm tra cây thư mục và nội dung các tệp triển khai Kubernetes/NetworkPolicy trên Gitea.",
            "3. Khi cần đăng ký dịch vụ mới, kỹ sư gửi `POST /api/infra/systems` liên kết hệ thống với `governing_repo_id` và `gitops_repo_id`.",
        ],
        "alt_flow": [
            "1a. Khi có Commit mới đẩy lên nhánh mục tiêu của kho mã trên Gitea, bộ xử lý Webhook tự động chuyển `sync_status` của hệ thống liên quan sang `OUT_OF_SYNC`.",
        ],
        "exc_flow": [
            "E1. Mã hệ thống trùng lặp hoặc kho Git liên kết không tồn tại: Trả về `409 Conflict` / `404 Not Found`.",
        ],
        "rules": "Bảng liên quan: `managed_systems`, `git_repositories`, `system_deployments`.",
    },
    {
        "id": "UC-10",
        "name": "Thực thi đồng bộ Production CD khóa 3 chốt chặn và khôi phục tức thời (1-Click Rollback)",
        "actors": "INFRA_LEAD, QA_LEAD, EXEC-GRC Approver",
        "summary": "Đảm bảo không một bản dựng nào được đẩy lên Production nếu thiếu phê duyệt `DEPLOYMENT`, thiếu xác nhận `QA Sign-off` hoặc còn tồn tại lỗ hổng `CRITICAL`, đồng thời hỗ trợ hoàn tác tức thì khi có sự cố.",
        "preconditions": "Người thực hiện thuộc `INFRA-SRE` có quyền `infra:deploy`; bản ghi `SystemDeployment` đã được khởi tạo.",
        "postconditions": "Khi cả 3 chốt chặn đạt chuẩn, `SystemDeployment` chuyển sang `SUCCEEDED` và `ManagedSystem` cập nhật `live_commit_sha = commit_sha`, `sync_status = SYNCED`.",
        "main_flow": [
            "1. Kỹ sư SRE khởi tạo yêu cầu triển khai tại `/ws/infra/deployments` (`POST /api/infra/deployments/request`), sinh yêu cầu phê duyệt đa hình `DEPLOYMENT`.",
            "2. `QA_LEAD` và `INFRA_LEAD` / `ADMIN` hoàn tất phê duyệt các bước của yêu cầu `DEPLOYMENT`.",
            "3. Kỹ sư SRE nhấn `Execute CD Sync` (`POST /api/infra/deployments/:id/sync`).",
            "4. `SecInfraService.syncDeployment()` kiểm tra nghiêm ngặt đồng thời 3 điều kiện: (i) `ApprovalRequest(DEPLOYMENT) == APPROVED`, (ii) `QaSignOff == APPROVED` (`all_checks_passed == true`), và (iii) số lỗ hổng `CRITICAL` mở trên kho mã chủ quản bằng 0.",
            "5. Hệ thống cập nhật nguyên tử trạng thái triển khai `SUCCEEDED` và đồng bộ `ManagedSystem.live_commit_sha`.",
        ],
        "alt_flow": [
            "6a. Nếu giám sát sau triển khai phát hiện lỗi, kỹ sư SRE nhấn `1-Click Rollback` (`POST /api/infra/deployments/:id/rollback`) để tạo bản ghi hoàn tác (`is_rollback = true`) và khôi phục tức thì `live_commit_sha` về `previous_commit_sha`.",
        ],
        "exc_flow": [
            "E1. Bất kỳ chốt chặn nào trong 3 chốt chặn chưa đạt: Hệ thống chặn đứng thao tác triển khai với mã `400 Bad Request` / `403 Forbidden` và nêu rõ tên chốt chặn vi phạm.",
        ],
        "rules": "Bảng liên quan: `system_deployments`, `managed_systems`, `approval_requests`, `qa_sign_offs`, `security_gate_policies`, `vulnerabilities`.",
    },
    {
        "id": "UC-11",
        "name": "Quản lý lịch phát hành Release Train, chạy E2E Suite và phân loại lỗi hồi quy QaDefect",
        "actors": "QA_LEAD, DEVELOPER",
        "summary": "Điều phối chu kỳ đóng băng nhánh phát hành, kích hoạt kiểm thử tự động trên kho `qa-rel/playwright-e2e-suite` và theo dõi khắc phục các lỗi hồi quy gắn với Pull Request.",
        "preconditions": "Người thực hiện thuộc khối `QA-REL` có quyền `qa:read` / `qa:write`.",
        "postconditions": "Kết quả kiểm thử (số ca đạt/lỗi, độ phủ mã nguồn, thời gian chạy) và danh sách lỗi `QaDefect` được liên kết chính xác với `ReleaseTrain`.",
        "main_flow": [
            "1. Trưởng khối QA tạo hoặc đóng băng đợt phát hành tại `/ws/qa/releases` (`POST/PATCH /api/qa/releases`, ví dụ `REL-2026.12` chuyển sang `FROZEN`).",
            "2. Tại `/ws/qa/test-runs`, QA kích hoạt chạy bộ kiểm thử tự động (`POST /api/qa/test-runs`), thu thập thống kê `passed_tests`, `failed_tests`, `coverage_percent`.",
            "3. Nếu phát hiện lỗi hồi quy, QA ghi nhận tại `/ws/qa/defects` (`POST /api/qa/defects`) gắn `pull_request_id`, `commit_sha`, cờ `is_blocker` và giao cho kỹ sư sửa lỗi.",
        ],
        "alt_flow": [
            "3a. Sau khi bản sửa lỗi được xác minh trên nhánh phát hành, QA chuyển trạng thái lỗi từ `FIXED_IN_PR` sang `VERIFIED`.",
        ],
        "exc_flow": [
            "E1. Truy cập từ tài khoản ngoài khối `QA-REL`: Bị `DepartmentGuard` từ chối với mã `403 Forbidden`.",
        ],
        "rules": "Bảng liên quan: `release_trains`, `test_suite_runs`, `qa_defects`, `git_pull_requests`.",
    },
    {
        "id": "UC-12",
        "name": "Thực hiện danh mục kiểm tra chất lượng và ký duyệt bắt buộc QA Release Sign-Off",
        "actors": "QA_LEAD",
        "summary": "Xác nhận toàn bộ tiêu chí chất lượng và an toàn trước khi mở khóa cho phép khối Hạ tầng triển khai phiên bản mới lên môi trường Production.",
        "preconditions": "Đợt phát hành `ReleaseTrain` đã có kết quả kiểm thử và không còn lỗi chặn phát hành (`is_blocker = true`) chưa đóng.",
        "postconditions": "Bản ghi `qa_sign_offs` đạt trạng thái `APPROVED` (`all_checks_passed = true`), đồng thời `ReleaseTrain` chuyển sang trạng thái `READY_FOR_DEPLOY`.",
        "main_flow": [
            "1. Trưởng khối QA mở màn hình `/ws/qa/sign-off`, chọn bản ghi kiểm tra (ví dụ `QASO-2026-001`) gắn với hệ thống đích và `commit_sha` ứng viên.",
            "2. QA rà soát và đánh dấu hoàn thành từng hạng mục trong `checklist_items` (100% E2E đạt, 0 lỗ hổng Critical, đã kiểm tra phương án Rollback).",
            "3. QA nhập ghi chú quyết định và nhấn `Sign Off Release for Production CD` (`PATCH /api/qa/sign-offs/:id/approve`).",
            "4. Hệ thống kiểm tra 100% mục kiểm tra mang giá trị `checked == true`, cập nhật `status = APPROVED`, `signed_off_by_id`, `signed_off_at` và nâng `ReleaseTrain` lên `READY_FOR_DEPLOY`.",
        ],
        "alt_flow": [
            "2a. QA lưu nháp tiến độ kiểm tra qua `PATCH /api/qa/sign-offs/:id` khi đang chờ xác minh nốt hạng mục cuối.",
        ],
        "exc_flow": [
            "E1. Còn bất kỳ mục kiểm tra nào chưa đánh dấu hoặc còn tồn tại Blocker Defect đang mở: Hệ thống từ chối ký duyệt với mã `400 Bad Request`.",
        ],
        "rules": "Bảng liên quan: `qa_sign_offs`, `release_trains`, `qa_defects`, `system_deployments`.",
    },
    {
        "id": "UC-13",
        "name": "Quản lý yêu cầu định biên nhân sự (JobRequisition) và xuất bản tin tuyển dụng ATS 1-Click",
        "actors": "HR (PEOPLE-OPS), ADMIN",
        "summary": "Kiểm soát kế hoạch tăng trưởng nhân sự, khung ngân sách lương theo từng Khối và tự động hóa việc mở vị trí tuyển dụng trên hệ thống ATS từ định biên đã phê duyệt.",
        "preconditions": "Người thực hiện thuộc khối `PEOPLE-OPS` có quyền `ats:write` / `ats:manage`.",
        "postconditions": "Yêu cầu định biên được duyệt (`APPROVED`) và sinh tự động bản ghi `ats_jobs` (`OPEN`) kế thừa đầy đủ phòng ban, vai trò mục tiêu, số lượng tuyển và dải ngân sách.",
        "main_flow": [
            "1. Chuyên viên HR mở `/ws/people/requisitions`, tạo yêu cầu định biên mới (`POST /api/people/requisitions`) chỉ định phòng ban đích (`CYBER-SEC`, `ENG-PROD`...), vai trò RBAC mục tiêu, số lượng cần tuyển và dải ngân sách.",
            "2. Cấp quản lý phê duyệt yêu cầu định biên (`POST /api/people/requisitions/:id/approve`), cập nhật `status = APPROVED` và `approved_by_id`.",
            "3. HR nhấn nút `Publish ATS Job Opening` (`POST /api/people/requisitions/:id/publish-job`) ngay trên dòng định biên đã duyệt.",
            "4. `PeopleService.publishJobFromRequisition()` tự động sinh mã `JOB-YYYY-DEPT-XXXX`, khởi tạo vị trí tuyển dụng `OPEN` liên kết `requisition_id` và `department_id`.",
        ],
        "alt_flow": [
            "2a. Định biên có thể được tạm hoãn (`ON_HOLD`) hoặc tự động chuyển sang `FILLED` khi số lượng nhân sự Onboard đạt đủ `headcount`.",
        ],
        "exc_flow": [
            "E1. Nhấn xuất bản tin tuyển dụng khi định biên đang ở trạng thái `DRAFT` hoặc `OPEN` (chưa `APPROVED`): Hệ thống chặn với mã `400 Bad Request`.",
        ],
        "rules": "Bảng liên quan: `job_requisitions`, `ats_jobs`, `departments`, `roles`.",
    },
    {
        "id": "UC-14",
        "name": "Điều phối Kanban ứng viên 7 giai đoạn, đồng bộ lịch phỏng vấn và trình duyệt OFFER",
        "actors": "HR, Hiring Manager, Google Calendar API, ADMIN",
        "summary": "Quản lý toàn diện hành trình ứng viên trên bảng kéo thả 7 cột, đồng bộ lịch phỏng vấn Google Calendar, tổng hợp phiếu điểm Scorecard và phê duyệt đề xuất lương qua Approval Engine.",
        "preconditions": "Tin tuyển dụng đang mở (`OPEN`); người thực hiện thuộc `PEOPLE-OPS`.",
        "postconditions": "Ứng viên vượt qua phỏng vấn được khởi tạo `AtsOffer`, tự động kích hoạt quy trình duyệt `OFFER` 2 bước và chuyển sang cột `OFFERED` ngay khi được chấp thuận.",
        "main_flow": [
            "1. Tại `/ws/people/ats`, HR thêm ứng viên kèm hồ sơ CV (`POST /api/people/ats/candidates`) và kéo thả qua các cột `APPLIED -> SCREENING -> INTERVIEW`.",
            "2. HR lên lịch phỏng vấn (`POST /api/people/ats/candidates/:id/interviews`), đồng bộ sự kiện qua `GoogleCalendarService` và thu thập phiếu chấm điểm `1-5` trên 4 tiêu chí (`POST /api/people/ats/interviews/:id/scorecards`).",
            "3. HR lập đề nghị lương thưởng (`POST /api/people/ats/candidates/:id/offers`), hệ thống chuyển ứng viên sang `OFFER_PENDING` và gửi yêu cầu `OFFER` tới `ApprovalEngineService`.",
            "4. Sau khi `HR` (Bước 1) và `ADMIN` (Bước 2) phê duyệt yêu cầu, trạng thái đề xuất lương chuyển sang `APPROVED` và thẻ ứng viên tự động tiến sang cột `OFFERED`.",
        ],
        "alt_flow": [
            "2a. Ứng viên không đạt yêu cầu ở bất kỳ vòng nào được chuyển sang cột kết thúc `REJECTED`.",
        ],
        "exc_flow": [
            "E1. Điểm thành phần Scorecard nằm ngoài khoảng nguyên `[1..5]` hoặc thời gian kết thúc phỏng vấn sớm hơn thời gian bắt đầu: Trả về `400 Bad Request`.",
        ],
        "rules": "Bảng liên quan: `ats_candidates`, `ats_interviews`, `ats_scorecards`, `ats_offers`, `approval_requests`.",
    },
    {
        "id": "UC-15",
        "name": "Thực thi Onboarding nguyên tử cấp phát IAM User, Gitea Organization và hồ sơ DMS",
        "actors": "HR, Gitea Git Engine, MinIO S3",
        "summary": "Chuyển đổi ứng viên có Offer đã duyệt thành nhân sự chính thức chỉ bằng một thao tác duy nhất, đồng bộ xuyên suốt cơ sở dữ liệu IAM, hệ thống quản lý mã nguồn Gitea và kho lưu trữ DMS.",
        "preconditions": "Người thực hiện có quyền `ats:onboard`; ứng viên có `AtsOffer` ở trạng thái `APPROVED` và chưa từng được tiếp nhận (`onboarded_user_id IS NULL`).",
        "postconditions": "Tài khoản `User` mới đăng nhập được ngay vào đúng phòng ban đích, sở hữu tài khoản Gitea thuộc Tổ chức của phòng ban đó (`gitea_access_granted = true`) và có bộ hồ sơ CV + NDA lưu tại `/hr-onboarding`.",
        "main_flow": [
            "1. Tại `/ws/people/onboarding`, HR kiểm tra ứng viên trong hàng đợi sẵn sàng, xác nhận phòng ban đích, vai trò RBAC và nhấn `Execute Atomic Onboarding` (`POST /api/people/onboarding/:candidateId`).",
            "2. `PeopleService.onboardCandidate()` đảm bảo tệp CV và bản cam kết Signed Offer & NDA đã được lưu trữ lên MinIO S3 qua `StorageService`.",
            "3. Trong giao dịch `prisma.$transaction`: tạo `User` (`EMP-YYYY-XXXXXX`), tạo `DepartmentMember` (`is_primary = true`), tạo `UserRole`, cập nhật `AtsCandidate = HIRED`, tăng `filled_count` của `JobRequisition` và phát hành 2 tài liệu `DOC-CV` + `DOC-NDA` vào thư mục `/hr-onboarding` kèm `ResourceAcl`.",
            "4. Hệ thống gọi `GiteaBridgeService.provisionUserAndGrantOrgAccess()` để tạo tài khoản trên máy chủ Gitea và thêm trực tiếp vào Team của Tổ chức phòng ban đích (ví dụ `cyber-sec`), đánh dấu `gitea_access_granted = true`.",
            "5. Giao diện hiển thị biên nhận hoàn tất gồm thông tin đăng nhập, mã nhân viên, tài khoản/tổ chức Gitea và liên kết tới hồ sơ DMS.",
        ],
        "alt_flow": [
            "3a. Khi `filled_count` sau khi cộng thêm bằng `headcount` của định biên, `JobRequisition` tự động chuyển trạng thái hoàn tất `FILLED`.",
        ],
        "exc_flow": [
            "E1. Ứng viên chưa có Offer `APPROVED` hoặc email đã tồn tại trong bảng `users`: Trả về `400 Bad Request` / `409 Conflict`.",
        ],
        "rules": "Bảng liên quan: `users`, `department_members`, `user_roles`, `ats_candidates`, `ats_offers`, `job_requisitions`, `dms_documents`, `dms_document_versions`, `resource_acls`, `notifications`.",
    },
    {
        "id": "UC-16",
        "name": "Quản trị tài liệu đa phiên bản DMS và đồng bộ Sổ tay Nhân sự từ Gitea",
        "actors": "HR, Gitea Git Engine, MinIO S3, SECURITY_LEAD",
        "summary": "Quản lý kho tài liệu phân cấp của Tập đoàn, tải lên phiên bản mới (`v1.0 -> v2.0`), phân quyền chia sẻ `ResourceAcl`, phê duyệt `DOCUMENT` và đồng bộ trực tiếp Sổ tay Nhân sự từ kho Git `people-ops/employee-handbook`.",
        "preconditions": "Người thực hiện thuộc `PEOPLE-OPS` có quyền `dms:write` / `dms:publish`.",
        "postconditions": "Tài liệu `DOC-POL-2026-001` lưu trữ nội dung Markdown mới nhất kèm mã `synced_commit_sha` từ Gitea và đối tượng phiên bản tương ứng trên MinIO S3.",
        "main_flow": [
            "1. Tại `/ws/people/dms`, HR nhấn nút `Sync Employee Handbook from Gitea` (`POST /api/people/dms/sync-handbook`).",
            "2. `PeopleService.syncEmployeeHandbookFromGitea()` gọi `GiteaBridgeService` đọc `README.md`, `chapters/01-security-and-acceptable-use.md` và mã `commitSha` mới nhất trên nhánh `main` của kho `people-ops/employee-handbook`.",
            "3. Hệ thống đẩy bản chụp nội dung mới lên MinIO qua `StorageService.uploadNewVersionBuffer()`, khởi tạo phiên bản kế tiếp (`v2.0`...) cho tài liệu `DOC-POL-2026-001` trong thư mục `/corporate-policies` và cập nhật `synced_commit_sha`.",
            "4. Đối với các tài liệu chính sách soạn thảo mới, người dùng tải lên phiên bản nháp (`DRAFT`), cấu hình chia sẻ qua hộp thoại `ResourceAcl` và nhấn `Submit Approval` (`POST /api/people/dms/documents/:id/publish`) để trình duyệt quy trình `DOCUMENT`.",
        ],
        "alt_flow": [
            "1a. Nếu chạy đồng bộ kèm cờ `submitForApproval = true`, phiên bản đồng bộ mới được giữ ở trạng thái `DRAFT` và tự động gửi yêu cầu phê duyệt ban hành.",
        ],
        "exc_flow": [
            "E1. Tệp chương sổ tay không tồn tại trên nhánh chỉ định của Gitea: Trả về `404 Not Found`.",
        ],
        "rules": "Bảng liên quan: `dms_folders`, `dms_documents`, `dms_document_versions`, `git_repositories`, `files`, `file_versions`, `resource_acls`, `approval_requests`.",
    },
]
