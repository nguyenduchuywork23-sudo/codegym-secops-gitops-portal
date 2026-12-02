"""Chapter 3 & Chapter 4 design descriptions, 42-diagram catalog, 43-table & 682-column DB dictionary, OpenAPI extractor, and E2E verification tables."""
from __future__ import annotations

import re
from pathlib import Path

TABLE_DESCRIPTIONS_VI: dict[str, str] = {
    "departments": "Danh mục 6 Khối phòng ban Tập đoàn ánh xạ 1-1 với đường dẫn Workspace giao diện và Tổ chức trên máy chủ Gitea.",
    "department_members": "Bảng trung gian gắn kết nhân sự vào từng Khối phòng ban kèm vai trò thành viên (HEAD, LEAD, MEMBER, AUDITOR, GUEST).",
    "users": "Lưu trữ định danh tài khoản nhân sự nội bộ, mã nhân viên, mật khẩu băm bcrypt, tài khoản Gitea, khóa OAuth2 và cấu hình TOTP 2FA.",
    "sessions": "Quản lý phiên đăng nhập theo thiết bị/IP, lưu mã băm SHA-256 của Refresh Token và mã chuỗi phiên family_id chống phát lại.",
    "personal_access_tokens": "Quản lý khóa truy cập cá nhân (PAT) đã băm phục vụ xác thực Git CLI và tích hợp tự động hóa của người dùng.",
    "notifications": "Lưu trữ thông báo cảnh báo thời gian thực theo người dùng và phòng ban (vi phạm SLA, nhắc tên PR, chờ phê duyệt, Onboarding).",
    "roles": "Danh mục 10 vai trò hệ thống mặc định và các vai trò tùy chỉnh phục vụ kiểm soát truy cập động RBAC.",
    "permissions": "Danh mục chuẩn hóa 38 mã quyền nguyên tử định dạng module:action kiểm soát điểm cuối API và giao diện.",
    "role_permissions": "Bảng ánh xạ nhiều - nhiều giữa vai trò (roles) và mã quyền (permissions), cho phép cập nhật nóng ma trận quyền.",
    "user_roles": "Bảng gán vai trò RBAC cho người dùng (hỗ trợ gắn phạm vi theo phòng ban cụ thể) kèm vết người cấp quyền.",
    "resource_acls": "Danh sách kiểm soát truy cập cấp bản ghi đa hình (PROJECT, DOCUMENT, FOLDER) theo 3 mức READ, WRITE, ADMIN chống IDOR.",
    "approval_workflows": "Định nghĩa quy trình phê duyệt mẫu áp dụng cho 4 loại thực thể: OFFER, DOCUMENT, VULN_EXCEPTION và DEPLOYMENT.",
    "approval_steps": "Định nghĩa chi tiết từng bước thứ tự trong quy trình phê duyệt (vai trò yêu cầu, mã phòng ban, yêu cầu QA Sign-off).",
    "approval_requests": "Lưu trữ tiến trình thực tế của từng yêu cầu phê duyệt đa hình đang chờ xử lý hoặc đã quyết định.",
    "approval_logs": "Nhật ký bất biến ghi lại từng thao tác trình ký, chấp thuận, từ chối hoặc hủy bỏ theo từng bước phê duyệt.",
    "files": "Bảng siêu dữ liệu tệp vật lý gốc thuộc dịch vụ lưu trữ hợp nhất trên MinIO S3 (StorageService).",
    "file_versions": "Lưu trữ lịch sử bất biến của từng phiên bản tệp trên MinIO S3 kèm đường dẫn s3_key và mã kiểm tra toàn vẹn SHA-256.",
    "audit_logs": "Nhật ký kiểm toán toàn cục ghi nhận tự động mọi truy vấn POST/PUT/PATCH/DELETE kèm ảnh chụp JSONB old_data và new_data.",
    "git_repositories": "Danh mục kho mã nguồn Git thuộc 6 Khối phòng ban đồng bộ trực tiếp với Gitea (ứng dụng, GitOps, luật bảo mật, QA, sổ tay).",
    "git_pull_requests": "Lưu trữ thông tin Pull Request đồng bộ từ Gitea kèm trạng thái đường ống CI, chốt chặn Security Gate và thống kê Diff.",
    "git_pr_reviews": "Lưu trữ nhận xét bình duyệt mã nguồn (APPROVED, CHANGES_REQUESTED, COMMENTED) gắn theo tệp và dòng lệnh trên PR.",
    "cicd_pipelines": "Lưu trữ lịch sử thực thi đường ống CI/CD (LINT_BUILD -> UNIT_TEST -> SECURITY_SCAN), đồ thị chặng và nhật ký dòng lệnh.",
    "security_gate_policies": "Định nghĩa chính sách chốt chặn an ninh CI/CD (ngưỡng lỗ hổng Critical/High tối đa chặn Merge PR và chặn Deploy Production).",
    "managed_systems": "Danh mục các hệ thống đích được quản lý theo mô hình GitOps, đối chiếu live_commit_sha và desired_commit_sha.",
    "system_deployments": "Lịch sử các đợt đồng bộ triển khai Production CD và hoàn tác 1-Click Rollback gắn khóa với ApprovalRequest và QaSignOff.",
    "release_trains": "Quản lý lịch trình các đợt phát hành phần mềm tập trung, nhánh đóng băng và phiên bản ứng viên (Candidate SHA).",
    "test_suite_runs": "Lưu trữ kết quả thực thi các bộ kiểm thử tự động (Playwright E2E, Integration, DAST), tỷ lệ đạt và độ phủ mã nguồn.",
    "qa_defects": "Quản lý danh sách lỗi hồi quy phát hiện trong kỳ kiểm thử phát hành, gắn kết trực tiếp tới Pull Request và Commit SHA.",
    "qa_sign_offs": "Biên bản nghiệm thu chất lượng bắt buộc của Khối QA-REL kèm danh sách kiểm tra trước khi mở khóa triển khai Production.",
    "job_requisitions": "Quản lý yêu cầu định biên tuyển dụng nhân sự theo phòng ban, vai trò mục tiêu, chỉ tiêu số lượng và khung ngân sách.",
    "ats_jobs": "Danh mục các tin đăng tuyển dụng mở trên phễu ATS được xuất bản từ định biên đã phê duyệt.",
    "ats_candidates": "Hồ sơ ứng viên trên bảng Kanban 7 giai đoạn, lưu trạng thái cấp quyền Gitea và liên kết tài khoản nhân viên sau Onboard.",
    "ats_interviews": "Lịch phỏng vấn chuyên môn của ứng viên và trạng thái đồng bộ sự kiện tự động với Google Calendar API.",
    "ats_scorecards": "Phiếu chấm điểm phỏng vấn định lượng thang 1-5 trên 4 tiêu chí kỹ thuật/văn hóa và khuyến nghị tuyển dụng.",
    "ats_offers": "Đề xuất chế độ lương thưởng dành cho ứng viên gắn kết trực tiếp với yêu cầu phê duyệt đa hình OFFER.",
    "vuln_projects": "Không gian dự án kiểm thử xâm nhập (Pentest) gắn với phòng ban, kho mã nguồn mục tiêu và thư mục báo cáo DMS.",
    "vuln_project_members": "Danh sách thành viên tham gia dự án Pentest đồng bộ tự động với quyền truy cập PROJECT ACL.",
    "vulnerabilities": "Hồ sơ chi tiết lỗ hổng bảo mật gắn với kho mã + Commit SHA + đường dẫn tệp, điểm số CVSS v3.1 và hạn khắc phục SLA.",
    "vulnerability_pocs": "Bảng đính kèm các tệp bằng chứng khai thác kỹ thuật (PoC) lưu trên MinIO vào bản ghi lỗ hổng.",
    "vulnerability_comments": "Luồng trao đổi kỹ thuật, ghi chú bản vá và kết quả kiểm thử lại trên từng lỗ hổng bảo mật.",
    "dms_folders": "Cây thư mục phân cấp của kho tài liệu tập đoàn sử dụng đường dẫn vật chất hóa (Materialized Path) và liên kết đồng bộ Git.",
    "dms_documents": "Siêu dữ liệu tài liệu tập đoàn (chính sách, sổ tay nhân sự đồng bộ Gitea, báo cáo Pentest, hồ sơ CV/NDA).",
    "dms_document_versions": "Lịch sử các phiên bản nghiệp vụ (v1.0, v2.0...) của tài liệu DMS kèm mã băm Commit Git, nội dung Markdown và cờ chính thức.",
}

ENUM_DESCRIPTIONS_VI: dict[str, str] = {
    "DepartmentMemberRole": "Vai trò chức danh của nhân sự bên trong một Khối phòng ban (HEAD, LEAD, MEMBER, AUDITOR, GUEST).",
    "NotificationType": "Phân loại nhóm sự kiện cảnh báo thời gian thực gửi tới người dùng.",
    "AccessLevel": "Ba bậc quyền truy cập tăng dần trên từng bản ghi tài nguyên (READ < WRITE < ADMIN).",
    "ApprovalEntityType": "Bốn loại thực thể nghiệp vụ được điều phối bởi Bộ máy Phê duyệt Đa hình (OFFER, DOCUMENT, VULN_EXCEPTION, DEPLOYMENT).",
    "ApprovalStatus": "Trạng thái tổng thể của một yêu cầu phê duyệt đa bước.",
    "ApprovalAction": "Hành động tác nghiệp của người dùng ghi nhận trong nhật ký phê duyệt.",
    "GitRepoKind": "Phân loại chức năng của kho mã nguồn Git trong tập đoàn (Ứng dụng, GitOps, Luật bảo mật, QA, Tài liệu).",
    "PullRequestStatus": "Trạng thái vòng đời của một Pull Request đồng bộ với Gitea.",
    "PrReviewState": "Kết quả đánh giá mã nguồn của người bình duyệt trên Pull Request.",
    "GateStatus": "Kết quả đánh giá chốt chặn an ninh tự động trên Pull Request.",
    "PipelineTrigger": "Loại sự kiện kích hoạt chạy đường ống tích hợp liên tục CI/CD.",
    "PipelineStatus": "Trạng thái chi tiết các chặng và kết quả thực thi của đường ống CI/CD.",
    "DeployEnvironment": "Phân loại môi trường hạ tầng đích (DEV, STAGING, UAT, PRODUCTION).",
    "SystemSyncStatus": "Trạng thái đồng bộ cấu hình thực tế của ManagedSystem so với kho Git chủ quản.",
    "SystemHealthStatus": "Trạng thái sức khỏe vận hành thời gian thực của hệ thống đích.",
    "DeploymentStatus": "Trạng thái tiến trình của một đợt triển khai đồng bộ hệ thống.",
    "ReleaseTrainStatus": "Trạng thái vòng đời của đoàn tàu phát hành phần mềm.",
    "TestSuiteType": "Phân loại bộ kiểm thử tự động thực thi trong quy trình QA.",
    "TestRunStatus": "Kết quả tổng kết của một lần chạy bộ kiểm thử tự động.",
    "QaDefectStatus": "Trạng thái xử lý và xác minh lỗi hồi quy trong kỳ phát hành.",
    "QaSignOffStatus": "Trạng thái hiệu lực của biên bản ký nghiệm thu phát hành QA.",
    "RequisitionStatus": "Trạng thái phê duyệt và lấp đầy của yêu cầu định biên nhân sự.",
    "EmploymentType": "Hình thức hợp đồng làm việc của nhân sự tuyển dụng.",
    "JobStatus": "Trạng thái mở/đóng của tin đăng tuyển dụng trên ATS.",
    "CandidateStage": "Các cột giai đoạn trên bảng kéo thả Kanban tuyển dụng ứng viên.",
    "InterviewStatus": "Trạng thái tiến hành buổi phỏng vấn ứng viên.",
    "CalendarSyncStatus": "Trạng thái đồng bộ sự kiện phỏng vấn với Google Calendar API.",
    "HireRecommendation": "Mức khuyến nghị tuyển dụng trên phiếu chấm điểm Scorecard.",
    "OfferStatus": "Trạng thái phê duyệt và phản hồi của thư đề nghị lương thưởng.",
    "VulnProjectStatus": "Trạng thái triển khai của dự án đánh giá kiểm thử xâm nhập.",
    "VulnProjectRole": "Vai trò chuyên môn của thành viên trong dự án Pentest.",
    "VulnSeverity": "Năm mức độ nghiêm trọng chuẩn hóa theo thang điểm CVSS v3.1.",
    "VulnStatus": "Trạng thái vòng đời khắc phục hoặc chấp nhận rủi ro của lỗ hổng.",
    "DocumentCategory": "Nhóm phân loại hồ sơ và tài liệu chính thức trong Corporate DMS.",
    "DocumentStatus": "Trạng thái biên tập, chờ duyệt và xuất bản của tài liệu DMS.",
}

EXACT_COLUMN_DESC_VI: dict[str, str] = {
    "id": "Định danh khóa chính duy nhất toàn cục sinh tự động theo chuẩn UUIDv4.",
    "created_at": "Dấu thời gian khởi tạo bản ghi trên máy chủ cơ sở dữ liệu.",
    "updated_at": "Dấu thời gian cập nhật bản ghi gần nhất do Prisma tự động đồng bộ.",
    "deleted_at": "Dấu thời gian xóa mềm; giá trị NULL biểu thị bản ghi đang hoạt động hợp lệ.",
    "email": "Địa chỉ thư điện tử định danh duy nhất của người dùng hoặc ứng viên.",
    "employee_code": "Mã số nhân viên chuẩn hóa cấp tự động khi hoàn tất Onboarding (ví dụ: EMP-2026-XXXXXX).",
    "password_hash": "Chuỗi băm mật khẩu thuật toán bcrypt (cost = 10).",
    "full_name": "Họ và tên đầy đủ hiển thị trên giao diện và báo cáo.",
    "avatar_url": "Đường dẫn ảnh đại diện của tài khoản người dùng.",
    "department": "Tên hiển thị của phòng ban chuyên môn trực thuộc.",
    "primary_department_id": "Khóa ngoại trỏ tới Khối phòng ban chính của nhân sự trong bảng departments.",
    "department_id": "Khóa ngoại tham chiếu tới Khối phòng ban sở hữu bản ghi trong bảng departments.",
    "department_code": "Mã định danh viết tắt của Khối phòng ban yêu cầu tại bước phê duyệt.",
    "default_department_code": "Mã Khối phòng ban mặc định gắn với vai trò hệ thống.",
    "workspace_path": "Đường dẫn định tuyến không gian làm việc trên giao diện Web (ví dụ: /ws/people).",
    "gitea_org_name": "Tên định danh Tổ chức tương ứng của phòng ban trên máy chủ Gitea.",
    "gitea_org_id": "Mã số định danh nội bộ của Tổ chức trên cơ sở dữ liệu Gitea.",
    "gitea_username": "Tên tài khoản người dùng được cấp phát tương ứng trên máy chủ Gitea.",
    "gitea_user_id": "Mã số định danh người dùng trên máy chủ Gitea.",
    "gitea_token_id": "Mã định danh khóa truy cập tương ứng trên máy chủ Gitea.",
    "gitea_repo_id": "Mã định danh kho mã nguồn trên máy chủ Gitea.",
    "gitea_pr_number": "Số thứ tự Pull Request hiển thị trong kho mã Gitea (ví dụ: #1).",
    "gitea_pr_id": "Mã định danh nội bộ của Pull Request trên Gitea.",
    "gitea_access_granted": "Cờ xác nhận ứng viên đã được cấp tài khoản Gitea và gán quyền vào Tổ chức phòng ban.",
    "head_user_id": "Khóa ngoại tham chiếu tới tài khoản Trưởng khối phụ trách phòng ban.",
    "member_role": "Vai trò thành viên trong phòng ban (HEAD, LEAD, MEMBER, AUDITOR, GUEST).",
    "is_primary": "Cờ đánh dấu đây là phòng ban công tác chính của nhân sự.",
    "joined_at": "Thời điểm nhân sự chính thức gia nhập Khối phòng ban.",
    "job_title": "Chức danh công việc chuyên môn của nhân sự.",
    "is_active": "Cờ trạng thái đang kích hoạt hoạt động của bản ghi.",
    "email_verified": "Cờ xác nhận địa chỉ thư điện tử đã được xác minh.",
    "google_id": "Định danh liên kết tài khoản Google OAuth2.",
    "github_id": "Định danh liên kết tài khoản GitHub OAuth2.",
    "totp_secret": "Khóa bí mật Base32 phục vụ sinh mã TOTP 2FA (được che trong Audit Log).",
    "totp_enabled": "Cờ xác nhận tài khoản đã bật bắt buộc xác thực hai yếu tố 2FA.",
    "totp_backup_codes": "Mảng JSONB lưu các mã khôi phục dự phòng 2FA dùng một lần.",
    "last_login_at": "Thời điểm đăng nhập thành công gần nhất của người dùng.",
    "user_id": "Khóa ngoại tham chiếu tới tài khoản người dùng trong bảng users.",
    "refresh_token_hash": "Giá trị băm SHA-256 của Refresh Token dùng đối chiếu khi xoay vòng phiên.",
    "family_id": "Mã định danh chuỗi phiên phục vụ phát hiện hành vi tái sử dụng Refresh Token cũ.",
    "user_agent": "Thông tin trình duyệt và hệ điều hành của thiết bị gửi yêu cầu.",
    "device_name": "Tên nhận diện thiết bị đăng nhập phục vụ quản lý phiên từ xa.",
    "ip_address": "Địa chỉ IP nguồn của máy trạm thực hiện đăng nhập hoặc thao tác API.",
    "expires_at": "Thời điểm hết hạn hiệu lực của phiên, khóa PAT, quyền ACL hoặc đề xuất lương.",
    "last_used_at": "Thời điểm sử dụng gần nhất của phiên đăng nhập hoặc khóa truy cập cá nhân.",
    "revoked_at": "Thời điểm thu hồi hiệu lực của phiên đăng nhập hoặc khóa PAT.",
    "revoked_reason": "Lý do thu hồi phiên làm việc (USER_LOGOUT, USER_REVOKED, TOKEN_REUSE_DETECTED).",
    "token_prefix": "Tiền tố hiển thị nhận diện nhanh khóa truy cập cá nhân PAT.",
    "token_hash": "Mã băm bảo mật một chiều của khóa truy cập cá nhân PAT.",
    "scopes": "Mảng danh sách phạm vi quyền hạn cấp cho khóa PAT.",
    "type": "Phân loại nhóm thông báo cảnh báo hệ thống.",
    "message": "Nội dung thông điệp chi tiết của thông báo cảnh báo.",
    "link_url": "Đường dẫn điều hướng sâu trên giao diện khi nhấp vào thông báo.",
    "is_read": "Cờ đánh dấu người dùng đã đọc thông báo cảnh báo.",
    "read_at": "Thời điểm người dùng đánh dấu đã đọc thông báo.",
    "name": "Tên định danh kỹ thuật hoặc tên hiển thị chuẩn của thực thể.",
    "display_name": "Tên hiển thị thân thiện trên giao diện của vai trò RBAC.",
    "description": "Mô tả chi tiết mục đích và phạm vi nghiệp vụ của bản ghi.",
    "is_system": "Cờ bảo vệ bản ghi cốt lõi của hệ thống không cho phép xóa trái phép.",
    "is_privileged": "Cờ đánh dấu vai trò đặc quyền cao yêu cầu kiểm soát bảo mật nghiêm ngặt.",
    "code": "Mã định danh nghiệp vụ duy nhất có cấu trúc (ví dụ: REQ-2026-SEC-01, DOC-POL-2026-001).",
    "module": "Tên phân hệ chức năng sở hữu mã quyền hoặc tệp lưu trữ.",
    "action": "Tên hành động nghiệp vụ hoặc thao tác quyết định được thực thi.",
    "role_id": "Khóa ngoại tham chiếu tới vai trò trong bảng roles.",
    "permission_id": "Khóa ngoại tham chiếu tới mã quyền nguyên tử trong bảng permissions.",
    "assigned_by_id": "Khóa ngoại tham chiếu tới người quản trị thực hiện gán vai trò.",
    "resource_type": "Loại tài nguyên áp dụng kiểm soát ACL (PROJECT, DOCUMENT, FOLDER).",
    "resource_id": "Định danh UUID của bản ghi tài nguyên đích cần kiểm tra ACL.",
    "access_level": "Mức độ quyền truy cập cấp trên tài nguyên (READ, WRITE, ADMIN).",
    "granted_by_id": "Khóa ngoại tham chiếu tới người dùng đã cấp quyền ACL.",
    "entity_type": "Loại thực thể nghiệp vụ liên kết đa hình trong Approval Engine, Storage hoặc Audit.",
    "entity_id": "Định danh UUID của thực thể nghiệp vụ đích được liên kết.",
    "steps": "Cấu trúc JSONB định nghĩa danh sách các bước tuần tự của quy trình phê duyệt.",
    "workflow_id": "Khóa ngoại tham chiếu tới quy trình mẫu trong bảng approval_workflows.",
    "step_order": "Số thứ tự thực hiện của bước bên trong quy trình phê duyệt.",
    "required_role": "Tên vai trò RBAC bắt buộc để có thẩm quyền duyệt bước hiện tại.",
    "approver_user_id": "Khóa ngoại chỉ định đích danh người duyệt cụ thể cho bước (nếu có).",
    "require_qa_sign_off": "Cờ bắt buộc phải có biên bản QA Sign-off hợp lệ trước khi duyệt bước.",
    "min_approvals": "Số lượng chữ ký chấp thuận tối thiểu cần đạt tại bước phê duyệt.",
    "title": "Tiêu đề chính của bản ghi nghiệp vụ.",
    "summary": "Bản tóm tắt ngữ cảnh hiển thị trên danh sách hộp thư phê duyệt.",
    "current_step": "Bước phê duyệt hiện hành đang chờ xử lý.",
    "total_steps": "Tổng số bước phê duyệt của quy trình.",
    "status": "Trạng thái vòng đời hiện tại của bản ghi.",
    "requester_id": "Khóa ngoại tham chiếu tới người khởi tạo yêu cầu phê duyệt.",
    "context": "Dữ liệu ngữ cảnh JSONB kèm theo yêu cầu phê duyệt phục vụ xử lý tự động sau duyệt.",
    "decided_at": "Thời điểm yêu cầu phê duyệt hoàn tất quyết định cuối cùng.",
    "request_id": "Khóa ngoại tham chiếu tới yêu cầu phê duyệt trong bảng approval_requests.",
    "step": "Số thứ tự bước tại thời điểm ghi nhận hành động phê duyệt.",
    "actor_id": "Khóa ngoại tham chiếu tới tài khoản thực hiện hành động.",
    "comment": "Nội dung nhận xét hoặc lý do quyết định phê duyệt/từ chối.",
    "original_name": "Tên tệp tin gốc khi tải lên từ máy khách.",
    "mime_type": "Kiểu định dạng nội dung chuẩn MIME của tệp lưu trữ.",
    "bucket": "Tên bucket lưu trữ đối tượng trên máy chủ MinIO S3.",
    "current_version": "Số hiệu phiên bản mới nhất hiện hành của tệp tin.",
    "size_bytes": "Dung lượng tệp vật lý tính theo đơn vị byte.",
    "uploaded_by": "Khóa ngoại tham chiếu tới người dùng tải tệp lên MinIO.",
    "uploaded_by_id": "Khóa ngoại tham chiếu tới người dùng tải lên phiên bản tài liệu hoặc PoC.",
    "file_id": "Khóa ngoại tham chiếu tới bản ghi tệp gốc trong bảng files.",
    "file_version_id": "Khóa ngoại tham chiếu tới phiên bản tệp cụ thể trong bảng file_versions.",
    "version_number": "Số thứ tự phiên bản nguyên dương tăng dần (1, 2, 3...).",
    "version_label": "Nhãn phiên bản chuẩn hóa hiển thị cho người dùng (v1.0, v2.0...).",
    "s3_key": "Đường dẫn khóa đối tượng duy nhất lưu bên trong bucket MinIO S3.",
    "checksum": "Giá trị kiểm tra toàn vẹn dữ liệu của phiên bản tệp.",
    "sha256": "Mã băm mật mã SHA-256 xác thực tính bất biến của nội dung tệp.",
    "change_note": "Ghi chú tóm tắt thay đổi của phiên bản tệp vật lý.",
    "is_uploaded": "Cờ xác nhận quá trình truyền tải luồng dữ liệu lên MinIO đã hoàn tất.",
    "method": "Phương thức HTTP của yêu cầu biến đổi dữ liệu được kiểm toán.",
    "path": "Đường dẫn URL API hoặc đường dẫn phân cấp vật chất hóa của thư mục DMS.",
    "status_code": "Mã phản hồi HTTP trả về từ máy chủ API.",
    "old_data": "Ảnh chụp dữ liệu JSONB của thực thể trước khi cập nhật hoặc xóa mềm.",
    "new_data": "Ảnh chụp dữ liệu JSONB của thực thể sau khi tạo mới hoặc cập nhật.",
    "org_name": "Tên Tổ chức Gitea sở hữu kho mã nguồn.",
    "full_name_repo": "Tên đầy đủ định dạng org/repo của kho mã nguồn.",
    "slug": "Chuỗi định danh chuẩn hóa thân thiện URL của phòng ban, kho mã hoặc thư mục.",
    "repo_kind": "Phân loại vai trò của kho mã Git (APPLICATION, INFRA_GITOPS, SECURITY_RULES, QA_AUTOMATION, CORP_DOCS).",
    "primary_language": "Ngôn ngữ lập trình chính của kho mã nguồn.",
    "language_stats": "Thống kê tỷ lệ phần trăm các ngôn ngữ trong kho mã dạng JSONB.",
    "default_branch": "Tên nhánh mặc định của kho mã nguồn (thường là main).",
    "visibility": "Chế độ hiển thị truy cập của kho mã nguồn (private / public).",
    "clone_http_url": "Đường dẫn sao chép kho mã nguồn qua giao thức HTTP.",
    "clone_ssh_url": "Đường dẫn sao chép kho mã nguồn qua giao thức SSH.",
    "web_url": "Đường dẫn xem trực tiếp kho mã nguồn trên giao diện Gitea.",
    "latest_commit_sha": "Mã băm SHA-1/SHA-256 của bản ghi Commit mới nhất trên nhánh mặc định.",
    "latest_commit_msg": "Thông điệp tóm tắt của bản ghi Commit mới nhất.",
    "latest_build_status": "Trạng thái kết quả chạy đường ống CI gần nhất của kho mã.",
    "is_archived": "Cờ đánh dấu kho mã nguồn đã đóng băng lưu trữ.",
    "webhook_id": "Mã định danh cấu hình Webhook đã đăng ký trên máy chủ Gitea.",
    "webhook_secret": "Khóa bí mật dùng đối chiếu chữ ký HMAC-SHA256 cho sự kiện Webhook.",
    "created_by_id": "Khóa ngoại tham chiếu tới tài khoản khởi tạo bản ghi.",
    "repo_id": "Khóa ngoại tham chiếu tới kho mã nguồn trong bảng git_repositories.",
    "source_branch": "Nhánh nguồn chứa thay đổi đề xuất hợp nhất trên Pull Request.",
    "target_branch": "Nhánh đích nhận hợp nhất hoặc nhánh theo dõi đồng bộ của hệ thống.",
    "head_commit_sha": "Mã băm Commit đầu nhánh nguồn của Pull Request.",
    "base_commit_sha": "Mã băm Commit cơ sở trên nhánh đích của Pull Request.",
    "security_gate_status": "Trạng thái kiểm tra chốt chặn bảo mật trên Pull Request (PENDING, PASSED, BLOCKED).",
    "ci_status": "Trạng thái thực thi đường ống CI gắn với Pull Request.",
    "approvals_count": "Số lượt bình duyệt chấp thuận (APPROVED) đã nhận trên Pull Request.",
    "is_mergeable": "Cờ xác nhận Pull Request không xung đột và đủ điều kiện hợp nhất.",
    "diff_stats": "Thống kê số tệp thay đổi, dòng thêm mới và dòng xóa dạng JSONB.",
    "author_id": "Khóa ngoại tham chiếu tới tác giả tạo Pull Request hoặc bình luận.",
    "merged_by_id": "Khóa ngoại tham chiếu tới người thực hiện hợp nhất Pull Request.",
    "merged_at": "Thời điểm Pull Request được hợp nhất thành công vào nhánh đích.",
    "closed_at": "Thời điểm đóng Pull Request hoặc đóng tin tuyển dụng.",
    "pull_request_id": "Khóa ngoại tham chiếu tới Pull Request trong bảng git_pull_requests.",
    "reviewer_id": "Khóa ngoại tham chiếu tới người bình duyệt mã nguồn hoặc chấm điểm phỏng vấn.",
    "state": "Trạng thái đánh giá bình duyệt trên Pull Request.",
    "body": "Nội dung văn bản chi tiết của nhận xét bình duyệt mã nguồn.",
    "commit_sha": "Mã băm định danh phiên bản Commit Git gắn liền với bản ghi.",
    "file_path": "Đường dẫn tệp mã nguồn cụ thể phát sinh nhận xét hoặc lỗ hổng bảo mật.",
    "line_number": "Số thứ tự dòng mã nguồn gắn nhận xét bình duyệt.",
    "trigger_event": "Sự kiện kích hoạt đường ống CI/CD (PUSH, PULL_REQUEST, MANUAL, ROLLBACK, SCHEDULE).",
    "branch": "Tên nhánh Git được sử dụng để thực thi đường ống CI/CD.",
    "commit_message": "Nội dung thông điệp của bản ghi Commit được kiểm tra trên CI/CD.",
    "stages": "Mảng JSONB lưu trạng thái và thời lượng của từng chặng trong đường ống CI/CD.",
    "logs_text": "Toàn bộ nội dung nhật ký đầu ra dòng lệnh (Terminal Logs) của lần chạy CI/CD.",
    "artifact_file_id": "Khóa ngoại trỏ tới tệp gói sản phẩm sinh ra từ đường ống CI lưu trên MinIO.",
    "security_findings_count": "Số lượng phát hiện cảnh báo bảo mật ghi nhận trong chặng SECURITY_SCAN.",
    "duration_seconds": "Tổng thời gian thực thi hoàn tất đường ống CI/CD tính bằng giây.",
    "triggered_by_id": "Khóa ngoại tham chiếu tới người dùng kích hoạt đường ống CI hoặc bộ kiểm thử.",
    "started_at": "Thời điểm bắt đầu thực thi tác vụ.",
    "finished_at": "Thời điểm kết thúc thực thi đường ống CI/CD.",
    "rule_repo_id": "Khóa ngoại trỏ tới kho Git chứa tập luật quét bảo mật Semgrep SAST.",
    "max_critical_vulns": "Số lượng lỗ hổng mức CRITICAL tối đa cho phép trước khi chặn cổng bảo mật.",
    "max_high_vulns": "Số lượng lỗ hổng mức HIGH tối đa cho phép theo chính sách cổng bảo mật.",
    "block_pr_merge": "Cờ bật chế độ tự động khóa nút Merge Pull Request khi vi phạm ngưỡng lỗ hổng.",
    "block_prod_deploy": "Cờ bật chế độ chặn đồng bộ Production CD khi còn lỗ hổng vượt ngưỡng.",
    "require_sast_pass": "Cờ bắt buộc chặng quét tĩnh SAST phải vượt qua hoàn toàn.",
    "governing_repo_id": "Khóa ngoại trỏ tới kho mã nguồn ứng dụng chủ quản của hệ thống đích.",
    "gitops_repo_id": "Khóa ngoại trỏ tới kho cấu hình khai báo GitOps của hệ thống đích.",
    "environment": "Môi trường vận hành mục tiêu (DEV, STAGING, UAT, PRODUCTION).",
    "desired_commit_sha": "Mã băm Commit mong muốn mới nhất trên nhánh cấu hình Git.",
    "live_commit_sha": "Mã băm Commit thực tế đang vận hành trên môi trường đích.",
    "sync_status": "Trạng thái đồng bộ GitOps hiện tại (SYNCED, OUT_OF_SYNC, SYNCING, DEGRADED, ROLLING_BACK).",
    "health_status": "Trạng thái sức khỏe dịch vụ của hệ thống đích (HEALTHY, WARNING, CRITICAL, OFFLINE).",
    "endpoint_url": "Địa chỉ URL truy cập thực tế của hệ thống được quản lý.",
    "owner_id": "Khóa ngoại tham chiếu tới người chịu trách nhiệm sở hữu hệ thống hoặc tài liệu.",
    "last_synced_at": "Thời điểm hệ thống đích được đồng bộ cấu hình thành công gần nhất.",
    "resource_metrics": "Chỉ số tiêu thụ tài nguyên CPU/RAM/Replicas của hệ thống lưu dạng JSONB.",
    "system_id": "Khóa ngoại tham chiếu tới hệ thống đích trong bảng managed_systems.",
    "pipeline_id": "Khóa ngoại liên kết tới lần chạy đường ống CI/CD trong bảng cicd_pipelines.",
    "release_train_id": "Khóa ngoại liên kết tới đợt phát hành trong bảng release_trains.",
    "qa_sign_off_id": "Khóa ngoại liên kết tới biên bản ký nghiệm thu QA trong bảng qa_sign_offs.",
    "approval_request_id": "Khóa ngoại liên kết tới yêu cầu phê duyệt đa hình trong bảng approval_requests.",
    "version_tag": "Nhãn phiên bản phát hành phần mềm (ví dụ: v2.4.1).",
    "previous_commit_sha": "Mã băm Commit phiên bản liền trước dùng để khôi phục nhanh khi Rollback.",
    "is_rollback": "Cờ đánh dấu đợt triển khai này là thao tác khôi phục phiên bản (1-Click Rollback).",
    "rollback_of_id": "Khóa tham chiếu tới mã đợt triển khai gốc bị hoàn tác.",
    "notes": "Ghi chú vận hành hoặc hướng dẫn kiểm tra bổ sung.",
    "deployed_by_id": "Khóa ngoại tham chiếu tới kỹ sư SRE thực thi triển khai hoặc Rollback.",
    "deployed_at": "Thời điểm hoàn tất đồng bộ phiên bản lên môi trường đích.",
    "target_system_id": "Khóa ngoại trỏ tới hệ thống Production mục tiêu của đợt phát hành hoặc QA Sign-off.",
    "release_branch": "Tên nhánh phát hành đóng băng phục vụ kiểm thử nghiệm thu.",
    "candidate_commit_sha": "Mã băm Commit ứng viên được chốt để kiểm thử và nghiệm thu phát hành.",
    "freeze_at": "Thời điểm bắt đầu đóng băng nhánh phát hành (Code Freeze).",
    "planned_release_at": "Thời điểm dự kiến phát hành chính thức lên Production.",
    "released_at": "Thời điểm hoàn tất phát hành thực tế.",
    "manager_id": "Khóa ngoại tham chiếu tới người quản lý điều phối đợt phát hành Release Train.",
    "suite_name": "Tên bộ kịch bản kiểm thử tự động được thực thi.",
    "suite_type": "Loại hình kiểm thử tự động (UNIT, INTEGRATION, E2E_PLAYWRIGHT, SECURITY_DAST, PERFORMANCE).",
    "total_tests": "Tổng số ca kiểm thử tự động trong lần chạy.",
    "passed_tests": "Số lượng ca kiểm thử vượt qua thành công.",
    "failed_tests": "Số lượng ca kiểm thử thất bại.",
    "skipped_tests": "Số lượng ca kiểm thử được bỏ qua có chủ đích.",
    "coverage_percent": "Tỷ lệ phần trăm độ phủ mã nguồn đạt được.",
    "duration_ms": "Thời gian thực thi bộ kiểm thử tính bằng mili-giây.",
    "report_file_id": "Khóa ngoại trỏ tới tệp báo cáo kết quả kiểm thử chi tiết trên MinIO.",
    "executed_at": "Thời điểm chạy bộ kiểm thử tự động.",
    "test_suite_run_id": "Khóa ngoại tham chiếu tới lần chạy kiểm thử phát hiện ra lỗi hồi quy.",
    "steps_to_reproduce": "Hướng dẫn chi tiết các bước tái hiện lỗi hồi quy.",
    "severity": "Mức độ nghiêm trọng của lỗi hồi quy hoặc lỗ hổng an ninh.",
    "is_blocker": "Cờ đánh dấu lỗi nghiêm trọng bắt buộc chặn phát hành (Release Blocker).",
    "evidence_file_id": "Khóa ngoại trỏ tới tệp ảnh/video bằng chứng lỗi hồi quy trên MinIO.",
    "reporter_id": "Khóa ngoại tham chiếu tới kỹ sư QA ghi nhận lỗi hồi quy.",
    "assignee_id": "Khóa ngoại tham chiếu tới lập trình viên được giao sửa lỗi hồi quy.",
    "resolved_at": "Thời điểm lỗi hồi quy hoặc lỗ hổng bảo mật được xác nhận khắc phục xong.",
    "checklist_items": "Danh sách JSONB các hạng mục kiểm tra bắt buộc và trạng thái tích chọn của QA.",
    "all_checks_passed": "Cờ xác nhận 100% hạng mục trong danh sách nghiệm thu QA đều đã đạt.",
    "decision_notes": "Ghi chú kết luận nghiệm thu của Trưởng khối QA.",
    "signed_off_by_id": "Khóa ngoại tham chiếu tới Trưởng khối QA ký xác nhận nghiệm thu.",
    "signed_off_at": "Thời điểm ký xác nhận hoàn tất QA Sign-off.",
    "target_role_id": "Khóa ngoại trỏ tới vai trò RBAC dự kiến cho vị trí định biên nhân sự.",
    "requested_by_id": "Khóa ngoại tham chiếu tới người đề xuất yêu cầu định biên tuyển dụng.",
    "approved_by_id": "Khóa ngoại tham chiếu tới cấp thẩm quyền phê duyệt định biên tuyển dụng.",
    "employment_type": "Hình thức làm việc (FULL_TIME, PART_TIME, CONTRACT, INTERNSHIP).",
    "headcount": "Chỉ tiêu số lượng nhân sự cần tuyển dụng.",
    "filled_count": "Số lượng nhân sự thực tế đã tiếp nhận thành công trên định biên này.",
    "budget_min": "Ngân sách lương tối thiểu hàng năm được duyệt cho định biên.",
    "budget_max": "Ngân sách lương tối đa hàng năm được duyệt cho định biên.",
    "currency": "Đơn vị tiền tệ áp dụng cho khung ngân sách và đề nghị lương.",
    "priority": "Mức độ ưu tiên tuyển dụng của yêu cầu định biên.",
    "justification": "Giải trình nhu cầu nghiệp vụ xin bổ sung định biên nhân sự.",
    "target_start_date": "Ngày dự kiến nhân sự mới bắt đầu nhận việc theo kế hoạch.",
    "requisition_id": "Khóa ngoại liên kết tin tuyển dụng hoặc ứng viên về yêu cầu định biên gốc.",
    "location": "Địa điểm làm việc hoặc hình thức họp phỏng vấn.",
    "requirements": "Yêu cầu năng lực kỹ thuật và kinh nghiệm của vị trí tuyển dụng.",
    "salary_min": "Mức lương sàn công bố của tin tuyển dụng.",
    "salary_max": "Mức lương trần công bố của tin tuyển dụng.",
    "hiring_manager_id": "Khóa ngoại tham chiếu tới quản lý chuyên môn phụ trách vị trí tuyển dụng.",
    "published_at": "Thời điểm đăng tải tin tuyển dụng hoặc phát hành chính thức tài liệu DMS.",
    "job_id": "Khóa ngoại tham chiếu tới tin tuyển dụng trong bảng ats_jobs.",
    "target_department_id": "Khóa ngoại trỏ tới Khối phòng ban đích sẽ tiếp nhận ứng viên khi Onboard.",
    "first_name": "Tên gọi của ứng viên dự tuyển.",
    "last_name": "Họ và tên đệm của ứng viên dự tuyển.",
    "phone": "Số điện thoại liên lạc của ứng viên.",
    "linkedin_url": "Đường dẫn hồ sơ LinkedIn của ứng viên.",
    "portfolio_url": "Đường dẫn trang dự án hoặc GitHub cá nhân của ứng viên.",
    "source": "Nguồn kênh tuyển dụng tiếp nhận hồ sơ ứng viên.",
    "stage": "Cột giai đoạn hiện tại của ứng viên trên bảng Kanban 7 bước.",
    "stage_order": "Thứ tự sắp xếp thẻ ứng viên bên trong cột Kanban.",
    "resume_file_id": "Khóa ngoại trỏ tới tệp CV của ứng viên trên MinIO.",
    "nda_file_id": "Khóa ngoại trỏ tới tệp cam kết bảo mật NDA & Offer đã ký trên MinIO.",
    "assigned_recruiter_id": "Khóa ngoại tham chiếu tới chuyên viên tuyển dụng phụ trách ứng viên.",
    "onboarded_user_id": "Khóa ngoại duy nhất trỏ tới tài khoản User nội bộ sinh ra sau khi Onboard.",
    "onboarded_at": "Thời điểm hoàn tất giao dịch Atomic Onboarding cho ứng viên.",
    "candidate_id": "Khóa ngoại tham chiếu tới hồ sơ ứng viên trong bảng ats_candidates.",
    "interviewer_id": "Khóa ngoại tham chiếu tới người thực hiện phỏng vấn ứng viên.",
    "round": "Số thứ tự vòng phỏng vấn chuyên môn.",
    "scheduled_start": "Thời gian bắt đầu lịch phỏng vấn.",
    "scheduled_end": "Thời gian kết thúc lịch phỏng vấn.",
    "timezone": "Múi giờ chuẩn của lịch phỏng vấn.",
    "meeting_url": "Đường dẫn phòng họp trực tuyến đồng bộ từ lịch phỏng vấn.",
    "google_event_id": "Mã sự kiện trả về từ Google Calendar API.",
    "calendar_sync_status": "Trạng thái đồng bộ lịch biểu phỏng vấn (PENDING, SYNCED, MOCK_SYNCED, FAILED).",
    "calendar_sync_meta": "Siêu dữ liệu JSONB ghi nhận chi tiết kết quả đồng bộ lịch.",
    "interview_id": "Khóa ngoại tham chiếu tới buổi phỏng vấn trong bảng ats_interviews.",
    "technical_score": "Điểm đánh giá kỹ năng chuyên môn kỹ thuật thang [1..5].",
    "communication_score": "Điểm đánh giá kỹ năng giao tiếp trình bày thang [1..5].",
    "problem_solving_score": "Điểm đánh giá tư duy giải quyết vấn đề thang [1..5].",
    "culture_fit_score": "Điểm đánh giá mức độ phù hợp văn hóa tổ chức thang [1..5].",
    "overall_score": "Điểm trung bình cộng tổng kết của 4 tiêu chí trên Scorecard.",
    "recommendation": "Khuyến nghị quyết định tuyển dụng của người phỏng vấn.",
    "strengths": "Ghi nhận các điểm mạnh nổi bật của ứng viên.",
    "concerns": "Ghi nhận các điểm cần lưu ý hoặc hạn chế của ứng viên.",
    "feedback": "Nhận xét tổng hợp sau buổi phỏng vấn.",
    "submitted_at": "Thời điểm hoàn tất gửi phiếu điểm Scorecard.",
    "offered_role_id": "Khóa ngoại trỏ tới vai trò RBAC dự kiến cấp cho ứng viên trong Offer.",
    "base_salary": "Mức lương cơ bản hàng năm trong thư đề nghị nhận việc.",
    "signing_bonus": "Khoản thưởng gia nhập một lần đi kèm đề nghị nhận việc.",
    "equity": "Quyền chọn cổ phần nhân viên đi kèm đề nghị lương.",
    "start_date": "Ngày bắt đầu làm việc hoặc ngày khởi động dự án Pentest.",
    "end_date": "Ngày kết thúc dự kiến của dự án Pentest.",
    "terms": "Các điều khoản đãi ngộ và cam kết bảo mật chi tiết.",
    "offer_letter_file_id": "Khóa ngoại trỏ tới tệp thư mời nhận việc lưu trữ trên MinIO.",
    "sent_at": "Thời điểm gửi chính thức thư đề nghị nhận việc cho ứng viên.",
    "responded_at": "Thời điểm ghi nhận phản hồi đối với thư đề nghị nhận việc.",
    "client_name": "Tên đơn vị khách hàng hoặc Khối nội bộ sở hữu tài sản kiểm thử.",
    "scope_assets": "Danh sách JSONB các mục tiêu tài sản nằm trong phạm vi Pentest.",
    "lead_id": "Khóa ngoại tham chiếu tới Trưởng nhóm phụ trách dự án Pentest.",
    "dms_folder_id": "Khóa ngoại trỏ tới thư mục DMS lưu trữ báo cáo của dự án Pentest.",
    "project_id": "Khóa ngoại tham chiếu tới dự án Pentest trong bảng vuln_projects.",
    "project_role": "Vai trò thành viên trong dự án Pentest (LEAD, PENTESTER, DEVELOPER, VIEWER).",
    "added_by_id": "Khóa ngoại tham chiếu tới người quản lý thêm thành viên vào dự án.",
    "impact": "Mô tả mức độ ảnh hưởng nếu lỗ hổng bảo mật bị khai thác.",
    "remediation": "Hướng dẫn giải pháp kỹ thuật khắc phục lỗ hổng bảo mật.",
    "references": "Tài liệu tham chiếu chuẩn quốc tế (OWASP, CWE, CVE).",
    "affected_asset": "Thành phần hệ thống hoặc điểm cuối API cụ thể bị ảnh hưởng.",
    "cwe_id": "Mã định danh điểm yếu phần mềm theo phân loại MITRE CWE.",
    "owasp_category": "Phân nhóm rủi ro theo danh mục OWASP Top 10.",
    "cvss_vector": "Chuỗi vector định lượng chuẩn CVSS v3.1.",
    "cvss_score": "Điểm cơ sở CVSS v3.1 thang 0.0 - 10.0.",
    "sla_deadline": "Hạn chót cam kết phải hoàn tất khắc phục lỗ hổng theo SLA.",
    "reported_by_id": "Khóa ngoại tham chiếu tới chuyên viên phát hiện và báo cáo lỗ hổng.",
    "assigned_to_id": "Khóa ngoại tham chiếu tới kỹ sư được phân công vá lỗ hổng.",
    "verified_by_id": "Khóa ngoại tham chiếu tới chuyên gia xác nhận đóng lỗ hổng sau Retest.",
    "risk_justification": "Giải trình nghiệp vụ và kiểm soát bù trừ khi xin ngoại lệ rủi ro.",
    "vulnerability_id": "Khóa ngoại tham chiếu tới bản ghi lỗ hổng trong bảng vulnerabilities.",
    "caption": "Chú thích mô tả ngắn cho tệp bằng chứng khai thác PoC.",
    "content": "Nội dung văn bản bình luận trao đổi kỹ thuật.",
    "is_internal": "Cờ đánh dấu bình luận chỉ hiển thị nội bộ đội ngũ bảo mật.",
    "parent_id": "Khóa ngoại tự tham chiếu tới thư mục cha trong cây thư mục DMS.",
    "synced_repo_id": "Khóa ngoại trỏ tới kho mã Gitea nguồn đồng bộ tài liệu/thư mục.",
    "synced_branch": "Nhánh Git nguồn dùng để đồng bộ tài liệu vào thư mục DMS.",
    "synced_file_path": "Đường dẫn tệp Markdown nguồn bên trong kho Gitea được đồng bộ.",
    "synced_commit_sha": "Mã băm Commit Gitea gần nhất đã được đồng bộ vào tài liệu DMS.",
    "folder_id": "Khóa ngoại tham chiếu tới thư mục chứa tài liệu trong bảng dms_folders.",
    "category": "Danh mục phân loại hồ sơ tài liệu tập đoàn.",
    "current_version_label": "Nhãn phiên bản hiện hành của tài liệu DMS.",
    "current_file_id": "Khóa ngoại trỏ tới tệp vật lý hiện hành trên bảng files.",
    "tags": "Mảng từ khóa gắn nhãn phục vụ tra cứu nhanh tài liệu.",
    "vuln_project_id": "Khóa ngoại liên kết báo cáo đánh giá về dự án Pentest nguồn.",
    "document_id": "Khóa ngoại tham chiếu tới tài liệu gốc trong bảng dms_documents.",
    "git_commit_sha": "Mã băm Commit Git gắn với phiên bản tài liệu được đồng bộ từ Gitea.",
    "change_log": "Nhật ký mô tả các điểm cập nhật của phiên bản tài liệu DMS.",
    "content_markdown": "Nội dung văn bản Markdown lưu trực tiếp phục vụ xem trước tức thì.",
    "is_official": "Cờ xác nhận đây là phiên bản chính thức đang có hiệu lực pháp lý nội bộ.",
}


def describe_column_vi(col_name: str, fk_target_model: str | None) -> str:
    if col_name in EXACT_COLUMN_DESC_VI:
        return EXACT_COLUMN_DESC_VI[col_name]
    if fk_target_model:
        return f"Khóa ngoại tham chiếu tới bảng thực thể {fk_target_model}."
    return f"Trường thông tin {col_name} lưu trữ giá trị nghiệp vụ của bản ghi."


def extract_controller_security_map(api_src_root: Path) -> dict[tuple[str, str], str]:
    """Scan all NestJS *.controller.ts files to extract @RequireDepartment, @RequirePermissions, @CheckResourceAcl per route."""
    sec_map: dict[tuple[str, str], str] = {}
    http_dec_re = re.compile(r"@(Get|Post|Put|Patch|Delete)\((?:'([^']*)'|\"([^\"]*)\")?\)")
    ctrl_re = re.compile(r"@Controller\((?:'([^']*)'|\"([^\"]*)\")?\)")
    dept_re = re.compile(r"@RequireDepartment\(([^)]+)\)")
    perm_re = re.compile(r"@RequirePermissions\(([^)]+)\)")
    acl_re = re.compile(r"@CheckResourceAcl\(([^)]*)\)")

    for ctrl_file in sorted(api_src_root.rglob("*.controller.ts")):
        text = ctrl_file.read_text(encoding="utf-8")
        m_ctrl = ctrl_re.search(text)
        prefix = (m_ctrl.group(1) or m_ctrl.group(2) or "").strip("/") if m_ctrl else ""

        class_header = text.split("export class ")[0] if "export class " in text else ""
        class_depts: list[str] = []
        for md in dept_re.finditer(class_header):
            class_depts.extend([c.strip().strip("'\"") for c in md.group(1).split(",") if c.strip()])

        lines = text.split("export class ", 1)[-1].splitlines() if "export class " in text else text.splitlines()
        pending_depts: list[str] = []
        pending_perms: list[str] = []
        pending_acl: str | None = None
        pending_public = False
        pending_http: tuple[str, str] | None = None

        def flush_route():
            nonlocal pending_depts, pending_perms, pending_acl, pending_public, pending_http
            if pending_http:
                method, sub = pending_http
                parts = ["api"]
                if prefix:
                    parts.append(prefix)
                if sub:
                    parts.append(sub.strip("/"))
                raw_path = "/" + "/".join(parts)
                norm_path = re.sub(r":(\w+)", r"{\1}", raw_path)
                guards = []
                if pending_public or norm_path in ("/api/health", "/api/gitea/webhooks") or "/auth/login" in norm_path or "/auth/refresh" in norm_path or "/auth/2fa/verify" in norm_path or "/auth/google" in norm_path or "/auth/github" in norm_path:
                    guards.append("Public / HMAC / Cookie")
                else:
                    guards.append("JWT")
                eff_depts = pending_depts or class_depts
                if eff_depts:
                    guards.append("Dept: " + ",".join(eff_depts))
                if pending_perms:
                    guards.append("Perm: " + ",".join(pending_perms))
                if pending_acl is not None:
                    guards.append("ResourceACL")
                sec_map[(method, norm_path)] = " + ".join(guards)
            pending_depts = []
            pending_perms = []
            pending_acl = None
            pending_public = False
            pending_http = None

        for ln in lines:
            s = ln.strip()
            if "@Public(" in s:
                pending_public = True
            md = dept_re.search(s)
            if md:
                pending_depts.extend([c.strip().strip("'\"") for c in md.group(1).split(",") if c.strip()])
            mp = perm_re.search(s)
            if mp:
                pending_perms.extend([c.strip().strip("'\"") for c in mp.group(1).split(",") if c.strip()])
            ma = acl_re.search(s)
            if ma:
                pending_acl = ma.group(1).strip()
            mh = http_dec_re.search(s)
            if mh:
                pending_http = (mh.group(1).upper(), mh.group(2) or mh.group(3) or "")
            if pending_http and re.search(r"\b(?:async\s+)?\w+\s*\(", s) and not s.startswith("@"):
                flush_route()

    return sec_map


DIAGRAM_MANIFEST_42 = [
    ("Hình 2.1", "Use Case Tổng quát", "01_uc_general.png", "Biểu đồ Use Case tổng quát toàn hệ thống 6 Khối & Tác nhân ngoài"),
    ("Hình 2.2", "Use Case Phân rã", "02_uc_exec_grc.png", "Biểu đồ Use Case phân rã Khối Điều hành & Tuân thủ (`EXEC-GRC`)"),
    ("Hình 2.3", "Use Case Phân rã", "03_uc_eng_prod.png", "Biểu đồ Use Case phân rã Khối Phát triển Sản phẩm (`ENG-PROD`)"),
    ("Hình 2.4", "Use Case Phân rã", "04_uc_cyber_sec.png", "Biểu đồ Use Case phân rã Khối An ninh mạng (`CYBER-SEC`)"),
    ("Hình 2.5", "Use Case Phân rã", "05_uc_infra_sre.png", "Biểu đồ Use Case phân rã Khối Hạ tầng & GitOps (`INFRA-SRE`)"),
    ("Hình 2.6", "Use Case Phân rã", "06_uc_qa_rel.png", "Biểu đồ Use Case phân rã Khối Đảm bảo Chất lượng (`QA-REL`)"),
    ("Hình 2.7", "Use Case Phân rã", "07_uc_people_ops.png", "Biểu đồ Use Case phân rã Khối Nhân sự & Tài liệu (`PEOPLE-OPS`)"),
    ("Hình 3.1", "Component & Deployment", "25_arch_component_deployment.png", "Biểu đồ Kiến trúc Thành phần & Triển khai vật lý 5 container Docker"),
    ("Hình 3.2", "Swimlane Activity", "08_act_hiring_to_onboarding.png", "Quy trình Định biên -> ATS -> Duyệt Offer -> Atomic Onboarding (IAM/Gitea/DMS)"),
    ("Hình 3.3", "Swimlane Activity", "09_act_gitops_ci_secgate.png", "Quy trình Tạo PR -> Chạy CI & Security Gate -> Tự động sinh Ticket Lỗ hổng"),
    ("Hình 3.4", "Swimlane Activity", "10_act_vuln_retest_exception.png", "Quy trình Xử lý Lỗ hổng, Kiểm thử lại (Retest) & Duyệt ngoại lệ `VULN_EXCEPTION`"),
    ("Hình 3.5", "Swimlane Activity", "11_act_qa_signoff_prod_cd.png", "Quy trình Đóng băng Release -> QA Sign-off -> Duyệt `DEPLOYMENT` -> Production CD / Rollback"),
    ("Hình 3.6", "Sequence Diagram", "seq_01_auth_local_and_2fa.png", "Biểu đồ tuần tự đăng nhập Local và xác thực TOTP 2FA (`POST /api/auth/login` -> `POST /api/auth/2fa/verify`)"),
    ("Hình 3.7", "Sequence Diagram", "seq_02_oauth2_sso_and_refresh_rotation.png", "Biểu đồ tuần tự đăng nhập OAuth2 SSO và xoay vòng Refresh Token chống phát lại (`SessionService.rotateRefreshToken` & thu hồi `familyId`)"),
    ("Hình 3.8", "Sequence Diagram", "seq_03_rbac_dept_acl_guard.png", "Biểu đồ tuần tự chuỗi kiểm tra phân quyền 4 lớp (`JwtAuthGuard` -> `DepartmentGuard` -> `PermissionsGuard` -> `ResourceAclGuard`)"),
    ("Hình 3.9", "Sequence Diagram", "seq_04_eng_repo_commit_and_pr.png", "Biểu đồ tuần tự commit mã nguồn và tạo Pull Request trên Gitea qua `EngController` và `GiteaBridgeService`"),
    ("Hình 3.10", "Sequence Diagram", "seq_05_gitea_webhook_cicd_pipeline.png", "Biểu đồ tuần tự xác thực Gitea Webhook HMAC-SHA256, thực thi `CiCdPipeline` và đánh dấu `ManagedSystem = OUT_OF_SYNC`"),
    ("Hình 3.11", "Sequence Diagram", "seq_06_eng_pr_merge_security_gate.png", "Biểu đồ tuần tự đánh giá `SecurityGatePolicy` và hợp nhất Pull Request trên Gitea (`POST /api/eng/repos/:repo/pulls/:prNumber/merge`)"),
    ("Hình 3.12", "Sequence Diagram", "seq_07_sec_vuln_report_and_poc.png", "Biểu đồ tuần tự khai báo lỗ hổng CVSS v3.1 gắn `repoId`/`commitSha` và tải minh chứng PoC lên MinIO (`SecController`)"),
    ("Hình 3.13", "Sequence Diagram", "seq_08_sec_vuln_exception_approval.png", "Biểu đồ tuần tự phê duyệt 2 cấp ngoại lệ `VULN_EXCEPTION` qua `ApprovalEngineService` và sự kiện `VULN_EXCEPTION_APPROVED`"),
    ("Hình 3.14", "Sequence Diagram", "seq_09_sec_report_export_to_dms.png", "Biểu đồ tuần tự kết xuất Báo cáo Đánh giá An ninh mạng lên MinIO và xuất bản phiên bản `v1.0` vào Corporate DMS (`POST /api/sec/reports/generate`)"),
    ("Hình 3.15", "Sequence Diagram", "seq_10_qa_test_run_and_signoff.png", "Biểu đồ tuần tự chạy `TestSuiteRun` và phê duyệt danh mục `QaSignOff` mở khóa trạng thái `READY_FOR_DEPLOY` (`QaController`)"),
    ("Hình 3.16", "Sequence Diagram", "seq_11_infra_gated_cd_sync.png", "Biểu đồ tuần tự phê duyệt `DEPLOYMENT` và đồng bộ Production CD qua 3 chốt chặn (`POST /api/infra/deployments/:id/sync`)"),
    ("Hình 3.17", "Sequence Diagram", "seq_12_infra_one_click_rollback.png", "Biểu đồ tuần tự thực thi `1-Click Rollback` hoàn nguyên `liveCommitSha` về `previousCommitSha` (`POST /api/infra/deployments/:id/rollback`)"),
    ("Hình 3.18", "Sequence Diagram", "seq_13_people_requisition_and_offer.png", "Biểu đồ tuần tự phê duyệt `JobRequisition`, xuất bản `AtsJob` và khởi tạo luồng duyệt `OFFER` (`PeopleController`)"),
    ("Hình 3.19", "Sequence Diagram", "seq_14_people_atomic_onboarding.png", "Biểu đồ tuần tự giao dịch Onboarding nguyên tử tạo `User`, gán `Department`, cấp quyền Gitea Org và lưu trữ CV/NDA vào DMS (`POST /api/people/onboarding/:candidateId`)"),
    ("Hình 3.20", "Sequence Diagram", "seq_15_dms_versioning_and_publish.png", "Biểu đồ tuần tự nâng cấp phiên bản tài liệu (`v1.0` -> `v2.0`) qua MinIO Presigned URL và phê duyệt ban hành `DOCUMENT`"),
    ("Hình 3.21", "Sequence Diagram", "seq_16_dms_gitea_handbook_sync.png", "Biểu đồ tuần tự đồng bộ Sổ tay Nhân sự từ kho `people-ops/employee-handbook` vào tài liệu `DOC-POL-2026-001` trên DMS (`POST /api/people/dms/sync-handbook`)"),
    ("Hình 3.22", "State Machine", "20_state_candidate.png", "Biểu đồ Trạng thái vòng đời thực thể Ứng viên (`AtsCandidate`)"),
    ("Hình 3.23", "State Machine", "21_state_vulnerability.png", "Biểu đồ Trạng thái vòng đời thực thể Lỗ hổng bảo mật (`Vulnerability`)"),
    ("Hình 3.24", "State Machine", "22_state_cicd_pipeline.png", "Biểu đồ Trạng thái vòng đời thực thể Đường ống CI/CD (`CiCdPipeline`)"),
    ("Hình 3.25", "State Machine", "23_state_document_version.png", "Biểu đồ Trạng thái vòng đời thực thể Phiên bản tài liệu (`DmsDocumentVersion`)"),
    ("Hình 3.26", "State Machine", "24_state_approval_request.png", "Biểu đồ Trạng thái vòng đời thực thể Yêu cầu phê duyệt (`ApprovalRequest`)"),
    ("Hình 3.27", "Class Diagram", "26_class_core_and_domains.png", "Biểu đồ Lớp thiết kế hướng đối tượng cho CoreModule & 6-Department Domain Services"),
    ("Hình 3.28", "Master Overview ERD", "erd_01_master_architecture_overview.png", "Lược đồ ERD tổng quan kiến trúc liên phân hệ (6 phân vùng chủ đề / 43 bảng vật lý)"),
    ("Hình 3.29", "Physical Sub-ERD", "erd_02_core_iam_and_departments.png", "Lược đồ ERD vật lý phân hệ Định danh IAM, Phiên bảo mật 2FA/JWT và 6 Khối Phòng ban (6 bảng)"),
    ("Hình 3.30", "Physical Sub-ERD", "erd_03_rbac_acl_and_audit.png", "Lược đồ ERD vật lý phân hệ Phân quyền động RBAC, Resource ACL và Nhật ký kiểm toán (6 bảng)"),
    ("Hình 3.31", "Physical Sub-ERD", "erd_04_polymorphic_approval_engine.png", "Lược đồ ERD vật lý phân hệ Động cơ Phê duyệt Đa hình điều phối 4 luồng nghiệp vụ (4 bảng lõi)"),
    ("Hình 3.32", "Physical Sub-ERD", "erd_05_gitops_cicd_and_infra.png", "Lược đồ ERD vật lý phân hệ Kho mã Gitea, Pull Request, CI/CD, Security Gate và Hệ thống đích (7 bảng)"),
    ("Hình 3.33", "Physical Sub-ERD", "erd_06_qa_release_management.png", "Lược đồ ERD vật lý phân hệ Quản lý Phát hành và Đảm bảo Chất lượng `QA-REL` (4 bảng)"),
    ("Hình 3.34", "Physical Sub-ERD", "erd_07_cybersec_vuln_tracker.png", "Lược đồ ERD vật lý phân hệ Quản lý Dự án Pentest và Lỗ hổng An ninh mạng `CYBER-SEC` (5 bảng)"),
    ("Hình 3.35", "Physical Sub-ERD", "erd_08_people_ats_storage_dms.png", "Lược đồ ERD vật lý phân hệ Tuyển dụng ATS, Lưu trữ đối tượng MinIO S3 và Tài liệu Tập đoàn DMS (11 bảng)"),
]

DIAGRAM_CATALOG_CH2 = [
    (png, f"{fig}: {desc}") for (fig, _, png, desc) in DIAGRAM_MANIFEST_42[:7]
]

CHAPTER_3_ACTIVITIES = [
    (
        "3.2.1. Quy trình Yêu cầu định biên -> Tuyển dụng ATS -> Phê duyệt Offer -> Atomic Onboarding",
        "Quy trình liên kết chặt chẽ giữa Khối `PEOPLE-OPS`, Khối `EXEC-GRC` và tầng `Hệ thống Portal & Gitea`. Sau khi định biên `JobRequisition` được phê duyệt và xuất bản thành tin tuyển dụng ATS, ứng viên vượt qua phỏng vấn chuyên môn sẽ được tạo `AtsOffer` trình duyệt 2 cấp (`HR -> ADMIN`). Khi hoàn tất phê duyệt, thao tác Atomic Onboarding kích hoạt khối xử lý song song (`fork/join`) cấp phát đồng thời tài khoản nội bộ + `DepartmentMember`, tài khoản & quyền Tổ chức trên Gitea và lưu trữ bộ hồ sơ CV + NDA vào thư mục `/hr-onboarding` của DMS.",
        "08_act_hiring_to_onboarding.png",
        "Hình 3.2: Biểu đồ hoạt động phân làn quy trình Định biên -> ATS -> Phê duyệt Offer -> Atomic Onboarding",
    ),
    (
        "3.2.2. Quy trình tạo Pull Request -> Chạy CI & Security Gate -> Tự động mở Ticket Lỗ hổng",
        "Biểu đồ thể hiện chu trình DevSecOps tự động giữa `ENG-PROD`, `Hệ thống Portal & Gitea` và `CYBER-SEC`. Mỗi sự kiện Commit hoặc mở Pull Request kích hoạt đường ống CI thực thi song song kiểm tra biên dịch/cú pháp (`LINT_BUILD`) và kiểm thử đơn vị (`UNIT_TEST`) trước khi quét tĩnh `SECURITY_SCAN` theo chính sách `SecurityGatePolicy`. Nếu phát hiện vi phạm mức `CRITICAL`, hệ thống tự động đặt trạng thái `BLOCKED_GATE`, khóa hợp nhất PR và mở bản ghi lỗ hổng gắn trực tiếp với mã băm Commit.",
        "09_act_gitops_ci_secgate.png",
        "Hình 3.3: Biểu đồ hoạt động phân làn quy trình GitOps PR, đường ống CI và chốt chặn Security Gate",
    ),
    (
        "3.2.3. Quy trình xử lý Lỗ hổng bảo mật, Kiểm thử lại (Retest) và Ngoại lệ rủi ro (VULN_EXCEPTION)",
        "Mô tả hai nhánh xử lý chuẩn hóa giữa `CYBER-SEC`, `ENG-PROD` và `EXEC-GRC`: nhánh khắc phục kỹ thuật yêu cầu đẩy bản vá theo Commit SHA để kiểm thử viên độc lập xác minh trước khi đóng (`CLOSED`); nhánh ngoại lệ rủi ro yêu cầu giải trình biện pháp bù trừ và bắt buộc vượt qua quy trình phê duyệt đa hình `VULN_EXCEPTION` 2 cấp trước khi hệ thống chuyển trạng thái sang `RISK_ACCEPTED`.",
        "10_act_vuln_retest_exception.png",
        "Hình 3.4: Biểu đồ hoạt động phân làn xử lý Lỗ hổng, Retest và phê duyệt Ngoại lệ rủi ro",
    ),
    (
        "3.2.4. Quy trình đóng băng Release -> QA Sign-off -> Duyệt DEPLOYMENT -> Đồng bộ Production / Rollback",
        "Mô hình hóa quy trình kiểm soát phát hành nghiêm ngặt phối hợp 4 làn (`QA-REL`, `INFRA-SRE`, `EXEC-GRC`, `Hệ thống Portal & Gitea`). Chỉ khi nhánh phát hành đã qua kiểm thử Playwright E2E đạt 100%, có chữ ký `QaSignOff = APPROVED` và yêu cầu đa hình `DEPLOYMENT` được phê duyệt hoàn tất, lệnh đồng bộ Production CD mới cập nhật `liveCommitSha` của hệ thống đích sang `SYNCED`, đồng thời duy trì khả năng hoàn tác `1-Click Rollback` tức thời.",
        "11_act_qa_signoff_prod_cd.png",
        "Hình 3.5: Biểu đồ hoạt động phân làn nghiệm thu QA Sign-off, phê duyệt DEPLOYMENT và đồng bộ Production CD",
    ),
]

CHAPTER_3_SEQUENCES = [
    (
        "3.3.1. Đăng nhập nội bộ và xác thực hai nhân tố TOTP 2FA",
        "Khi người dùng đặc quyền gửi `POST /api/auth/login`, `AuthController` và `AuthService` truy vấn `users` qua Prisma, đối chiếu mật khẩu bằng `bcrypt.compare()` và lưu khóa thách thức tạm `auth:2fa_challenge:{jti}` (TTL 5 phút) trên Redis trước khi trả về `requiresTwoFactor = true`. Ở bước hai (`POST /api/auth/2fa/verify`), `TotpService` kiểm chứng mã 6 chữ số theo chuẩn RFC 6238; nếu hợp lệ, hệ thống khởi tạo bản ghi `sessions` (`family_id`, `refresh_token_hash`), nạp vai trò RBAC cùng mã phòng ban và cấp JWT Access Token 15 phút kèm `HttpOnly` Cookie.",
        "seq_01_auth_local_and_2fa.png",
        "Hình 3.6: Biểu đồ tuần tự đăng nhập Local và xác thực TOTP 2FA (`POST /api/auth/login` -> `POST /api/auth/2fa/verify`)",
    ),
    (
        "3.3.2. Đăng nhập OAuth2 SSO và xoay vòng Refresh Token chống phát lại",
        "Luồng liên kết định danh qua `GET /api/auth/google/callback` đồng bộ hồ sơ `User` và sinh phiên gốc trên PostgreSQL. Khi làm mới phiên tại `POST /api/auth/refresh` bằng cookie `secops_refresh_token`, `SessionService.rotateRefreshToken` đối chiếu giá trị băm SHA-256 trên khóa Redis `session:refresh:{sid}`; nếu trùng khớp, hệ thống xoay vòng sang mã băm mới, còn nếu phát hiện hành vi phát lại Refresh Token cũ đã thay thế (lệch mã băm), dịch vụ lập tức gọi `revokeSessionFamily(familyId, REUSE_DETECTED)` thu hồi toàn bộ chuỗi phiên và trả về `401 Unauthorized`.",
        "seq_02_oauth2_sso_and_refresh_rotation.png",
        "Hình 3.7: Biểu đồ tuần tự đăng nhập OAuth2 SSO và xoay vòng Refresh Token chống phát lại (`SessionService.rotateRefreshToken` & thu hồi chuỗi phiên `familyId`)",
    ),
    (
        "3.3.3. Chuỗi kiểm tra phân quyền động 4 lớp chống truy cập chéo phòng ban và IDOR",
        "Mọi truy vấn tài nguyên theo định danh (như `GET /api/dms/documents/:id`) phải đi qua chuỗi 4 chốt chặn liên tiếp: `JwtAuthGuard` xác minh phiên còn hiệu lực trên Redis, `RbacService.getUserRolesAndPermissions()` nạp động tập quyền từ `user_roles`/`permissions`/`department_members`, `DepartmentGuard` chặn truy cập vượt rào liên phòng ban (`@RequireDepartment`), `PermissionsGuard` đối chiếu mã quyền nguyên tử và `ResourceAclGuard` kiểm tra bản ghi `resource_acls` theo thứ bậc `READ < WRITE < ADMIN`. Bất kỳ vi phạm nào đều dừng luồng xử lý với mã `403 Forbidden`.",
        "seq_03_rbac_dept_acl_guard.png",
        "Hình 3.8: Biểu đồ tuần tự chuỗi kiểm tra phân quyền 4 lớp (`JwtAuthGuard` -> `DepartmentGuard` -> `PermissionsGuard` -> `ResourceAclGuard`)",
    ),
    (
        "3.3.4. Commit mã nguồn và khởi tạo Pull Request thực tế qua Gitea Bridge",
        "Kỹ sư khối `ENG-PROD` thực hiện đẩy thay đổi lên nhánh mới qua `POST /api/eng/repos/:repo/commits` và mở Pull Request qua `POST /api/eng/repos/:repo/pulls`. `EngController` ủy quyền `GiteaBridgeService` gọi trực tiếp Gitea REST API (`/api/v1/repos/{org}/{repo}/contents` và `/pulls`) trên cổng `:3002`, nhận mã `headSha` cùng trạng thái khả hợp nhất (`mergeable`), sau đó đồng bộ nguyên tử bản ghi `GitPullRequest`, đường ống `CiCdPipeline(PULL_REQUEST)` và trạng thái `SecurityGateStatus` vào PostgreSQL.",
        "seq_04_eng_repo_commit_and_pr.png",
        "Hình 3.9: Biểu đồ tuần tự commit mã nguồn và tạo Pull Request trên Gitea qua `EngController` và `GiteaBridgeService`",
    ),
    (
        "3.3.5. Xác thực chữ ký HMAC-SHA256 Gitea Webhook và kích hoạt đường ống CI/CD",
        "Máy chủ Gitea gửi sự kiện `POST /api/gitea/webhooks` kèm chữ ký số `X-Gitea-Signature` tới `GiteaController`. `GiteaBridgeService.handleWebhook()` đối chiếu chữ ký `HMAC-SHA256` trên `rawBody` bằng phép so sánh hằng thời gian; nếu không hợp lệ lập tức ném `401 Unauthorized`. Khi chữ ký hợp lệ, dịch vụ đánh dấu các `ManagedSystem` liên quan sang `OUT_OF_SYNC`, khởi tạo bản ghi `CiCdPipeline(PUSH)` thực thi 3 chặng (`LINT_BUILD`, `UNIT_TEST`, `SECURITY_SCAN`) và phát sự kiện bất đồng bộ `GiteaEvents.WEBHOOK_PUSH` qua `EventEmitter2`.",
        "seq_05_gitea_webhook_cicd_pipeline.png",
        "Hình 3.10: Biểu đồ tuần tự xác thực Gitea Webhook HMAC-SHA256, thực thi `CiCdPipeline` và đánh dấu `ManagedSystem = OUT_OF_SYNC`",
    ),
    (
        "3.3.6. Kiểm tra chốt chặn bảo mật Security Gate và hợp nhất Pull Request",
        "Khi Trưởng nhóm kỹ thuật gọi `POST /api/eng/repos/:repo/pulls/:prNumber/merge`, `EngQaService` truy vấn các chính sách `SecurityGatePolicy` đang kích hoạt cùng danh sách lỗ hổng mức `CRITICAL`/`HIGH` còn mở trên kho mã. Nếu vi phạm ngưỡng chặn (`Gate = BLOCKED`), yêu cầu hợp nhất bị từ chối với mã `400 Bad Request`; chỉ khi đạt toàn bộ tiêu chí cổng bảo mật và bình duyệt (`Gate = PASSED`), hệ thống mới gọi Gitea API hợp nhất nhánh (`POST /api/v1/repos/{org}/{repo}/pulls/:pr/merge`), cập nhật `GitPullRequest(MERGED)` và kích hoạt đường ống CI sau hợp nhất.",
        "seq_06_eng_pr_merge_security_gate.png",
        "Hình 3.11: Biểu đồ tuần tự đánh giá `SecurityGatePolicy` và hợp nhất Pull Request trên Gitea (`POST /api/eng/repos/:repo/pulls/:prNumber/merge`)",
    ),
    (
        "3.3.7. Ghi nhận lỗ hổng gắn mã nguồn Git và lưu trữ bằng chứng khai thác PoC",
        "Chuyên viên `CYBER-SEC` khai báo lỗ hổng qua `POST /api/sec/vulnerabilities` (`SecController`), gắn kết trực tiếp `repoId`, `commitSha`, `filePath` và chuỗi vector CVSS v3.1 để `SecInfraService` tự động tính `cvss_score`, phân loại mức nghiêm trọng và thiết lập hạn khắc phục `sla_deadline`. Tiếp đó, yêu cầu `POST /api/sec/vulnerabilities/:id/pocs` truyền luồng tệp bằng chứng lên MinIO S3 (`putObject`), ghi nhận mã kiểm tra toàn vẹn SHA-256 vào `files`/`file_versions`, liên kết bảng `vulnerability_pocs` và trả về đường dẫn xem trước Presigned GET URL.",
        "seq_07_sec_vuln_report_and_poc.png",
        "Hình 3.12: Biểu đồ tuần tự khai báo lỗ hổng CVSS v3.1 gắn `repoId`/`commitSha` và tải minh chứng PoC lên MinIO (`SecController`)",
    ),
    (
        "3.3.8. Đề xuất và phê duyệt đa cấp ngoại lệ rủi ro lỗ hổng an ninh mạng",
        "Để ngăn chặn việc tự ý bỏ qua lỗ hổng nghiêm trọng, yêu cầu `POST /api/sec/vulnerabilities/:id/request-exception` lưu giải trình biện pháp bù trừ (`risk_justification`) và gọi `ApprovalEngineService.createRequest(VULN_EXCEPTION, totalSteps=2)` khởi tạo tiến trình duyệt 2 cấp (`SECURITY_LEAD` -> `ADMIN`). Khi cấp phê duyệt cuối gửi `POST /api/approvals/requests/:id/approve`, động cơ phê duyệt cập nhật trạng thái `APPROVED` và phát sự kiện bất đồng bộ `VULN_EXCEPTION_APPROVED` để trình lắng nghe `@OnEvent` trong `SecInfraService` chuyển trạng thái lỗ hổng sang `RISK_ACCEPTED`.",
        "seq_08_sec_vuln_exception_approval.png",
        "Hình 3.13: Biểu đồ tuần tự phê duyệt 2 cấp ngoại lệ `VULN_EXCEPTION` qua `ApprovalEngineService` và sự kiện `VULN_EXCEPTION_APPROVED`",
    ),
    (
        "3.3.9. Kết xuất báo cáo đánh giá an ninh mạng và xuất bản vào hệ thống DMS",
        "Trưởng khối `CYBER-SEC` kích hoạt `POST /api/sec/reports/generate` trên `SecController`. `SecInfraService.generateSecReport()` truy vấn dữ liệu phạm vi dự án Pentest (`VulnProject`), kho mã `GitRepository` và danh sách lỗ hổng theo phân bố CVSS/SLA, biên dịch báo cáo chuẩn hóa và đẩy đối tượng tệp lên MinIO S3 qua `StorageService`. Cuối cùng, dịch vụ khởi tạo hoặc nâng cấp phiên bản `DmsDocument` + `DmsDocumentVersion` (`v1.0`, trạng thái `PUBLISHED`) bên trong thư mục `/security-assessments` và đồng bộ quyền đọc `ResourceAcl`.",
        "seq_09_sec_report_export_to_dms.png",
        "Hình 3.14: Biểu đồ tuần tự kết xuất Báo cáo Đánh giá An ninh mạng lên MinIO và xuất bản phiên bản `v1.0` vào Corporate DMS (`POST /api/sec/reports/generate`)",
    ),
    (
        "3.3.10. Thực thi kiểm thử tự động E2E và nghiệm thu danh mục phát hành QA Sign-Off",
        "Tại phân hệ `QA-REL`, lệnh `POST /api/qa/test-runs` trên `QaController` gọi `GiteaBridgeService` đối chiếu mã `commitSha` đầu nhánh cùng danh sách đặc tả trong kho `playwright-e2e-suite` trước khi lưu kết quả `TestSuiteRun`. Khi Trưởng khối QA ký duyệt tại `PATCH /api/qa/sign-offs/:id/approve`, `EngQaService` kiểm tra điều kiện 100% mục trong `checklist_items` đã hoàn thành và số lỗi chặn phát hành (`is_blocker = true`) bằng 0; nếu thỏa mãn, hệ thống thực thi `prisma.$transaction` cập nhật `QaSignOff(APPROVED)` và chuyển `ReleaseTrain` sang `READY_FOR_DEPLOY`.",
        "seq_10_qa_test_run_and_signoff.png",
        "Hình 3.15: Biểu đồ tuần tự chạy `TestSuiteRun` và phê duyệt danh mục `QaSignOff` mở khóa trạng thái `READY_FOR_DEPLOY` (`QaController`)",
    ),
    (
        "3.3.11. Phê duyệt triển khai và đồng bộ Production CD qua 3 chốt chặn bắt buộc",
        "Quy trình triển khai Production tách bạch rõ bước phê duyệt quản trị (`POST /api/approvals/requests/:reqId/approve` phát sự kiện `ApprovalEvents.DEPLOYMENT_APPROVED`) và bước thực thi đồng bộ hạ tầng (`POST /api/infra/deployments/:id/sync` trên `InfraController`). Trước khi cho phép triển khai, `SecInfraService.evaluateDeploymentGates()` kiểm tra đồng thời 3 chốt chặn bắt buộc: yêu cầu đa hình `DEPLOYMENT` đạt `APPROVED`, biên bản `QaSignOff` đạt `APPROVED` và kho mã chủ quản có `0` lỗ hổng `CRITICAL` mở; chỉ khi `canSync == true`, giao dịch nguyên tử mới cập nhật `SystemDeployment(SUCCEEDED)` và đồng bộ `ManagedSystem(liveCommitSha, SYNCED)`.",
        "seq_11_infra_gated_cd_sync.png",
        "Hình 3.16: Biểu đồ tuần tự phê duyệt `DEPLOYMENT` và đồng bộ Production CD qua 3 chốt chặn (`POST /api/infra/deployments/:id/sync`)",
    ),
    (
        "3.3.12. Khôi phục tức thời phiên bản ổn định Production bằng cơ chế 1-Click Rollback",
        "Khi phát hiện bất thường vận hành sau triển khai, kỹ sư `INFRA-SRE` kích hoạt `POST /api/infra/deployments/:id/rollback` trên `InfraController`. `SecInfraService.rollbackDeployment()` truy xuất bản ghi triển khai mục tiêu kèm thông tin `ManagedSystem` để xác minh mã `previousCommitSha` ổn định liền trước; nếu hợp lệ, hệ thống thực thi `prisma.$transaction` chèn bản ghi triển khai hoàn tác mới (`is_rollback = true`, `rollback_of_id`) và khôi phục ngay lập tức `ManagedSystem.live_commit_sha` về phiên bản ổn định ở trạng thái `SYNCED`.",
        "seq_12_infra_one_click_rollback.png",
        "Hình 3.17: Biểu đồ tuần tự thực thi `1-Click Rollback` hoàn nguyên `liveCommitSha` về `previousCommitSha` (`POST /api/infra/deployments/:id/rollback`)",
    ),
    (
        "3.3.13. Phê duyệt định biên tuyển dụng, mở tin ATS và trình duyệt đãi ngộ Offer",
        "Chuyên viên `PEOPLE-OPS` phê duyệt yêu cầu định biên qua `POST /api/people/requisitions/:id/approve`, kích hoạt `PeopleService` chuyển `JobRequisition` sang `APPROVED` và xuất bản vị trí tuyển dụng `AtsJob(OPEN)`. Sau khi ứng viên hoàn tất phỏng vấn và chấm điểm Scorecard, yêu cầu `POST /api/people/ats/candidates/:id/offers` khởi tạo bản ghi `ats_offers` (`status = PENDING_APPROVAL`), chuyển giai đoạn ứng viên sang `OFFER_PENDING` và gọi `ApprovalEngineService.createRequest(entityType=OFFER)` mở quy trình phê duyệt lương thưởng 2 cấp (`HR` -> `ADMIN`).",
        "seq_13_people_requisition_and_offer.png",
        "Hình 3.18: Biểu đồ tuần tự phê duyệt `JobRequisition`, xuất bản `AtsJob` và khởi tạo luồng duyệt `OFFER` (`PeopleController`)",
    ),
    (
        "3.3.14. Giao dịch tiếp nhận nhân sự nguyên tử liên thông IAM, Gitea Org và DMS",
        "Điểm cuối `POST /api/people/onboarding/:candidateId` trên `PeopleController` kiểm tra điều kiện tiên quyết ứng viên có `AtsOffer(APPROVED)` và email chưa tồn tại trong bảng `users`. Khi đủ điều kiện, `PeopleService.onboardCandidate()` tải hồ sơ CV và bản cam kết `Signed_Offer_NDA` lên MinIO S3, thực thi `prisma.$transaction` khởi tạo đồng bộ `User` (`EMP-2026-*`), `DepartmentMember`, `UserRole`, cập nhật `AtsCandidate(HIRED)` cùng 2 tài liệu lưu trữ tại `/hr-onboarding` kèm `ResourceAcl`, sau đó gọi `GiteaBridgeService.provisionUserAndGrantOrgAccess()` cấp tài khoản Gitea và gán vào Tổ chức phòng ban đích.",
        "seq_14_people_atomic_onboarding.png",
        "Hình 3.19: Biểu đồ tuần tự giao dịch Onboarding nguyên tử tạo `User`, gán `Department`, cấp quyền Gitea Org và lưu trữ CV/NDA vào DMS (`POST /api/people/onboarding/:candidateId`)",
    ),
    (
        "3.3.15. Tải phiên bản tài liệu mới qua Presigned URL và phê duyệt ban hành chính thức",
        "Khi nâng cấp tài liệu từ `v1.0` lên `v2.0`, trình duyệt gọi `POST /api/people/dms/documents/:id/versions` để `DmsService` và `StorageService` khởi tạo siêu dữ liệu `FileVersion(v2)` + `DmsDocumentVersion(v2.0, DRAFT)` và sinh đường dẫn ký sẵn `presignedPutUrl` (hiệu lực 3600 giây). Máy khách truyền tải trực tiếp luồng nhị phân lên MinIO S3 (`HTTP PUT`), sau đó gửi `POST /api/people/dms/documents/:id/publish` trình duyệt quy trình `DOCUMENT`; ngay khi cấp thẩm quyền phê duyệt, sự kiện `ApprovalEvents.DOCUMENT_APPROVED` tự động công bố phiên bản `v2.0` (`PUBLISHED`, `is_official = true`) và thu hồi cờ chính thức của `v1.0`.",
        "seq_15_dms_versioning_and_publish.png",
        "Hình 3.20: Biểu đồ tuần tự nâng cấp phiên bản tài liệu (`v1.0` -> `v2.0`) qua MinIO Presigned URL và phê duyệt ban hành `DOCUMENT`",
    ),
    (
        "3.3.16. Đồng bộ Sổ tay Nhân sự từ kho mã Gitea vào hệ thống quản trị tài liệu DMS",
        "Chuyên viên `PEOPLE-OPS` kích hoạt đồng bộ qua `POST /api/people/dms/sync-handbook` trên `PeopleController`. `PeopleService.syncEmployeeHandbookFromGitea()` gọi `GiteaBridgeService` đọc lịch sử Commit đầu nhánh cùng nội dung các tệp Markdown (`README.md`, chương quy tắc bảo mật) trực tiếp từ kho `people-ops/employee-handbook` trên Gitea (`:3002`), lưu trữ bản chụp bất biến kèm mã băm SHA-256 lên MinIO S3 và cập nhật tài liệu chính sách `DOC-POL-2026-001` tại thư mục `/corporate-policies` gắn chặt với `git_commit_sha` nguồn.",
        "seq_16_dms_gitea_handbook_sync.png",
        "Hình 3.21: Biểu đồ tuần tự đồng bộ Sổ tay Nhân sự từ kho `people-ops/employee-handbook` vào tài liệu `DOC-POL-2026-001` trên DMS (`POST /api/people/dms/sync-handbook`)",
    ),
]

CHAPTER_3_STATES = [
    ("3.4.1. Vòng đời thực thể Ứng viên (AtsCandidate)", "Mô hình hóa các trạng thái tuyển dụng từ `APPLIED` tới `HIRED` hoặc `REJECTED` theo đúng kiểu liệt kê `CandidateStage` trong `schema.prisma`.", "20_state_candidate.png", "Hình 3.22: Biểu đồ trạng thái vòng đời thực thể AtsCandidate"),
    ("3.4.2. Vòng đời thực thể Lỗ hổng bảo mật (Vulnerability)", "Biểu diễn 6 trạng thái xử lý kỹ thuật và chấp nhận rủi ro có điều kiện canh gác của thực thể `Vulnerability` (`VulnStatus`).", "21_state_vulnerability.png", "Hình 3.23: Biểu đồ trạng thái vòng đời thực thể Vulnerability"),
    ("3.4.3. Vòng đời thực thể Đường ống tích hợp và triển khai (CiCdPipeline)", "Mô hình hóa chi tiết tiến trình chuyển trạng thái qua các chặng `LINT_BUILD`, `UNIT_TEST`, `SECURITY_SCAN`, `BLOCKED_GATE`, `DEPLOYING`, `SUCCESS`, `FAILED` và `ROLLED_BACK`.", "22_state_cicd_pipeline.png", "Hình 3.24: Biểu đồ trạng thái vòng đời thực thể CiCdPipeline"),
    ("3.4.4. Vòng đời thực thể Phiên bản tài liệu (DmsDocumentVersion)", "Thể hiện quy trình kiểm soát phiên bản tài liệu tập đoàn từ `DRAFT`, `PENDING_APPROVAL`, `PUBLISHED`, `REJECTED` đến `ARCHIVED`.", "23_state_document_version.png", "Hình 3.25: Biểu đồ trạng thái vòng đời thực thể DmsDocumentVersion"),
    ("3.4.5. Vòng đời thực thể Yêu cầu phê duyệt đa hình (ApprovalRequest)", "Biểu diễn máy trạng thái tổng quát của mọi yêu cầu phê duyệt nhiều bước (`PENDING`, `APPROVED`, `REJECTED`, `CANCELLED`).", "24_state_approval_request.png", "Hình 3.26: Biểu đồ trạng thái vòng đời thực thể ApprovalRequest"),
]

CHAPTER_3_ERDS = [
    (
        "3.6.1. Lược đồ ERD tổng quan kiến trúc liên phân hệ (6 phân vùng chủ đề / 43 bảng vật lý)",
        "Lược đồ tổng quan tổ chức toàn bộ 43 bảng thực thể thành 6 phân vùng chủ đề (`IAM & RBAC`, `Approval Engine`, `GitOps/CI-CD & Infra`, `QA-REL`, `CYBER-SEC`, `PEOPLE-OPS ATS/Storage/DMS`) ở mức khóa chính (`<<PK>>`), khóa duy nhất (`<<UK>>`) và khóa ngoại cấu trúc (`<<FK>>`), giúp nhận diện rõ các trục tham chiếu liên phân hệ xung quanh `departments`, `users`, `approval_requests`, `files` và `git_repositories` mà không gây chồng chéo đường nối.",
        "erd_01_master_architecture_overview.png",
        "Hình 3.28: Lược đồ ERD tổng quan kiến trúc liên phân hệ thể hiện khóa chính, khóa ngoại trọng yếu và liên kết tích hợp giữa 6 phân vùng chủ đề",
    ),
    (
        "3.6.2. Lược đồ ERD vật lý phân hệ Định danh IAM, Phiên bảo mật và 6 Khối Phòng ban",
        "Biểu diễn chi tiết 100% cột vật lý của 6 bảng nền tảng định danh gồm `departments`, `department_members`, `users`, `sessions`, `personal_access_tokens` và `notifications`. Lược đồ thể hiện rõ quan hệ 1-1 giữa mỗi phòng ban với đường dẫn `workspace_path` và tổ chức `gitea_org_name`, cơ chế gán nhân sự đa phòng ban qua `department_members` và quản lý chuỗi phiên đăng nhập `family_id` chống phát lại Refresh Token.",
        "erd_02_core_iam_and_departments.png",
        "Hình 3.29: Lược đồ ERD vật lý phân hệ Định danh IAM, Phiên đăng nhập 2FA/JWT, khóa PAT và Danh bạ 6 Khối phòng ban",
    ),
    (
        "3.6.3. Lược đồ ERD vật lý phân hệ Phân quyền động RBAC, Resource ACL và Nhật ký kiểm toán",
        "Đặc tả cấu trúc vật lý của 6 bảng bảo mật truy cập và hậu kiểm gồm `roles`, `permissions`, `role_permissions`, `user_roles`, `resource_acls` và `audit_logs` (kèm neo tham chiếu khóa chính tới `users` và `departments`). Thiết kế tách biệt rõ phân quyền vai trò cấp phân hệ (`role_permissions`), phạm vi phòng ban (`user_roles.department_id`), kiểm soát cấp bản ghi chống IDOR (`resource_acls`) và lưu trữ chênh lệch JSONB bất biến (`old_data`, `new_data`).",
        "erd_03_rbac_acl_and_audit.png",
        "Hình 3.30: Lược đồ ERD vật lý phân hệ Phân quyền động RBAC, kiểm soát truy cập cấp bản ghi Resource ACL và Nhật ký kiểm toán bất biến",
    ),
    (
        "3.6.4. Lược đồ ERD vật lý phân hệ Động cơ Phê duyệt Đa hình (Polymorphic Approval Engine)",
        "Mô hình hóa 4 bảng điều phối phê duyệt cốt lõi gồm `approval_workflows`, `approval_steps`, `approval_requests` và `approval_logs`, đồng thời minh họa liên kết khóa ngoại từ 4 bảng thực thể nghiệp vụ đích (`ats_offers`, `dms_document_versions`, `vulnerabilities`, `system_deployments`) trỏ về `approval_requests.id` theo kiểu liệt kê `ApprovalEntityType` (`OFFER`, `DOCUMENT`, `VULN_EXCEPTION`, `DEPLOYMENT`).",
        "erd_04_polymorphic_approval_engine.png",
        "Hình 3.31: Lược đồ ERD vật lý phân hệ Động cơ Phê duyệt Đa hình điều phối 4 luồng nghiệp vụ (`OFFER`, `DOCUMENT`, `VULN_EXCEPTION`, `DEPLOYMENT`)",
    ),
    (
        "3.6.5. Lược đồ ERD vật lý phân hệ Kho mã GitOps, Pull Request, CI/CD và Hệ thống đích",
        "Bao quát đầy đủ 7 bảng vận hành kỹ thuật sản phẩm và hạ tầng GitOps gồm `git_repositories`, `git_pull_requests`, `git_pr_reviews`, `cicd_pipelines`, `security_gate_policies`, `managed_systems` và `system_deployments`. Lược đồ thể hiện chuỗi truy xuất nguồn gốc khép kín từ kho mã Gitea, bình duyệt PR, đường ống CI/SAST cho tới trạng thái đồng bộ `live_commit_sha` / `desired_commit_sha` và hoàn tác `rollback_of_id` trên môi trường Production.",
        "erd_05_gitops_cicd_and_infra.png",
        "Hình 3.32: Lược đồ ERD vật lý phân hệ Kho mã Gitea, Pull Request, đường ống CI/CD, chính sách Security Gate và Hệ thống đích GitOps CD",
    ),
    (
        "3.6.6. Lược đồ ERD vật lý phân hệ Quản lý Phát hành và Đảm bảo Chất lượng (QA-REL)",
        "Đặc tả toàn bộ cột và bản số Crow's Foot của 4 bảng thuộc khối `QA-REL` gồm `release_trains`, `test_suite_runs`, `qa_defects` và `qa_sign_offs`. Mỗi đợt phát hành `release_trains` tập hợp các lần chạy kiểm thử tự động Playwright E2E, danh sách lỗi hồi quy gắn cờ `is_blocker` và biên bản nghiệm thu `qa_sign_offs` đóng vai trò chốt chặn bắt buộc của `system_deployments`.",
        "erd_06_qa_release_management.png",
        "Hình 3.33: Lược đồ ERD vật lý phân hệ Quản lý đoàn tàu phát hành, chạy kiểm thử tự động E2E, lỗi hồi quy và nghiệm thu `QaSignOff`",
    ),
    (
        "3.6.7. Lược đồ ERD vật lý phân hệ Quản lý Dự án Pentest và Lỗ hổng An ninh mạng (CYBER-SEC)",
        "Biểu diễn chi tiết 5 bảng chuyên trách an ninh ứng dụng gồm `vuln_projects`, `vuln_project_members`, `vulnerabilities`, `vulnerability_pocs` và `vulnerability_comments`. Thực thể trung tâm `vulnerabilities` liên kết đồng thời dự án Pentest, kho mã Git (`repo_id`, `pull_request_id`, `commit_sha`), chỉ số định lượng CVSS v3.1, cam kết `sla_deadline`, tệp bằng chứng trên MinIO và yêu cầu phê duyệt ngoại lệ rủi ro.",
        "erd_07_cybersec_vuln_tracker.png",
        "Hình 3.34: Lược đồ ERD vật lý phân hệ Quản lý dự án kiểm thử xâm nhập, hồ sơ lỗ hổng CVSS v3.1, minh chứng PoC và bình luận kỹ thuật",
    ),
    (
        "3.6.8. Lược đồ ERD vật lý phân hệ Tuyển dụng ATS, Lưu trữ MinIO và Tài liệu Tập đoàn DMS",
        "Phân tách trực quan 11 bảng vật lý còn lại thành hai cụm liên thông chặt chẽ: cụm `ATS & Onboarding` (`job_requisitions`, `ats_jobs`, `ats_candidates`, `ats_interviews`, `ats_scorecards`, `ats_offers`) và cụm `MinIO Storage & DMS` (`files`, `file_versions`, `dms_folders`, `dms_documents`, `dms_document_versions`). Thiết kế phản ánh chính xác cơ chế lưu trữ đối tượng đa phiên bản SHA-256, cây thư mục đường dẫn vật chất hóa, đồng bộ Sổ tay Nhân sự từ Gitea và lưu trữ hồ sơ CV/NDA tự động sau Onboarding.",
        "erd_08_people_ats_storage_dms.png",
        "Hình 3.35: Lược đồ ERD vật lý phân hệ Định biên & Tuyển dụng ATS/Onboarding liên thông Lưu trữ đối tượng MinIO S3 và Hệ thống tài liệu DMS",
    ),
]
