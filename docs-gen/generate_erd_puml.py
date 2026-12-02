"""Parse apps/api/prisma/schema.prisma 100% verbatim and generate 8 modular UML 2.5 / IE Crow's Foot ERDs (erd_01 .. erd_08)."""
from __future__ import annotations

import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SCHEMA_PATH = ROOT / "apps" / "api" / "prisma" / "schema.prisma"
SRC_DIR = ROOT / "docs-gen" / "diagrams" / "src"
PARSED_JSON_PATH = ROOT / "docs-gen" / "parsed_schema.json"

PRISMA_TO_PG_TYPE = {
    "String": "varchar / text",
    "Boolean": "boolean",
    "Int": "int4",
    "Float": "float8",
    "DateTime": "timestamptz",
    "Json": "jsonb",
}

SUB_IAM_APPROVAL_STORAGE_MODELS = {
    "Department",
    "DepartmentMember",
    "User",
    "Session",
    "PersonalAccessToken",
    "Notification",
    "Role",
    "Permission",
    "RolePermission",
    "UserRole",
    "ResourceAcl",
    "ApprovalWorkflow",
    "ApprovalStep",
    "ApprovalRequest",
    "ApprovalLog",
    "StoredFile",
    "FileVersion",
    "AuditLog",
}

MANDATORY_MANY_CHILDREN = {
    "DepartmentMember",
    "RolePermission",
    "ApprovalStep",
    "ApprovalLog",
    "FileVersion",
    "DmsDocumentVersion",
    "VulnProjectMember",
    "VulnerabilityPoc",
    "GitPrReview",
    "AtsScorecard",
}

AUDIT_TIMESTAMP_COLS = {"created_at", "updated_at", "deleted_at"}


def to_snake(name: str) -> str:
    return re.sub(r"(?<!^)(?=[A-Z])", "_", name).lower()


def parse_schema(schema_text: str) -> dict:
    enums: dict[str, list[str]] = {}
    models: list[dict] = []

    enum_pattern = re.compile(r"enum\s+(\w+)\s*\{([^}]*)\}", re.MULTILINE)
    for m in enum_pattern.finditer(schema_text):
        enum_name = m.group(1)
        vals = [
            line.strip()
            for line in m.group(2).splitlines()
            if line.strip() and not line.strip().startswith("//")
        ]
        enums[enum_name] = vals

    model_pattern = re.compile(r"model\s+(\w+)\s*\{([^}]*)\}", re.MULTILINE)
    for m in model_pattern.finditer(schema_text):
        model_name = m.group(1)
        body = m.group(2)
        table_map = re.search(r'@@map\("([^"]+)"\)', body)
        table_name = table_map.group(1) if table_map else to_snake(model_name)

        raw_lines = [
            ln.strip()
            for ln in body.splitlines()
            if ln.strip() and not ln.strip().startswith("//")
        ]

        fk_fields: dict[str, tuple[str, str]] = {}
        relations: list[dict] = []

        for ln in raw_lines:
            if ln.startswith("@@"):
                continue
            parts = ln.split()
            if len(parts) < 2:
                continue
            f_type_raw = parts[1]
            rel_match = re.search(
                r'@relation\((?:"([^"]+)",\s*)?fields:\s*\[([^\]]+)\],\s*references:\s*\[([^\]]+)\]',
                ln,
            )
            if rel_match:
                rel_label = rel_match.group(1) or ""
                fk_col_field = rel_match.group(2).strip()
                ref_field = rel_match.group(3).strip()
                target_model = f_type_raw.rstrip("?[]")
                is_optional = f_type_raw.endswith("?")
                fk_fields[fk_col_field] = (target_model, ref_field)
                relations.append(
                    {
                        "from_model": model_name,
                        "to_model": target_model,
                        "fk_field": fk_col_field,
                        "is_optional": is_optional,
                        "label": rel_label,
                    }
                )

        columns: list[dict] = []
        for ln in raw_lines:
            if ln.startswith("@@"):
                continue
            parts = ln.split()
            if len(parts) < 2:
                continue
            f_name, f_type_raw = parts[0], parts[1]
            base_type = f_type_raw.rstrip("?[]")
            is_array = f_type_raw.endswith("[]")
            is_nullable = f_type_raw.endswith("?")

            if base_type not in PRISMA_TO_PG_TYPE and base_type not in enums:
                continue

            col_map = re.search(r'@map\("([^"]+)"\)', ln)
            col_name = col_map.group(1) if col_map else f_name
            is_pk = "@id" in ln
            is_unique = "@unique" in ln
            default_match = re.search(r"@default\((.+?)\)(?:\s|$)", ln)
            default_val = default_match.group(1) if default_match else None

            if is_pk and "uuid()" in ln:
                pg_type = "uuid"
            elif f_name in fk_fields:
                pg_type = "uuid"
            elif base_type in enums:
                pg_type = f"enum({base_type})"
            elif is_array and base_type == "String":
                pg_type = "text[]"
            else:
                pg_type = PRISMA_TO_PG_TYPE.get(base_type, base_type.lower())
                if base_type == "String" and col_name.endswith("_id"):
                    pg_type = "varchar(64)"

            fk_target = fk_fields.get(f_name)
            columns.append(
                {
                    "field_name": f_name,
                    "column_name": col_name,
                    "prisma_type": f_type_raw,
                    "pg_type": pg_type,
                    "is_pk": is_pk,
                    "is_fk": fk_target is not None,
                    "fk_target_model": fk_target[0] if fk_target else None,
                    "fk_target_field": fk_target[1] if fk_target else None,
                    "is_unique": is_unique,
                    "is_nullable": is_nullable,
                    "default": default_val,
                }
            )

        models.append(
            {
                "model_name": model_name,
                "table_name": table_name,
                "is_core": model_name in SUB_IAM_APPROVAL_STORAGE_MODELS,
                "columns": columns,
                "relations": relations,
            }
        )

    return {"enums": enums, "models": models}


def make_header(nodesep: int = 55, ranksep: int = 55, padding: int = 4, left_to_right: bool = True) -> list[str]:
    lines = [
        "@startuml",
        "skinparam dpi 220",
        "skinparam backgroundColor #FFFFFF",
        "skinparam shadowing false",
        "skinparam roundcorner 4",
        'skinparam defaultFontName "DejaVu Sans"',
        "skinparam defaultFontSize 12",
        "skinparam linetype ortho",
        "skinparam packageStyle rectangle",
        "skinparam classAttributeIconSize 0",
        "skinparam sequenceMessageAlign center",
        "skinparam responseMessageBelowArrow true",
        "skinparam maxMessageSize 180",
        "set namespaceSeparator none",
        "hide circle",
        f"skinparam nodesep {nodesep}",
        f"skinparam ranksep {ranksep}",
        f"skinparam padding {padding}",
        "skinparam packageTitleAlignment left",
        "left to right direction" if left_to_right else "top to bottom direction",
        "",
        "skinparam entity {",
        "  BackgroundColor #FFFFFF",
        "  HeaderBackgroundColor #F1F5F9",
        "  BorderColor #0F172A",
        "  FontColor #0F172A",
        "  ArrowColor #1E293B",
        "}",
        "skinparam package {",
        "  BorderColor #334155",
        "  BackgroundColor #F8FAFC",
        "  FontColor #0F172A",
        "}",
        "",
    ]
    return lines


def format_col_line(c: dict) -> str:
    prefix = "  " if c["is_nullable"] else "* "
    tags: list[str] = []
    if c["is_fk"]:
        tags.append("<<FK>>")
    if c["is_unique"]:
        tags.append("<<UK>>")
    tag_str = f" {' '.join(tags)}" if tags else ""
    return f'    {prefix}{c["column_name"]} : {c["pg_type"]}{tag_str}'


def render_full_entity(model: dict) -> list[str]:
    """Render 100% of physical columns ordered per Martin IE standard: PK above --, FK & UK first, attributes, audit timestamps."""
    lines = [f'  entity "{model["table_name"]}" as {model["model_name"]} {{']
    pk_cols = [c for c in model["columns"] if c["is_pk"]]
    other_cols = [c for c in model["columns"] if not c["is_pk"]]

    for c in pk_cols:
        lines.append(f'    * {c["column_name"]} : {c["pg_type"]} <<PK>>')
    lines.append("    --")

    fk_cols = [c for c in other_cols if c["is_fk"]]
    uk_cols = [c for c in other_cols if not c["is_fk"] and c["is_unique"]]
    attr_cols = [
        c
        for c in other_cols
        if not c["is_fk"] and not c["is_unique"] and c["column_name"] not in AUDIT_TIMESTAMP_COLS
    ]
    ts_cols = [
        c
        for c in other_cols
        if not c["is_fk"] and not c["is_unique"] and c["column_name"] in AUDIT_TIMESTAMP_COLS
    ]

    ordered = fk_cols + uk_cols + attr_cols + ts_cols
    assert len(ordered) == len(other_cols), f"Column count mismatch on {model['table_name']}"

    for c in ordered:
        lines.append(format_col_line(c))
    lines.append("  }")
    return lines


def render_overview_entity(model: dict) -> list[str]:
    """Compact PK + structural FK/UK overview entity for erd_01_master_architecture_overview.puml."""
    noisy_audit_fks = {
        "created_by_id",
        "uploaded_by",
        "uploaded_by_id",
        "assigned_by_id",
        "granted_by_id",
        "added_by_id",
        "merged_by_id",
        "triggered_by_id",
        "approved_by_id",
        "verified_by_id",
        "signed_off_by_id",
        "deployed_by_id",
        "hiring_manager_id",
        "assigned_recruiter_id",
        "head_user_id",
        "approver_user_id",
    }
    lines = [f'  entity "{model["table_name"]}" as {model["model_name"]} {{']
    pk_cols = [c for c in model["columns"] if c["is_pk"]]
    other_cols = [c for c in model["columns"] if not c["is_pk"]]

    for c in pk_cols:
        lines.append(f'    * {c["column_name"]} : {c["pg_type"]} <<PK>>')
    lines.append("    --")

    key_fks = [c for c in other_cols if c["is_fk"] and c["column_name"] not in noisy_audit_fks]
    key_uks = [c for c in other_cols if not c["is_fk"] and c["is_unique"]][:1]
    picked = (key_fks + key_uks)[:3]
    if not picked:
        picked = other_cols[:2]
    for c in picked:
        lines.append(format_col_line(c))
    lines.append("  }")
    return lines


def render_stub_entity(model: dict, keep_cols: list[str]) -> list[str]:
    """Render a compact PK/FK stub for cross-module reference blocks."""
    lines = [f'  entity "{model["table_name"]}" as {model["model_name"]} {{']
    pk_cols = [c for c in model["columns"] if c["is_pk"]]
    other_map = {c["column_name"]: c for c in model["columns"] if not c["is_pk"]}
    for c in pk_cols:
        lines.append(f'    * {c["column_name"]} : {c["pg_type"]} <<PK>>')
    lines.append("    --")
    for col_name in keep_cols:
        if col_name in other_map:
            lines.append(format_col_line(other_map[col_name]))
    lines.append("  }")
    return lines


def cardinality_for_relation(model_map: dict[str, dict], child_name: str, fk_col_name: str) -> str:
    child = model_map[child_name]
    col_by_name = {c["column_name"]: c for c in child["columns"]}
    col = col_by_name[fk_col_name]
    rel = next(r for r in child["relations"] if r["fk_field"] == col["field_name"])

    left_card = "|o" if rel["is_optional"] else "||"
    if col["is_unique"]:
        right_card = "o|" if rel["is_optional"] else "||"
    elif child_name in MANDATORY_MANY_CHILDREN and not rel["is_optional"]:
        right_card = "|{"
    else:
        right_card = "o{"
    return f"{left_card}--{right_card}"


def rel_line(model_map: dict[str, dict], parent: str, child: str, fk_col_name: str, label: str = "") -> str:
    op = cardinality_for_relation(model_map, child, fk_col_name)
    if label:
        return f'{parent} {op} {child} : "{label}"'
    return f"{parent} {op} {child}"


def build_erd_01_master_overview(model_map: dict[str, dict]) -> str:
    # Left-to-right turns wide horizontal fan-outs into crisp vertical stacks inside each Subject Area!
    lines = make_header(nodesep=38, ranksep=56, padding=3, left_to_right=True)

    subject_areas = [
        (
            "PkgIamRbac",
            "1. Định danh IAM, Phòng ban & RBAC/ACL (12 bảng)",
            [
                "Department",
                "DepartmentMember",
                "User",
                "Session",
                "PersonalAccessToken",
                "Notification",
                "Role",
                "Permission",
                "RolePermission",
                "UserRole",
                "ResourceAcl",
                "AuditLog",
            ],
        ),
        (
            "PkgApproval",
            "2. Động cơ Phê duyệt Đa hình - EXEC-GRC (4 bảng)",
            ["ApprovalWorkflow", "ApprovalStep", "ApprovalRequest", "ApprovalLog"],
        ),
        (
            "PkgGitopsInfra",
            "3. Kho mã GitOps, CI/CD & Hệ thống Đích (7 bảng)",
            [
                "GitRepository",
                "GitPullRequest",
                "GitPrReview",
                "CiCdPipeline",
                "SecurityGatePolicy",
                "ManagedSystem",
                "SystemDeployment",
            ],
        ),
        (
            "PkgQaRel",
            "4. Phát hành & Đảm bảo Chất lượng - QA-REL (4 bảng)",
            ["ReleaseTrain", "TestSuiteRun", "QaDefect", "QaSignOff"],
        ),
        (
            "PkgCyberSec",
            "5. Quản lý Lỗ hổng An ninh mạng - CYBER-SEC (5 bảng)",
            [
                "VulnProject",
                "VulnProjectMember",
                "Vulnerability",
                "VulnerabilityPoc",
                "VulnerabilityComment",
            ],
        ),
        (
            "PkgPeopleDms",
            "6. Tuyển dụng ATS, MinIO Storage & DMS (11 bảng)",
            [
                "JobRequisition",
                "AtsJob",
                "AtsCandidate",
                "AtsInterview",
                "AtsScorecard",
                "AtsOffer",
                "StoredFile",
                "FileVersion",
                "DmsFolder",
                "DmsDocument",
                "DmsDocumentVersion",
            ],
        ),
    ]

    rendered_count = 0
    for pkg_alias, pkg_title, m_list in subject_areas:
        lines.append(f'package "{pkg_title}" as {pkg_alias} {{')
        for m_name in m_list:
            lines.extend(render_overview_entity(model_map[m_name]))
            rendered_count += 1
        lines.append("}")
        lines.append("")

    assert rendered_count == 43, f"Master overview must include all 43 tables, got {rendered_count}"

    backbone_edges = [
        # Area 1: IAM & RBAC
        ("Department", "DepartmentMember", "department_id", ""),
        ("Department", "User", "primary_department_id", ""),
        ("User", "Session", "user_id", ""),
        ("User", "PersonalAccessToken", "user_id", ""),
        ("User", "Notification", "user_id", ""),
        ("Role", "RolePermission", "role_id", ""),
        ("Permission", "RolePermission", "permission_id", ""),
        ("Role", "UserRole", "role_id", ""),
        ("User", "UserRole", "user_id", ""),
        ("User", "ResourceAcl", "user_id", ""),
        ("User", "AuditLog", "actor_id", ""),
        # Area 2: Approval Engine
        ("ApprovalWorkflow", "ApprovalStep", "workflow_id", ""),
        ("ApprovalWorkflow", "ApprovalRequest", "workflow_id", ""),
        ("ApprovalRequest", "ApprovalLog", "request_id", ""),
        # Area 3: GitOps, CI/CD & Infra
        ("GitRepository", "GitPullRequest", "repo_id", ""),
        ("GitPullRequest", "GitPrReview", "pull_request_id", ""),
        ("GitRepository", "CiCdPipeline", "repo_id", ""),
        ("GitRepository", "SecurityGatePolicy", "rule_repo_id", ""),
        ("GitRepository", "ManagedSystem", "governing_repo_id", ""),
        ("ManagedSystem", "SystemDeployment", "system_id", ""),
        ("CiCdPipeline", "SystemDeployment", "pipeline_id", ""),
        # Area 4: QA-REL
        ("ReleaseTrain", "TestSuiteRun", "release_train_id", ""),
        ("TestSuiteRun", "QaDefect", "test_suite_run_id", ""),
        ("ReleaseTrain", "QaSignOff", "release_train_id", ""),
        # Area 5: CYBER-SEC
        ("VulnProject", "VulnProjectMember", "project_id", ""),
        ("VulnProject", "Vulnerability", "project_id", ""),
        ("Vulnerability", "VulnerabilityPoc", "vulnerability_id", ""),
        ("Vulnerability", "VulnerabilityComment", "vulnerability_id", ""),
        # Area 6: ATS, Storage & DMS
        ("JobRequisition", "AtsJob", "requisition_id", ""),
        ("AtsJob", "AtsCandidate", "job_id", ""),
        ("AtsCandidate", "AtsInterview", "candidate_id", ""),
        ("AtsInterview", "AtsScorecard", "interview_id", ""),
        ("AtsCandidate", "AtsOffer", "candidate_id", ""),
        ("StoredFile", "FileVersion", "file_id", ""),
        ("DmsFolder", "DmsDocument", "folder_id", ""),
        ("DmsDocument", "DmsDocumentVersion", "document_id", ""),
        ("StoredFile", "DmsDocumentVersion", "file_id", ""),
    ]

    cross_module_edges = [
        ("Department", "ApprovalWorkflow", "department_id", ""),
        ("Department", "GitRepository", "department_id", ""),
        ("ApprovalRequest", "AtsOffer", "approval_request_id", ""),
        ("ApprovalRequest", "DmsDocumentVersion", "approval_request_id", ""),
        ("ApprovalRequest", "Vulnerability", "approval_request_id", ""),
        ("ApprovalRequest", "SystemDeployment", "approval_request_id", ""),
        ("GitRepository", "ReleaseTrain", "repo_id", ""),
        ("GitRepository", "VulnProject", "repo_id", ""),
        ("QaSignOff", "SystemDeployment", "qa_sign_off_id", ""),
        ("StoredFile", "VulnerabilityPoc", "file_id", ""),
        ("User", "AtsCandidate", "onboarded_user_id", ""),
    ]

    for p, c, fk, lbl in backbone_edges + cross_module_edges:
        lines.append(rel_line(model_map, p, c, fk, lbl))

    # Arrange the 6 Subject Areas into a clean Left-to-Right architectural DAG so connectors enter side borders
    lines.append("")
    lines.append("RolePermission -[hidden]-> GitRepository")
    lines.append("UserRole -[hidden]-> ApprovalWorkflow")
    lines.append("GitPrReview -[hidden]-> ReleaseTrain")
    lines.append("GitPrReview -[hidden]-> VulnProject")
    lines.append("ApprovalLog -[hidden]-> JobRequisition")
    lines.append("ApprovalLog -[hidden]-> StoredFile")
    lines.append("ApprovalLog -[hidden]-> DmsFolder")
    lines.append("@enduml")
    return "\n".join(lines) + "\n"


def build_erd_02_core_iam(model_map: dict[str, dict]) -> str:
    # erd_02 looked awesome in top-to-bottom (AR 1.24); keep crisp spacing!
    lines = make_header(nodesep=75, ranksep=60, padding=4, left_to_right=False)

    lines.append('package "Danh bạ 6 Khối Phòng ban & Cảnh báo (Corporate Directory)" as PkgDept {')
    for m in ("Department", "DepartmentMember", "Notification"):
        lines.extend(render_full_entity(model_map[m]))
    lines.append("}")
    lines.append("")

    lines.append('package "Định danh Nhân sự, Phiên đăng nhập & Khóa PAT (Core IAM)" as PkgIam {')
    for m in ("User", "Session", "PersonalAccessToken"):
        lines.extend(render_full_entity(model_map[m]))
    lines.append("}")
    lines.append("")

    edges = [
        ("Department", "DepartmentMember", "department_id", ""),
        ("User", "DepartmentMember", "user_id", ""),
        ("Department", "User", "primary_department_id", "primary"),
        ("User", "Department", "head_user_id", "head"),
        ("User", "Session", "user_id", ""),
        ("User", "PersonalAccessToken", "user_id", ""),
        ("User", "Notification", "user_id", ""),
        ("Department", "Notification", "department_id", ""),
    ]
    for p, c, fk, lbl in edges:
        lines.append(rel_line(model_map, p, c, fk, lbl))

    lines.append("PkgDept -[hidden]right-> PkgIam")
    lines.append("@enduml")
    return "\n".join(lines) + "\n"


def build_erd_03_rbac_acl_audit(model_map: dict[str, dict]) -> str:
    # 3-column Left-to-Right flow: Core IAM PK (Left) -> Dynamic RBAC (Middle) -> ACL & Audit (Right)
    lines = make_header(nodesep=65, ranksep=65, padding=4, left_to_right=True)

    lines.append('package "Tham chiếu Khóa chính (Core IAM PK)" as PkgIamRef {')
    lines.extend(render_stub_entity(model_map["User"], ["email", "primary_department_id"]))
    lines.extend(render_stub_entity(model_map["Department"], ["code", "slug"]))
    lines.append("}")
    lines.append("")

    lines.append('package "Ma trận Phân quyền Động (Dynamic RBAC)" as PkgRbac {')
    for m in ("Role", "Permission", "RolePermission", "UserRole"):
        lines.extend(render_full_entity(model_map[m]))
    lines.append("}")
    lines.append("")

    lines.append('package "Kiểm soát Bản ghi & Nhật ký Kiểm toán (ACL & Audit)" as PkgAclAudit {')
    for m in ("ResourceAcl", "AuditLog"):
        lines.extend(render_full_entity(model_map[m]))
    lines.append("}")
    lines.append("")

    edges = [
        ("Role", "RolePermission", "role_id", ""),
        ("Permission", "RolePermission", "permission_id", ""),
        ("Role", "UserRole", "role_id", ""),
        ("User", "UserRole", "user_id", ""),
        ("Department", "UserRole", "department_id", ""),
        ("User", "ResourceAcl", "user_id", ""),
        ("Department", "ResourceAcl", "department_id", ""),
        ("User", "AuditLog", "actor_id", ""),
        ("Department", "AuditLog", "department_id", ""),
    ]
    for p, c, fk, lbl in edges:
        lines.append(rel_line(model_map, p, c, fk, lbl))

    lines.append("Department -[hidden]-> Role")
    lines.append("Department -[hidden]-> Permission")
    lines.append("RolePermission -[hidden]-> AuditLog")
    lines.append("UserRole -[hidden]-> ResourceAcl")
    lines.append("@enduml")
    return "\n".join(lines) + "\n"


def build_erd_04_polymorphic_approval(model_map: dict[str, dict]) -> str:
    # Left-to-right places Polymorphic Engine on Left and 4 Domain Target stubs strictly on Right!
    lines = make_header(nodesep=55, ranksep=70, padding=4, left_to_right=True)

    lines.append('package "Động cơ Phê duyệt Đa hình (Polymorphic Approval Engine)" as PkgEngine {')
    for m in ("ApprovalWorkflow", "ApprovalStep", "ApprovalRequest", "ApprovalLog"):
        lines.extend(render_full_entity(model_map[m]))
    lines.append("}")
    lines.append("")

    lines.append('package "4 Thực thể Nghiệp vụ Đích (Polymorphic Targets)" as PkgTargets {')
    lines.extend(render_stub_entity(model_map["AtsOffer"], ["approval_request_id", "status", "title"]))
    lines.extend(
        render_stub_entity(model_map["DmsDocumentVersion"], ["approval_request_id", "version_label", "status"])
    )
    lines.extend(render_stub_entity(model_map["Vulnerability"], ["approval_request_id", "code", "status"]))
    lines.extend(render_stub_entity(model_map["SystemDeployment"], ["approval_request_id", "code", "status"]))
    lines.append("}")
    lines.append("")

    edges = [
        ("ApprovalWorkflow", "ApprovalStep", "workflow_id", ""),
        ("ApprovalWorkflow", "ApprovalRequest", "workflow_id", ""),
        ("ApprovalRequest", "ApprovalLog", "request_id", ""),
        ("ApprovalRequest", "AtsOffer", "approval_request_id", "OFFER"),
        ("ApprovalRequest", "DmsDocumentVersion", "approval_request_id", "DOCUMENT"),
        ("ApprovalRequest", "Vulnerability", "approval_request_id", "VULN_EXCEPTION"),
        ("ApprovalRequest", "SystemDeployment", "approval_request_id", "DEPLOYMENT"),
    ]
    for p, c, fk, lbl in edges:
        lines.append(rel_line(model_map, p, c, fk, lbl))

    lines.append("ApprovalLog -[hidden]-> AtsOffer")
    lines.append("ApprovalLog -[hidden]-> DmsDocumentVersion")
    lines.append("ApprovalStep -[hidden]-> Vulnerability")
    lines.append("ApprovalStep -[hidden]-> SystemDeployment")
    lines.append("@enduml")
    return "\n".join(lines) + "\n"


def build_erd_05_gitops_cicd_infra(model_map: dict[str, dict]) -> str:
    # Generous vertical nodesep=72 + left-aligned package titles ensures zero label-border contact!
    lines = make_header(nodesep=72, ranksep=65, padding=4, left_to_right=True)

    lines.append('package "Kho mã Gitea, Pull Request & Đường ống CI (ENG-PROD)" as PkgGitCi {')
    for m in ("GitRepository", "GitPullRequest", "GitPrReview", "CiCdPipeline"):
        lines.extend(render_full_entity(model_map[m]))
    lines.append("}")
    lines.append("")

    lines.append('package "Security Gate & Hệ thống Đích GitOps CD (CYBER-SEC / INFRA-SRE)" as PkgInfraCd {')
    for m in ("SecurityGatePolicy", "ManagedSystem", "SystemDeployment"):
        lines.extend(render_full_entity(model_map[m]))
    lines.append("}")
    lines.append("")

    edges = [
        ("GitRepository", "GitPullRequest", "repo_id", ""),
        ("GitPullRequest", "GitPrReview", "pull_request_id", ""),
        ("GitRepository", "CiCdPipeline", "repo_id", ""),
        ("GitPullRequest", "CiCdPipeline", "pull_request_id", ""),
        ("GitRepository", "SecurityGatePolicy", "rule_repo_id", "rule_repo"),
        ("GitRepository", "ManagedSystem", "governing_repo_id", "governing"),
        ("GitRepository", "ManagedSystem", "gitops_repo_id", "gitops"),
        ("ManagedSystem", "SystemDeployment", "system_id", ""),
        ("CiCdPipeline", "SystemDeployment", "pipeline_id", ""),
    ]
    for p, c, fk, lbl in edges:
        lines.append(rel_line(model_map, p, c, fk, lbl))

    lines.append("GitPrReview -[hidden]-> SecurityGatePolicy")
    lines.append("CiCdPipeline -[hidden]-> ManagedSystem")
    lines.append("@enduml")
    return "\n".join(lines) + "\n"


def build_erd_06_qa_release(model_map: dict[str, dict]) -> str:
    # Left-to-right gives balanced A4 aspect ratio (~1.3-1.5) instead of narrow 0.56!
    lines = make_header(nodesep=55, ranksep=65, padding=4, left_to_right=True)

    lines.append('package "Phân hệ Quản lý Phát hành & Đảm bảo Chất lượng (QA-REL)" as PkgQa {')
    for m in ("ReleaseTrain", "QaSignOff", "TestSuiteRun", "QaDefect"):
        lines.extend(render_full_entity(model_map[m]))
    lines.append("}")
    lines.append("")

    edges = [
        ("ReleaseTrain", "QaSignOff", "release_train_id", ""),
        ("ReleaseTrain", "TestSuiteRun", "release_train_id", ""),
        ("ReleaseTrain", "QaDefect", "release_train_id", ""),
        ("TestSuiteRun", "QaDefect", "test_suite_run_id", ""),
    ]
    for p, c, fk, lbl in edges:
        lines.append(rel_line(model_map, p, c, fk, lbl))

    lines.append("@enduml")
    return "\n".join(lines) + "\n"


def build_erd_07_cybersec_vuln(model_map: dict[str, dict]) -> str:
    # Left-to-right eliminates 3547px narrow column (AR 0.38) -> crisp horizontal tree!
    lines = make_header(nodesep=55, ranksep=65, padding=4, left_to_right=True)

    lines.append('package "Phân hệ Quản lý Dự án Pentest & Lỗ hổng An ninh mạng (CYBER-SEC)" as PkgVuln {')
    for m in (
        "VulnProject",
        "VulnProjectMember",
        "Vulnerability",
        "VulnerabilityPoc",
        "VulnerabilityComment",
    ):
        lines.extend(render_full_entity(model_map[m]))
    lines.append("}")
    lines.append("")

    edges = [
        ("VulnProject", "VulnProjectMember", "project_id", ""),
        ("VulnProject", "Vulnerability", "project_id", ""),
        ("Vulnerability", "VulnerabilityPoc", "vulnerability_id", ""),
        ("Vulnerability", "VulnerabilityComment", "vulnerability_id", ""),
    ]
    for p, c, fk, lbl in edges:
        lines.append(rel_line(model_map, p, c, fk, lbl))

    lines.append("@enduml")
    return "\n".join(lines) + "\n"


def build_erd_08_people_ats_storage_dms(model_map: dict[str, dict]) -> str:
    # Left-to-right with nodesep 60 / ranksep 60 lays out the 2 packages cleanly without a 6596px tower!
    lines = make_header(nodesep=60, ranksep=60, padding=4, left_to_right=True)

    lines.append('package "ATS & Onboarding" as PkgAts {')
    for m in (
        "JobRequisition",
        "AtsJob",
        "AtsCandidate",
        "AtsInterview",
        "AtsScorecard",
        "AtsOffer",
    ):
        lines.extend(render_full_entity(model_map[m]))
    lines.append("}")
    lines.append("")

    lines.append('package "MinIO Storage & DMS" as PkgStorageDms {')
    for m in (
        "StoredFile",
        "FileVersion",
        "DmsFolder",
        "DmsDocument",
        "DmsDocumentVersion",
    ):
        lines.extend(render_full_entity(model_map[m]))
    lines.append("}")
    lines.append("")

    edges = [
        # ATS & Onboarding internal
        ("JobRequisition", "AtsJob", "requisition_id", ""),
        ("JobRequisition", "AtsCandidate", "requisition_id", ""),
        ("AtsJob", "AtsCandidate", "job_id", ""),
        ("AtsJob", "AtsOffer", "job_id", ""),
        ("AtsCandidate", "AtsInterview", "candidate_id", ""),
        ("AtsInterview", "AtsScorecard", "interview_id", ""),
        ("AtsCandidate", "AtsScorecard", "candidate_id", ""),
        ("AtsCandidate", "AtsOffer", "candidate_id", ""),
        # MinIO Storage & DMS internal
        ("StoredFile", "FileVersion", "file_id", ""),
        ("DmsFolder", "DmsDocument", "folder_id", ""),
        ("DmsDocument", "DmsDocumentVersion", "document_id", ""),
        ("StoredFile", "DmsDocument", "current_file_id", ""),
        ("StoredFile", "DmsDocumentVersion", "file_id", ""),
        ("FileVersion", "DmsDocumentVersion", "file_version_id", ""),
        # Cross-package links (unlabeled to prevent orthogonal mid-line text collisions; FKs listed in entities)
        ("StoredFile", "AtsCandidate", "resume_file_id", ""),
        ("StoredFile", "AtsOffer", "offer_letter_file_id", ""),
        ("AtsCandidate", "DmsDocument", "candidate_id", ""),
    ]
    for p, c, fk, lbl in edges:
        lines.append(rel_line(model_map, p, c, fk, lbl))

    lines.append("@enduml")
    return "\n".join(lines) + "\n"


def main() -> None:
    schema_text = SCHEMA_PATH.read_text(encoding="utf-8")
    parsed = parse_schema(schema_text)
    PARSED_JSON_PATH.parent.mkdir(parents=True, exist_ok=True)
    PARSED_JSON_PATH.write_text(
        json.dumps(parsed, indent=2, ensure_ascii=False), encoding="utf-8"
    )

    model_map = {m["model_name"]: m for m in parsed["models"]}
    all_model_names = set(model_map.keys())

    physical_partitions = {
        "erd_02_core_iam_and_departments.puml": {
            "Department",
            "DepartmentMember",
            "User",
            "Session",
            "PersonalAccessToken",
            "Notification",
        },
        "erd_03_rbac_acl_and_audit.puml": {
            "Role",
            "Permission",
            "RolePermission",
            "UserRole",
            "ResourceAcl",
            "AuditLog",
        },
        "erd_04_polymorphic_approval_engine.puml": {
            "ApprovalWorkflow",
            "ApprovalStep",
            "ApprovalRequest",
            "ApprovalLog",
        },
        "erd_05_gitops_cicd_and_infra.puml": {
            "GitRepository",
            "GitPullRequest",
            "GitPrReview",
            "CiCdPipeline",
            "SecurityGatePolicy",
            "ManagedSystem",
            "SystemDeployment",
        },
        "erd_06_qa_release_management.puml": {
            "ReleaseTrain",
            "TestSuiteRun",
            "QaDefect",
            "QaSignOff",
        },
        "erd_07_cybersec_vuln_tracker.puml": {
            "VulnProject",
            "VulnProjectMember",
            "Vulnerability",
            "VulnerabilityPoc",
            "VulnerabilityComment",
        },
        "erd_08_people_ats_storage_dms.puml": {
            "JobRequisition",
            "AtsJob",
            "AtsCandidate",
            "AtsInterview",
            "AtsScorecard",
            "AtsOffer",
            "StoredFile",
            "FileVersion",
            "DmsFolder",
            "DmsDocument",
            "DmsDocumentVersion",
        },
    }

    union_models: set[str] = set()
    for fname, mset in physical_partitions.items():
        overlap = union_models & mset
        assert not overlap, f"Duplicate full-table assignment in {fname}: {overlap}"
        union_models |= mset

    missing_models = all_model_names - union_models
    extra_models = union_models - all_model_names
    assert not missing_models and not extra_models, (
        f"Partition mismatch! missing={missing_models}, extra={extra_models}"
    )

    SRC_DIR.mkdir(parents=True, exist_ok=True)

    outputs = {
        "erd_01_master_architecture_overview.puml": build_erd_01_master_overview(model_map),
        "erd_02_core_iam_and_departments.puml": build_erd_02_core_iam(model_map),
        "erd_03_rbac_acl_and_audit.puml": build_erd_03_rbac_acl_audit(model_map),
        "erd_04_polymorphic_approval_engine.puml": build_erd_04_polymorphic_approval(model_map),
        "erd_05_gitops_cicd_and_infra.puml": build_erd_05_gitops_cicd_infra(model_map),
        "erd_06_qa_release_management.puml": build_erd_06_qa_release(model_map),
        "erd_07_cybersec_vuln_tracker.puml": build_erd_07_cybersec_vuln(model_map),
        "erd_08_people_ats_storage_dms.puml": build_erd_08_people_ats_storage_dms(model_map),
    }

    for fname, content in outputs.items():
        (SRC_DIR / fname).write_text(content, encoding="utf-8")

    total_cols = sum(len(m["columns"]) for m in parsed["models"])
    print(
        f"Generated 8 modular ERDs (erd_01 .. erd_08) covering {len(parsed['models'])} physical tables, "
        f"{total_cols} physical columns, and {len(parsed['enums'])} enums (100% verified)."
    )


if __name__ == "__main__":
    main()
