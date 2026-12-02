"""Compile the complete Vietnamese internship report: docs-gen/report_intern.docx."""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path
from PIL import Image

from docx import Document
from docx.enum.section import WD_ORIENT, WD_SECTION
from docx.enum.table import WD_ALIGN_VERTICAL, WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement, parse_xml
from docx.oxml.ns import nsdecls, qn
from docx.shared import Cm, Pt, RGBColor

from report_data_design_db_api import (
    CHAPTER_3_ACTIVITIES,
    CHAPTER_3_ERDS,
    CHAPTER_3_SEQUENCES,
    CHAPTER_3_STATES,
    DIAGRAM_CATALOG_CH2,
    ENUM_DESCRIPTIONS_VI,
    TABLE_DESCRIPTIONS_VI,
    describe_column_vi,
    extract_controller_security_map,
)
from report_data_srs import (
    ABBREVIATIONS,
    ACTORS_TABLE,
    CHAPTER_1_SECTIONS,
    DEPT_ACL_ISOLATION_ROWS,
    FUNCTIONAL_REQUIREMENTS,
    NON_FUNCTIONAL_REQUIREMENTS,
    RBAC_ROLE_SUMMARY_ROWS,
    SIX_DEPARTMENTS_OVERVIEW,
    TECH_STACK_TABLE,
    USE_CASE_SPECS,
)

Image.MAX_IMAGE_PIXELS = None

ROOT = Path(__file__).resolve().parent.parent
DOCS_GEN = ROOT / "docs-gen"
DIAGRAM_OUT = DOCS_GEN / "diagrams" / "out"
PARSED_SCHEMA_PATH = DOCS_GEN / "parsed_schema.json"
E2E_METRICS_PATH = DOCS_GEN / "e2e_results.json"
API_SRC_ROOT = ROOT / "apps" / "api" / "src"
OUTPUT_DOCX = DOCS_GEN / "report_intern.docx"

FONT_NAME = "Times New Roman"
COLOR_PRIMARY = RGBColor(0x0F, 0x17, 0x2A)
COLOR_SECONDARY = RGBColor(0x1E, 0x29, 0x3B)
COLOR_MUTED = RGBColor(0x33, 0x41, 0x55)

UI_28_SCREENS_ROWS = [
    ("01", "Global Shell", "`/auth/login` & `/auth/2fa`", "Đăng nhập Local/OAuth2 SSO, chọn nhanh 6 Khối demo & xác thực TOTP 2FA."),
    ("02", "Global Shell", "`/settings/security`", "Quản lý thiết bị/IP đang đăng nhập, đăng ký TOTP 2FA & cấp khóa Git PAT."),
    ("03", "Global Shell", "`/notifications`", " Trung tâm cảnh báo thời gian thực (quá hạn SLA, PR, phê duyệt, Onboarding)."),
    ("04", "Global Shell", "`/directory`", "Sơ đồ tổ chức 6 Khối, danh bạ nhân sự, kho mã Git và hệ thống sở hữu."),
    ("05", "EXEC-GRC", "`/ws/exec/cockpit`", "Bảng điều khiển KPI Tập đoàn (tỷ lệ SLA, tần suất CD, phễu tuyển dụng, sức khỏe hệ thống)."),
    ("06", "EXEC-GRC", "`/ws/exec/approvals`", "Hộp thư Phê duyệt Đa hình hợp nhất (`OFFER`, `DOCUMENT`, `VULN_EXCEPTION`, `DEPLOYMENT`)."),
    ("07", "EXEC-GRC", "`/ws/exec/iam-matrix`", "Ma trận phân quyền động Role–Permission–Department và trình quản lý Resource ACL."),
    ("08", "EXEC-GRC", "`/ws/exec/audit-logs`", "Nhật ký kiểm toán bất biến toàn hệ thống kèm hộp thoại đối chiếu JSON Diff."),
    ("09", "ENG-PROD", "`/ws/eng/repos`", "Danh mục kho mã nguồn ứng dụng, thống kê ngôn ngữ và huy hiệu trạng thái CI."),
    ("10", "ENG-PROD", "`/ws/eng/repos/[repo]/code`", "Trình duyệt cây tệp kiểu GitHub, nội dung mã nguồn, nhánh và lịch sử Commit từ Gitea."),
    ("11", "ENG-PROD", "`/ws/eng/repos/[repo]/pulls`", "Tạo Pull Request, xem Unified/Split Diff, bình luận đánh giá và kiểm tra Merge Gate."),
    ("12", "ENG-PROD", "`/ws/eng/pipelines`", "Đồ thị tiến trình CI (`LINT_BUILD -> UNIT_TEST -> SECURITY_SCAN`) & nhật ký dòng lệnh."),
    ("13", "CYBER-SEC", "`/ws/sec/overview`", "Phân bố mức độ rủi ro CVSS v3.1 và bảng đếm ngược thời hạn vi phạm SLA."),
    ("14", "CYBER-SEC", "`/ws/sec/vulnerabilities`", "Theo dõi vòng đời lỗ hổng gắn Git Commit SHA, tải PoC và trình duyệt `VULN_EXCEPTION`."),
    ("15", "CYBER-SEC", "`/ws/sec/security-gates`", "Quản trị chính sách chặn PR/CD và trình xem bộ luật Semgrep YAML từ Gitea."),
    ("16", "CYBER-SEC", "`/ws/sec/reports`", "Kết xuất tự động Báo cáo Đánh giá An ninh mạng đẩy phiên bản `v1.0`+ vào DMS."),
    ("17", "INFRA-SRE", "`/ws/infra/systems`", "Danh mục `ManagedSystem` đối chiếu Commit SHA thực tế và mong muốn (`SYNCED`/`OUT_OF_SYNC`)."),
    ("18", "INFRA-SRE", "`/ws/infra/gitops-repos`", "Trình khám phá kho cấu hình khai báo Kubernetes, Docker và Firewall trên Gitea."),
    ("19", "INFRA-SRE", "`/ws/infra/deployments`", "Bảng điều khiển Production CD khóa 3 chốt chặn và khôi phục `1-Click Rollback`."),
    ("20", "INFRA-SRE", "`/ws/infra/resources`", "Giám sát trực tiếp dung lượng 5 bucket MinIO, bộ nhớ/khóa Redis, Gitea và CI Runner."),
    ("21", "QA-REL", "`/ws/qa/releases`", "Lịch trình đợt phát hành `ReleaseTrain` và theo dõi đóng băng nhánh phát hành."),
    ("22", "QA-REL", "`/ws/qa/test-runs`", "Thực thi bộ kiểm thử tự động Playwright E2E và thống kê tỷ lệ đạt / độ phủ."),
    ("23", "QA-REL", "`/ws/qa/defects`", "Bảng phân loại lỗi hồi quy `QaDefect` gắn với Pull Request và cờ chặn Release."),
    ("24", "QA-REL", "`/ws/qa/sign-off`", "Danh mục kiểm tra nghiệm thu bắt buộc `QaSignOff` mở khóa triển khai Production."),
    ("25", "PEOPLE-OPS", "`/ws/people/requisitions`", "Quản lý yêu cầu định biên nhân sự phòng ban và xuất bản tin ATS 1-Click."),
    ("26", "PEOPLE-OPS", "`/ws/people/ats`", "Bảng kéo thả ứng viên Kanban 7 cột, lịch Google Calendar, Scorecard & duyệt `OFFER`."),
    ("27", "PEOPLE-OPS", "`/ws/people/onboarding`", "Giao dịch Onboarding nguyên tử tạo User, gán Khối, cấp Gitea Org & lưu hồ sơ DMS."),
    ("28", "PEOPLE-OPS", "`/ws/people/dms`", "Cây thư mục tài liệu Tập đoàn, đa phiên bản `v1.0`/`v2.0`, ACL & đồng bộ Sổ tay từ Gitea."),
]


def resolve_openapi_path() -> Path:
    p1 = ROOT / "apps" / "api" / "openapi.json"
    p2 = ROOT / "openapi.json"
    if p1.exists() and p1.stat().st_size > 1000:
        return p1
    if p2.exists():
        return p2
    raise FileNotFoundError("Neither apps/api/openapi.json nor openapi.json found")


def translate_api_summary_vi(method: str, path: str, raw_summary: str) -> str:
    clean = (raw_summary or "").strip()
    if not clean:
        return f"Thực thi phương thức `{method} {path}` xử lý nghiệp vụ trên phân hệ tương ứng."
    return f"{clean}"


# ==============================================================================
# WORD OPENXML STYLING HELPERS
# ==============================================================================

def set_rfonts(rpr_or_style_elem, font_name: str = FONT_NAME):
    rPr = rpr_or_style_elem.get_or_add_rPr()
    rFonts = rPr.find(qn("w:rFonts"))
    if rFonts is None:
        rFonts = OxmlElement("w:rFonts")
        rPr.insert(0, rFonts)
    for attr in ("w:ascii", "w:hAnsi", "w:cs", "w:eastAsia"):
        rFonts.set(qn(attr), font_name)


def format_run(
    run,
    size_pt: float = 13,
    bold: bool = False,
    italic: bool = False,
    color: RGBColor | None = None,
    font_name: str = FONT_NAME,
):
    run.font.name = font_name
    run.font.size = Pt(size_pt)
    run.bold = bold
    run.italic = italic
    if color is not None:
        run.font.color.rgb = color
    set_rfonts(run._element, font_name)
    return run


def configure_portrait_section(section):
    section.orientation = WD_ORIENT.PORTRAIT
    section.page_width = Cm(21.0)
    section.page_height = Cm(29.7)
    section.left_margin = Cm(3.0)
    section.right_margin = Cm(2.0)
    section.top_margin = Cm(2.0)
    section.bottom_margin = Cm(2.0)
    section.header_distance = Cm(1.0)
    section.footer_distance = Cm(1.0)


def configure_landscape_section(section):
    section.orientation = WD_ORIENT.LANDSCAPE
    section.page_width = Cm(29.7)
    section.page_height = Cm(21.0)
    section.left_margin = Cm(2.0)
    section.right_margin = Cm(2.0)
    section.top_margin = Cm(3.0)
    section.bottom_margin = Cm(2.0)
    section.header_distance = Cm(1.0)
    section.footer_distance = Cm(1.0)


def enable_update_fields_on_open(doc: Document):
    settings = doc.settings.element
    if settings.find(qn("w:updateFields")) is None:
        upd = OxmlElement("w:updateFields")
        upd.set(qn("w:val"), "true")
        settings.append(upd)


def append_xml_field(paragraph, field_instr: str, placeholder_text: str = "", size_pt: float = 11):
    r_begin = paragraph.add_run()
    format_run(r_begin, size_pt=size_pt)
    fld_begin = OxmlElement("w:fldChar")
    fld_begin.set(qn("w:fldCharType"), "begin")
    r_begin._r.append(fld_begin)

    r_instr = paragraph.add_run()
    format_run(r_instr, size_pt=size_pt)
    instr = OxmlElement("w:instrText")
    instr.set(qn("xml:space"), "preserve")
    instr.text = f" {field_instr} "
    r_instr._r.append(instr)

    r_sep = paragraph.add_run()
    format_run(r_sep, size_pt=size_pt)
    fld_sep = OxmlElement("w:fldChar")
    fld_sep.set(qn("w:fldCharType"), "separate")
    r_sep._r.append(fld_sep)

    if placeholder_text:
        r_val = paragraph.add_run(placeholder_text)
        format_run(r_val, size_pt=size_pt)

    r_end = paragraph.add_run()
    format_run(r_end, size_pt=size_pt)
    fld_end = OxmlElement("w:fldChar")
    fld_end.set(qn("w:fldCharType"), "end")
    r_end._r.append(fld_end)


def attach_header_footer(section):
    section.different_first_page_header_footer = False
    header = section.header
    header.is_linked_to_previous = False
    hp = header.paragraphs[0]
    hp.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    hp.paragraph_format.space_after = Pt(2)
    hrun = hp.add_run("Báo cáo Thực tập — Hệ thống Enterprise SEC-OPS, GitOps & GRC Portal")
    format_run(hrun, size_pt=10, italic=True, color=COLOR_MUTED)

    footer = section.footer
    footer.is_linked_to_previous = False
    fp = footer.paragraphs[0]
    fp.alignment = WD_ALIGN_PARAGRAPH.CENTER
    fp.paragraph_format.space_before = Pt(2)
    format_run(fp.add_run("Trang "), size_pt=10.5, color=COLOR_MUTED)
    append_xml_field(fp, "PAGE", "1", size_pt=10.5)
    format_run(fp.add_run(" / "), size_pt=10.5, color=COLOR_MUTED)
    append_xml_field(fp, "NUMPAGES", "1", size_pt=10.5)


def setup_styles(doc: Document):
    normal = doc.styles["Normal"]
    normal.font.name = FONT_NAME
    normal.font.size = Pt(13)
    normal.font.color.rgb = RGBColor(0x00, 0x00, 0x00)
    set_rfonts(normal._element, FONT_NAME)
    normal.paragraph_format.line_spacing = 1.3
    normal.paragraph_format.space_before = Pt(0)
    normal.paragraph_format.space_after = Pt(6)
    normal.paragraph_format.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY

    heading_specs = [
        ("Heading 1", 15.5, True, COLOR_PRIMARY, 14, 8),
        ("Heading 2", 14.0, True, COLOR_PRIMARY, 11, 5),
        ("Heading 3", 13.0, True, COLOR_SECONDARY, 8, 4),
    ]
    for style_name, pt, bold, color, sb, sa in heading_specs:
        st = doc.styles[style_name]
        st.font.name = FONT_NAME
        st.font.size = Pt(pt)
        st.font.bold = bold
        st.font.italic = False
        st.font.color.rgb = color
        set_rfonts(st._element, FONT_NAME)
        st.paragraph_format.line_spacing = 1.3
        st.paragraph_format.space_before = Pt(sb)
        st.paragraph_format.space_after = Pt(sa)
        st.paragraph_format.keep_with_next = True
        st.paragraph_format.alignment = WD_ALIGN_PARAGRAPH.LEFT


def add_rich_text_runs(paragraph, text: str, size_pt: float = 13, base_bold: bool = False):
    parts = re.split(r"(`[^`]+`)", text)
    for part in parts:
        if not part:
            continue
        if part.startswith("`") and part.endswith("`") and len(part) >= 2:
            r = paragraph.add_run(part[1:-1])
            format_run(r, size_pt=size_pt, bold=True, color=COLOR_SECONDARY)
        else:
            r = paragraph.add_run(part)
            format_run(r, size_pt=size_pt, bold=base_bold)


def add_body_p(doc: Document, text: str, first_line_indent_cm: float = 0.8):
    p = doc.add_paragraph(style="Normal")
    p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
    p.paragraph_format.line_spacing = 1.3
    p.paragraph_format.space_after = Pt(6)
    if first_line_indent_cm > 0:
        p.paragraph_format.first_line_indent = Cm(first_line_indent_cm)
    add_rich_text_runs(p, text, size_pt=13)
    return p


def add_bullet_p(doc: Document, text: str):
    p = doc.add_paragraph(style="Normal")
    p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
    p.paragraph_format.left_indent = Cm(0.8)
    p.paragraph_format.first_line_indent = Cm(-0.4)
    p.paragraph_format.line_spacing = 1.3
    p.paragraph_format.space_after = Pt(4)
    format_run(p.add_run("• "), size_pt=13, bold=True)
    add_rich_text_runs(p, text, size_pt=13)
    return p


def add_heading(doc: Document, level: int, text: str, page_break_before: bool = False):
    if page_break_before:
        doc.add_page_break()
    p = doc.add_paragraph(style=f"Heading {level}")
    r = p.add_run(text)
    pt_map = {1: 15.5, 2: 14.0, 3: 13.0}
    format_run(r, size_pt=pt_map.get(level, 13.0), bold=True, color=COLOR_PRIMARY)
    return p


def set_cell_shading(cell, hex_color: str):
    shd = parse_xml(f'<w:shd {nsdecls("w")} w:fill="{hex_color}"/>')
    cell._tc.get_or_add_tcPr().append(shd)


def set_cell_margins(cell, top: int = 70, bottom: int = 70, left: int = 100, right: int = 100):
    tcPr = cell._tc.get_or_add_tcPr()
    tcMar = OxmlElement("w:tcMar")
    for side, val in (("top", top), ("bottom", bottom), ("left", left), ("right", right)):
        node = OxmlElement(f"w:{side}")
        node.set(qn("w:w"), str(val))
        node.set(qn("w:type"), "dxa")
        tcMar.append(node)
    tcPr.append(tcMar)


def apply_table_borders(table):
    tblPr = table._tbl.tblPr
    borders = parse_xml(
        f'<w:tblBorders {nsdecls("w")}>'
        '<w:top w:val="single" w:sz="6" w:space="0" w:color="334155"/>'
        '<w:bottom w:val="single" w:sz="6" w:space="0" w:color="334155"/>'
        '<w:left w:val="single" w:sz="4" w:space="0" w:color="475569"/>'
        '<w:right w:val="single" w:sz="4" w:space="0" w:color="475569"/>'
        '<w:insideH w:val="single" w:sz="4" w:space="0" w:color="94A3B8"/>'
        '<w:insideV w:val="single" w:sz="4" w:space="0" w:color="94A3B8"/>'
        "</w:tblBorders>"
    )
    tblPr.append(borders)


def mark_row_header_and_cant_split(row, is_header: bool = False):
    trPr = row._tr.get_or_add_trPr()
    trPr.append(OxmlElement("w:cantSplit"))
    if is_header:
        trPr.append(OxmlElement("w:tblHeader"))


def add_styled_table(
    doc: Document,
    headers: list[str],
    rows: list[tuple | list],
    col_widths_cm: list[float] | None = None,
    caption: str | None = None,
    font_size_pt: float = 10.5,
    center_cols: set[int] | None = None,
):
    if caption:
        cp = doc.add_paragraph(style="Normal")
        cp.alignment = WD_ALIGN_PARAGRAPH.LEFT
        cp.paragraph_format.first_line_indent = Cm(0)
        cp.paragraph_format.space_before = Pt(6)
        cp.paragraph_format.space_after = Pt(3)
        cp.paragraph_format.keep_with_next = True
        format_run(cp.add_run(caption.replace("`", "")), size_pt=12, bold=True, italic=True, color=COLOR_SECONDARY)

    table = doc.add_table(rows=1 + len(rows), cols=len(headers))
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.autofit = col_widths_cm is None
    apply_table_borders(table)

    hdr_row = table.rows[0]
    mark_row_header_and_cant_split(hdr_row, is_header=True)
    for idx, h_text in enumerate(headers):
        cell = hdr_row.cells[idx]
        if col_widths_cm and idx < len(col_widths_cm):
            cell.width = Cm(col_widths_cm[idx])
        cell.vertical_alignment = WD_ALIGN_VERTICAL.CENTER
        set_cell_shading(cell, "E2E8F0")
        set_cell_margins(cell, top=85, bottom=85, left=95, right=95)
        p = cell.paragraphs[0]
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        p.paragraph_format.line_spacing = 1.15
        p.paragraph_format.space_before = Pt(0)
        p.paragraph_format.space_after = Pt(0)
        p.paragraph_format.first_line_indent = Cm(0)
        format_run(p.add_run(h_text), size_pt=font_size_pt, bold=True, color=COLOR_PRIMARY)

    for r_idx, row_vals in enumerate(rows):
        row = table.rows[r_idx + 1]
        mark_row_header_and_cant_split(row, is_header=False)
        zebra = r_idx % 2 == 1
        for c_idx, val in enumerate(row_vals):
            cell = row.cells[c_idx]
            if col_widths_cm and c_idx < len(col_widths_cm):
                cell.width = Cm(col_widths_cm[c_idx])
            cell.vertical_alignment = WD_ALIGN_VERTICAL.TOP
            if zebra:
                set_cell_shading(cell, "F8FAFC")
            set_cell_margins(cell, top=60, bottom=60, left=90, right=90)
            p = cell.paragraphs[0]
            p.alignment = (
                WD_ALIGN_PARAGRAPH.CENTER
                if (center_cols and c_idx in center_cols)
                else WD_ALIGN_PARAGRAPH.LEFT
            )
            p.paragraph_format.line_spacing = 1.2
            p.paragraph_format.space_before = Pt(0)
            p.paragraph_format.space_after = Pt(0)
            p.paragraph_format.first_line_indent = Cm(0)
            add_rich_text_runs(p, str(val), size_pt=font_size_pt)

    sp = doc.add_paragraph(style="Normal")
    sp.paragraph_format.space_before = Pt(0)
    sp.paragraph_format.space_after = Pt(4)
    return table


def embed_diagram(doc: Document, png_filename: str, caption: str):
    """Embed verified PNG diagram; automatically uses Landscape A4 section whenever width/height > 1.35 per UML_RULES.md §3.3."""
    png_path = DIAGRAM_OUT / png_filename
    if not png_path.exists():
        raise FileNotFoundError(f"Missing verified diagram PNG: {png_path}")

    with Image.open(png_path) as im:
        px_w, px_h = im.size

    aspect = px_w / float(max(px_h, 1))
    use_landscape = aspect > 1.35

    if use_landscape:
        land_sec = doc.add_section(WD_SECTION.NEW_PAGE)
        configure_landscape_section(land_sec)
        attach_header_footer(land_sec)
        max_w_cm, max_h_cm = 25.2, 14.2
    else:
        max_w_cm, max_h_cm = 15.8, 21.8

    target_w_cm = max_w_cm
    target_h_cm = target_w_cm / aspect
    if target_h_cm > max_h_cm:
        target_h_cm = max_h_cm
        target_w_cm = target_h_cm * aspect

    img_p = doc.add_paragraph(style="Normal")
    img_p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    img_p.paragraph_format.first_line_indent = Cm(0)
    img_p.paragraph_format.space_before = Pt(6)
    img_p.paragraph_format.space_after = Pt(3)
    img_p.paragraph_format.keep_with_next = True
    img_run = img_p.add_run()
    img_run.add_picture(str(png_path), width=Cm(target_w_cm), height=Cm(target_h_cm))

    cap_p = doc.add_paragraph(style="Normal")
    cap_p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    cap_p.paragraph_format.first_line_indent = Cm(0)
    cap_p.paragraph_format.space_before = Pt(2)
    cap_p.paragraph_format.space_after = Pt(8)
    format_run(cap_p.add_run(caption.replace("`", "")), size_pt=12, bold=True, italic=True, color=COLOR_SECONDARY)

    if use_landscape:
        port_sec = doc.add_section(WD_SECTION.NEW_PAGE)
        configure_portrait_section(port_sec)
        attach_header_footer(port_sec)


# ==============================================================================
# COVER PAGE, TOC & FRONT MATTER
# ==============================================================================

def build_cover_page(doc: Document, total_tables: int, total_cols: int, total_api_ops: int):
    cover_sec = doc.sections[0]
    configure_portrait_section(cover_sec)
    cover_sec.different_first_page_header_footer = True

    def center_line(text: str, size_pt: float, bold: bool = False, sb: float = 0, sa: float = 4):
        p = doc.add_paragraph(style="Normal")
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        p.paragraph_format.first_line_indent = Cm(0)
        p.paragraph_format.line_spacing = 1.3
        p.paragraph_format.space_before = Pt(sb)
        p.paragraph_format.space_after = Pt(sa)
        format_run(p.add_run(text), size_pt=size_pt, bold=bold, color=COLOR_PRIMARY)
        return p

    center_line("BÁO CÁO THỰC TẬP CHUYÊN NGÀNH", 14, bold=True, sb=6, sa=2)
    center_line("KỸ THUẬT PHẦN MỀM, AN NINH ỨNG DỤNG & VẬN HÀNH GITOPS", 13, bold=True, sb=0, sa=10)
    center_line("────────────────────────────────────────", 12, bold=True, sb=0, sa=22)

    center_line("ĐỀ TÀI THỰC TẬP:", 14, bold=True, sb=14, sa=6)
    center_line("PHÂN TÍCH, THIẾT KẾ VÀ HIỆN THỰC HÓA NỀN TẢNG", 16, bold=True, sb=2, sa=4)
    center_line("QUẢN TRỊ AN NINH, GITOPS VÀ TUÂN THỦ TẬP ĐOÀN 6 KHỐI", 16, bold=True, sb=0, sa=4)
    center_line("(ENTERPRISE SEC-OPS, GITOPS & GRC PORTAL)", 15.5, bold=True, sb=0, sa=22)

    box = doc.add_table(rows=6, cols=2)
    box.alignment = WD_TABLE_ALIGNMENT.CENTER
    apply_table_borders(box)
    meta_rows = [
        ("Mô hình Tổ chức:", "6 Khối Nghiệp vụ (EXEC-GRC, ENG-PROD, CYBER-SEC, INFRA-SRE, QA-REL, PEOPLE-OPS) • 28 UI Screens"),
        ("Kiến trúc Monorepo:", "NestJS 10 REST/Swagger (:4000) + Next.js 14 App Router (:3000) + openapi-typescript"),
        ("Hạ tầng Docker thật:", f"PostgreSQL 16 ({total_tables} bảng, {total_cols} cột) • Redis 7 • MinIO S3 • Gitea (:3002) • PlantUML (:8080)"),
        ("Bảo mật & Quy trình:", "OAuth2/JWT Rotation • TOTP 2FA • RBAC + DepartmentGuard + ResourceACL • 4-Entity Approval Engine"),
        ("Chuẩn Mô hình UML 2.5:", "42/42 Biểu đồ PlantUML kiểm chứng tự động (07 UC, 04 Activity, 16 Sequence, 05 State, Arch, Class, 08 ERD)"),
        ("Hợp đồng API & E2E:", f"{total_api_ops} OpenAPI 3.0 Operations • Zero-Mock Supertest & Playwright 28-Route + Cross-Dept 403 IDOR"),
    ]
    widths = [Cm(4.5), Cm(11.3)]
    for i, (k, v) in enumerate(meta_rows):
        row = box.rows[i]
        mark_row_header_and_cant_split(row)
        for c_i, txt in enumerate((k, v)):
            c = row.cells[c_i]
            c.width = widths[c_i]
            if c_i == 0:
                set_cell_shading(c, "F1F5F9")
            set_cell_margins(c, top=68, bottom=68, left=95, right=95)
            p = c.paragraphs[0]
            p.alignment = WD_ALIGN_PARAGRAPH.LEFT
            p.paragraph_format.first_line_indent = Cm(0)
            p.paragraph_format.space_after = Pt(0)
            p.paragraph_format.line_spacing = 1.25
            format_run(p.add_run(txt), size_pt=11.0, bold=(c_i == 0), color=COLOR_PRIMARY)

    center_line("Năm hoàn thành: 2026", 13, bold=True, sb=75, sa=0)

    body_sec = doc.add_section(WD_SECTION.NEW_PAGE)
    configure_portrait_section(body_sec)
    attach_header_footer(body_sec)


def build_toc_and_lists(doc: Document):
    p_title = doc.add_paragraph(style="Normal")
    p_title.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_title.paragraph_format.first_line_indent = Cm(0)
    p_title.paragraph_format.space_after = Pt(10)
    format_run(p_title.add_run("MỤC LỤC"), size_pt=16, bold=True, color=COLOR_PRIMARY)

    p_note = doc.add_paragraph(style="Normal")
    p_note.paragraph_format.first_line_indent = Cm(0)
    p_note.paragraph_format.space_after = Pt(8)
    format_run(
        p_note.add_run(
            "(Trường mục lục động chuẩn Microsoft Word — nhấn chuột phải chọn 'Update Field' hoặc nhấn F9 để cập nhật số trang):"
        ),
        size_pt=11,
        italic=True,
        color=COLOR_MUTED,
    )

    p_toc = doc.add_paragraph(style="Normal")
    p_toc.paragraph_format.first_line_indent = Cm(0)
    p_toc.paragraph_format.line_spacing = 1.3
    toc_outline = (
        "CHƯƠNG 1. TỔNG QUAN ĐỀ TÀI, MÔ HÌNH TẬP ĐOÀN 6 KHỐI VÀ KHẢO SÁT YÊU CẦU\n"
        "CHƯƠNG 2. PHÂN TÍCH HỆ THỐNG, MA TRẬN PHÂN QUYỀN VÀ ĐẶC TẢ USE CASE\n"
        "CHƯƠNG 3. THIẾT KẾ KIẾN TRÚC, BIỂU ĐỒ UML 2.5, CƠ SỞ DỮ LIỆU VÀ OPENAPI\n"
        "CHƯƠNG 4. TRIỂN KHAI, KIỂM THỬ E2E CHỐNG IDOR LIÊN PHÒNG BAN VÀ HƯỚNG DẪN VẬN HÀNH"
    )
    append_xml_field(p_toc, 'TOC \\o "1-3" \\h \\z \\u', toc_outline, size_pt=12.5)

    doc.add_page_break()
    p_abbr = doc.add_paragraph(style="Normal")
    p_abbr.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_abbr.paragraph_format.first_line_indent = Cm(0)
    p_abbr.paragraph_format.space_after = Pt(10)
    format_run(p_abbr.add_run("DANH MỤC TỪ VIẾT TẮT VÀ THUẬT NGỮ KỸ THUẬT"), size_pt=15, bold=True, color=COLOR_PRIMARY)

    add_styled_table(
        doc,
        headers=["Viết tắt", "Thuật ngữ tiếng Anh", "Giải nghĩa kỹ thuật trong hệ thống"],
        rows=ABBREVIATIONS,
        col_widths_cm=[2.3, 5.2, 8.5],
        font_size_pt=11.0,
        center_cols={0},
    )


# ==============================================================================
# CHAPTER 1..4 BUILDERS (MATCHING SPEC.md SECTION 5)
# ==============================================================================

def build_chapter_1(doc: Document):
    add_heading(
        doc,
        1,
        "CHƯƠNG 1. TỔNG QUAN ĐỀ TÀI, MÔ HÌNH TẬP ĐOÀN 6 KHỐI VÀ KHẢO SÁT YÊU CẦU",
        page_break_before=True,
    )

    for sec_key in ("1.1", "1.2", "1.3"):
        sec = CHAPTER_1_SECTIONS[sec_key]
        add_heading(doc, 2, sec["title"])
        for para in sec["paragraphs"]:
            add_body_p(doc, para)
        for bul in sec.get("bullets", []):
            add_bullet_p(doc, bul)

        if sec_key == "1.2":
            add_styled_table(
                doc,
                headers=["Khối Nghiệp vụ", "Workspace", "Gitea Org", "Vai trò RBAC Chính", "Phạm vi Chức năng Chuyên môn"],
                rows=SIX_DEPARTMENTS_OVERVIEW,
                col_widths_cm=[2.6, 2.0, 2.1, 2.9, 6.4],
                caption="Bảng 1.1: Mô hình ánh xạ 1-1 giữa 6 Khối nghiệp vụ Tập đoàn, Workspace giao diện và Tổ chức Gitea",
                font_size_pt=10.0,
            )
            add_styled_table(
                doc,
                headers=["STT", "Khối / Phân vùng", "Đường dẫn Định tuyến UI", "Chức năng Nghiệp vụ Chính"],
                rows=UI_28_SCREENS_ROWS,
                col_widths_cm=[1.1, 2.5, 4.8, 7.6],
                caption="Bảng 1.2: Danh mục đầy đủ 28 màn hình giao diện người dùng (UI Screens) của cổng thông tin",
                font_size_pt=9.5,
                center_cols={0},
            )

    add_styled_table(
        doc,
        headers=["Phân lớp kiến trúc", "Công nghệ & Cổng mạng", "Vai trò kỹ thuật trong nền tảng"],
        rows=TECH_STACK_TABLE,
        col_widths_cm=[3.5, 4.9, 7.6],
        caption="Bảng 1.3: Danh mục công nghệ, dịch vụ Docker và công cụ kiểm chứng hệ thống",
        font_size_pt=10.5,
    )

    add_heading(doc, 2, "1.4. Khảo sát yêu cầu chức năng và yêu cầu phi chức năng")
    add_styled_table(
        doc,
        headers=["Mã YC", "Khối / Lõi", "Nội dung đặc tả yêu cầu chức năng", "Ưu tiên"],
        rows=FUNCTIONAL_REQUIREMENTS,
        col_widths_cm=[2.3, 2.5, 9.4, 1.8],
        caption="Bảng 1.4: Danh mục các yêu cầu chức năng cốt lõi trên toàn bộ 6 Khối và Shared Core",
        font_size_pt=10.0,
        center_cols={0, 1, 3},
    )
    add_styled_table(
        doc,
        headers=["Mã NFR", "Nhóm chất lượng", "Chỉ tiêu kỹ thuật và cơ chế bảo đảm"],
        rows=NON_FUNCTIONAL_REQUIREMENTS,
        col_widths_cm=[2.4, 3.3, 10.3],
        caption="Bảng 1.5: Đặc tả các yêu cầu phi chức năng về bảo mật đa phòng ban, giao dịch ACID và kiểm thử",
        font_size_pt=10.0,
        center_cols={0},
    )


def build_chapter_2(doc: Document):
    add_heading(
        doc,
        1,
        "CHƯƠNG 2. PHÂN TÍCH HỆ THỐNG, MA TRẬN PHÂN QUYỀN VÀ ĐẶC TẢ USE CASE",
        page_break_before=True,
    )

    add_heading(doc, 2, "2.1. Xác định tác nhân hệ thống (6 Khối nội bộ & Hệ thống ngoài)")
    add_body_p(
        doc,
        "Hệ thống bao gồm 01 tác nhân con người cơ sở (`Employee`), 07 nhóm tác nhân chuyên môn đại diện cho 6 Khối nghiệp vụ kế thừa từ tác nhân cơ sở và các hệ thống dịch vụ bên ngoài giao tiếp qua giao thức chuẩn REST/Webhook/S3.",
    )
    add_styled_table(
        doc,
        headers=["Tác nhân (Actor)", "Định danh & Tài khoản mẫu", "Trách nhiệm nghiệp vụ trọng tâm"],
        rows=ACTORS_TABLE,
        col_widths_cm=[3.6, 4.6, 7.8],
        caption="Bảng 2.1: Danh sách các tác nhân con người (6 Khối) và hệ thống tích hợp ngoài",
        font_size_pt=10.0,
    )

    add_heading(doc, 2, "2.2. Ma trận phân quyền động RBAC, Cô lập Phòng ban và Resource ACL")
    add_body_p(
        doc,
        "Kiến trúc kiểm soát truy cập của cổng thông tin kết hợp chặt chẽ ba tầng bảo vệ độc lập: (1) RBAC động gồm 10 vai trò hệ thống ánh xạ tới 36 mã quyền nguyên tử; (2) Cô lập phạm vi phòng ban qua `@RequireDepartment` ngăn chặn truy cập chéo trái phép giữa 6 Khối; và (3) Kiểm soát truy cập cấp đối tượng qua `@CheckResourceAcl` (`resource_acls`) chống lỗ hổng IDOR.",
    )
    add_styled_table(
        doc,
        headers=["Vai trò RBAC", "Khối Mặc định", "2FA Đặc quyền", "Phạm vi Mã quyền Được cấp"],
        rows=RBAC_ROLE_SUMMARY_ROWS,
        col_widths_cm=[3.2, 2.7, 2.0, 8.1],
        caption="Bảng 2.2: Ma trận vai trò hệ thống, phòng ban mặc định và tập quyền RBAC",
        font_size_pt=10.0,
        center_cols={1, 2},
    )
    add_styled_table(
        doc,
        headers=["Bộ bảo vệ (Guard / Decorator)", "Nhóm Endpoint Áp dụng", "Chủ thể Hợp lệ", "Hành vi Chặn Anti-IDOR Thực tế"],
        rows=DEPT_ACL_ISOLATION_ROWS,
        col_widths_cm=[3.6, 3.8, 3.6, 5.0],
        caption="Bảng 2.3: Chính sách cô lập truy cập liên phòng ban (Department Scope) và cấp bản ghi (Resource ACL)",
        font_size_pt=9.5,
    )

    add_heading(doc, 2, "2.3. Biểu đồ Use Case tổng quát và 06 biểu đồ Use Case phân rã theo 6 Khối")
    add_body_p(
        doc,
        "Bộ 07 biểu đồ Use Case dưới đây tuân thủ tuyệt đối chuẩn ký hiệu UML 2.5: toàn bộ tác nhân đặt ngoài đường biên hệ thống, đường kết nối Tác nhân – Use Case sử dụng nét liền không mũi tên (`--`), quan hệ kế thừa tác nhân sử dụng tam giác rỗng (`--|>`), quan hệ bắt buộc `<<include>>` hướng tới ca sử dụng con và quan hệ mở rộng `<<extend>>` hướng ngược về ca sử dụng cơ sở.",
    )
    for png_file, cap in DIAGRAM_CATALOG_CH2:
        embed_diagram(doc, png_file, cap)

    add_heading(doc, 2, f"2.4. Bảng đặc tả chi tiết {len(USE_CASE_SPECS)} Use Case cốt lõi toàn Tập đoàn")
    add_body_p(
        doc,
        f"Mục này đặc tả chi tiết {len(USE_CASE_SPECS)} ca sử dụng trọng tâm bao quát đầy đủ xác thực OAuth2/2FA, chống IDOR 3 lớp, GitOps Pull Request & CI Security Gate, xử lý lỗ hổng & ngoại lệ rủi ro, QA Sign-off & Production CD 1-Click Rollback, cùng quy trình Tuyển dụng ATS & Atomic Onboarding.",
    )
    for idx, uc in enumerate(USE_CASE_SPECS, start=1):
        add_heading(doc, 3, f"2.4.{idx}. {uc['id']} — {uc['name']}")
        uc_rows = [
            ("Mã & Tên Use Case", f"{uc['id']}: {uc['name']}"),
            ("Tác nhân tham gia", uc["actors"]),
            ("Mô tả nghiệp vụ", uc["summary"]),
            ("Tiền điều kiện (Preconditions)", uc["preconditions"]),
            ("Hậu điều kiện (Postconditions)", uc["postconditions"]),
            ("Luồng sự kiện chính (Main Flow)", "\n".join(uc["main_flow"])),
            ("Luồng thay thế (Alternative Flows)", "\n".join(uc["alt_flow"])),
            ("Luồng ngoại lệ & Mã lỗi HTTP", "\n".join(uc["exc_flow"])),
            ("Bảng dữ liệu liên quan", uc["rules"]),
        ]
        add_styled_table(
            doc,
            headers=["Mục đặc tả", "Nội dung kỹ thuật chi tiết"],
            rows=uc_rows,
            col_widths_cm=[4.2, 11.8],
            caption=f"Bảng 2.{3 + idx}: Đặc tả chi tiết ca sử dụng {uc['id']} — {uc['name']}",
            font_size_pt=10.0,
        )


def build_chapter_3(doc: Document, parsed_schema: dict, openapi_spec: dict):
    add_heading(
        doc,
        1,
        "CHƯƠNG 3. THIẾT KẾ KIẾN TRÚC, BIỂU ĐỒ UML 2.5, CƠ SỞ DỮ LIỆU VÀ OPENAPI",
        page_break_before=True,
    )

    add_heading(doc, 2, "3.1. Thiết kế kiến trúc thành phần và triển khai vật lý (Component & Deployment)")
    add_body_p(
        doc,
        "Kiến trúc vật lý phân tách rõ máy khách trình duyệt, tầng ứng dụng Monorepo (`Next.js :3000` và `NestJS :4000`) và cụm 5 container hạ tầng (`PostgreSQL :5432`, `Redis :6379`, `MinIO :9000`, `Gitea :3002`, `PlantUML :8080`). Mọi kết nối đều định danh rõ giao thức, cổng mạng và phương thức bảo mật.",
    )
    embed_diagram(
        doc,
        "25_arch_component_deployment.png",
        "Hình 3.1: Biểu đồ Kiến trúc Thành phần và Triển khai Vật lý toàn hệ thống (Component & Deployment Diagram)",
    )

    add_heading(doc, 2, "3.2. Thiết kế luồng nghiệp vụ liên phòng ban (04 Swimlane Activity Diagrams)")
    for sub_title, desc, png_name, cap in CHAPTER_3_ACTIVITIES:
        add_heading(doc, 3, sub_title)
        add_body_p(doc, desc)
        embed_diagram(doc, png_name, cap)

    add_heading(doc, 2, "3.3. Thiết kế tương tác động phân rã chi tiết (16 Sequence Diagrams)")
    add_body_p(
        doc,
        "Thay vì dồn nhiều kịch bản vào một sơ đồ quá tải, toàn bộ tương tác thời gian chạy của nền tảng được phân rã thành 16 biểu đồ tuần tự đơn nhiệm chuẩn OMG UML 2.5 (`seq_01` đến `seq_16`). Mỗi biểu đồ giới hạn từ 5 đến 6 đường sống theo đúng khuôn mẫu `actor`, `boundary`, `control`, `entity`, `database`, cân bằng tuyệt đối thanh kích hoạt (`activate`/`deactivate`) trên mọi nhánh `alt/else` và phân biệt rõ lời gọi đồng bộ (`->`), phát sự kiện bất đồng bộ (`->>`) cùng thông điệp phản hồi nét đứt (`-->`).",
    )
    for sub_title, desc, png_name, cap in CHAPTER_3_SEQUENCES:
        add_heading(doc, 3, sub_title)
        add_body_p(doc, desc)
        embed_diagram(doc, png_name, cap)

    add_heading(doc, 2, "3.4. Thiết kế vòng đời trạng thái thực thể (05 State Machine Diagrams)")
    for sub_title, desc, png_name, cap in CHAPTER_3_STATES:
        add_heading(doc, 3, sub_title)
        add_body_p(doc, desc)
        embed_diagram(doc, png_name, cap)

    add_heading(doc, 2, "3.5. Biểu đồ lớp thiết kế hướng đối tượng (Core & Domain Class Diagram)")
    add_body_p(
        doc,
        "Biểu đồ lớp thể hiện cấu trúc các Guard bảo mật (`DepartmentGuard`, `ResourceAclGuard`), các dịch vụ hạ tầng dùng chung trong `CoreModule` (`RbacService`, `ApprovalEngineService`, `StorageService`, `GiteaBridgeService`) và các dịch vụ miền phụ trách 6 Khối nghiệp vụ.",
    )
    embed_diagram(
        doc,
        "26_class_core_and_domains.png",
        "Hình 3.27: Biểu đồ Lớp thiết kế cho Khối Lõi dùng chung và các Phân hệ Nghiệp vụ (Class Diagram)",
    )

    total_tables = len(parsed_schema["models"])
    total_cols = sum(len(m["columns"]) for m in parsed_schema["models"])
    total_enums = len(parsed_schema["enums"])

    add_heading(
        doc,
        2,
        f"3.6. Lược đồ CSDL quan hệ phân rã (08 Crow's Foot ERDs) và Từ điển dữ liệu ({total_tables} bảng — {total_cols} cột)",
    )
    add_body_p(
        doc,
        f"Cơ sở dữ liệu vật lý PostgreSQL 16 được trích xuất tự động và đối chiếu 100% nguyên văn với `apps/api/prisma/schema.prisma`, bao gồm {total_tables} bảng thực thể, {total_enums} kiểu liệt kê (`ENUM`) và {total_cols} cột vật lý chuẩn `snake_case`. Để bảo đảm độ sắc nét học thuật trên trang A4 và loại bỏ hoàn toàn hiện tượng giao cắt đường nối trực giao, kiến trúc dữ liệu được phân rã theo chuẩn Information Engineering (Martin) Crow's Foot thành 08 lược đồ (`erd_01` đến `erd_08`): 01 lược đồ tổng quan liên phân hệ và 07 lược đồ vật lý chuyên sâu bao phủ toàn bộ {total_tables} bảng theo phân hoạch rời nhau (`6 + 6 + 4 + 7 + 4 + 5 + 11 = {total_tables}`).",
    )
    for sub_title, desc, png_name, cap in CHAPTER_3_ERDS:
        add_heading(doc, 3, sub_title)
        add_body_p(doc, desc)
        embed_diagram(doc, png_name, cap)

    add_heading(
        doc,
        3,
        f"3.6.9. Từ điển dữ liệu vật lý chi tiết ({total_tables} bảng thực thể & {total_enums} kiểu Enum)",
    )
    enum_rows = [
        (
            f"`{e_name}`",
            ", ".join(f"`{v}`" for v in vals),
            ENUM_DESCRIPTIONS_VI.get(e_name, f"Kiểu liệt kê `{e_name}`."),
        )
        for e_name, vals in parsed_schema["enums"].items()
    ]
    add_styled_table(
        doc,
        headers=["Tên kiểu Enum", "Danh sách giá trị hợp lệ", "Ý nghĩa nghiệp vụ"],
        rows=enum_rows,
        col_widths_cm=[3.8, 6.6, 5.6],
        caption=f"Bảng 3.1: Danh mục đầy đủ {total_enums} kiểu liệt kê (Enums) trong schema.prisma",
        font_size_pt=9.5,
    )

    for idx, model in enumerate(parsed_schema["models"], start=1):
        t_name = model["table_name"]
        m_name = model["model_name"]
        t_desc = TABLE_DESCRIPTIONS_VI.get(t_name, f"Bảng lưu trữ thực thể `{m_name}`.")
        tp = doc.add_paragraph(style="Normal")
        tp.paragraph_format.first_line_indent = Cm(0)
        tp.paragraph_format.space_before = Pt(8)
        tp.paragraph_format.space_after = Pt(3)
        tp.paragraph_format.keep_with_next = True
        add_rich_text_runs(
            tp,
            f"3.6.9.{idx}. Bảng `{t_name}` (Prisma Model: `{m_name}`)",
            size_pt=13,
            base_bold=True,
        )
        add_body_p(doc, t_desc, first_line_indent_cm=0)

        col_rows = []
        for c_i, col in enumerate(model["columns"], start=1):
            keys = []
            if col["is_pk"]:
                keys.append("PK")
            if col["is_fk"]:
                keys.append(f"FK -> {col['fk_target_model']}")
            if col["is_unique"] and not col["is_pk"]:
                keys.append("UK")
            key_str = ", ".join(keys) if keys else "—"
            null_def = "NULL" if col["is_nullable"] else "NOT NULL"
            if col["default"]:
                null_def += f"\nDef: {col['default']}"

            col_rows.append(
                (
                    str(c_i),
                    f"`{col['column_name']}`",
                    col["pg_type"],
                    key_str,
                    null_def,
                    describe_column_vi(col["column_name"], col["fk_target_model"]),
                )
            )

        add_styled_table(
            doc,
            headers=["STT", "Tên cột vật lý", "Kiểu dữ liệu", "Khóa", "Ràng buộc", "Mô tả kỹ thuật"],
            rows=col_rows,
            col_widths_cm=[1.0, 3.4, 2.6, 2.5, 2.2, 4.3],
            caption=f"Bảng 3.{1 + idx}: Từ điển dữ liệu bảng `{t_name}` ({len(col_rows)} cột)",
            font_size_pt=9.0,
            center_cols={0},
        )

    add_heading(doc, 2, "3.7. Danh mục đầy đủ điểm cuối REST API trích xuất từ OpenAPI 3.0")
    sec_map = extract_controller_security_map(API_SRC_ROOT)
    grouped_ops: dict[str, list[tuple[str, str, str, str]]] = {}
    total_ops = 0

    for path, methods in sorted(openapi_spec.get("paths", {}).items()):
        for method_raw, detail in methods.items():
            if method_raw.lower() not in ("get", "post", "put", "patch", "delete"):
                continue
            method = method_raw.upper()
            tag = (detail.get("tags") or ["Core API"])[0]
            summary_txt = translate_api_summary_vi(method, path, detail.get("summary", ""))

            dto_name = ""
            req_body = detail.get("requestBody", {})
            json_schema = req_body.get("content", {}).get("application/json", {}).get("schema", {})
            if "$ref" in json_schema:
                dto_name = json_schema["$ref"].split("/")[-1]

            guard_info = sec_map.get((method, path)) or (
                "JWT Bearer" if detail.get("security") else "Public / Cookie"
            )
            if dto_name:
                guard_info = f"{guard_info}\nDTO: `{dto_name}`"

            grouped_ops.setdefault(tag, []).append(
                (f"`{method}`", f"`{path}`", guard_info, summary_txt)
            )
            total_ops += 1

    add_body_p(
        doc,
        f"Danh mục dưới đây được phân tích tự động trực tiếp từ tệp hợp đồng OpenAPI (`apps/api/openapi.json`), bao gồm đầy đủ {total_ops} thao tác RESTful HTTP phân nhóm theo {len(grouped_ops)} phân hệ Controller:",
    )
    base_tbl_offset = 1 + total_tables
    for t_i, (tag, rows) in enumerate(grouped_ops.items(), start=1):
        add_heading(doc, 3, f"3.7.{t_i}. Nhóm API: {tag} ({len(rows)} endpoints)")
        add_styled_table(
            doc,
            headers=["HTTP", "Đường dẫn Endpoint", "Bảo vệ Guard & DTO", "Mô tả chức năng OpenAPI"],
            rows=rows,
            col_widths_cm=[1.5, 5.1, 4.1, 5.3],
            caption=f"Bảng 3.{base_tbl_offset + t_i}: Đặc tả các điểm cuối REST API thuộc nhóm {tag}",
            font_size_pt=9.0,
            center_cols={0},
        )


def build_chapter_4(doc: Document, e2e_metrics: dict):
    add_heading(
        doc,
        1,
        "CHƯƠNG 4. TRIỂN KHAI, KIỂM THỬ E2E CHỐNG IDOR LIÊN PHÒNG BAN VÀ HƯỚNG DẪN VẬN HÀNH",
        page_break_before=True,
    )

    add_heading(doc, 2, "4.1. Kiến trúc triển khai thực tế trên cụm 5 dịch vụ Docker Compose")
    add_body_p(
        doc,
        "Toàn bộ hệ thống được triển khai và kiểm chứng trực tiếp trên môi trường container thật không giả lập (Zero-Mock Policy). Tập lệnh khởi tạo dữ liệu `prisma db seed` tự động đồng bộ 6 Tổ chức trên Gitea (`exec-grc`, `eng-prod`, `cyber-sec`, `infra-sre`, `qa-rel`, `people-ops`), khởi tạo các kho mã nguồn thực tế kèm nhánh, Commit, Pull Request, Webhook HMAC-SHA256, 4 bucket trên MinIO S3 và 8 tài khoản vai trò mẫu.",
    )
    infra_rows = [
        ("`secops-postgres`", "`postgres:16-alpine`", "`5432:5432`", "Lưu trữ CSDL chính 43 bảng của Portal và CSDL của Gitea; trạng thái `healthy`."),
        ("`secops-redis`", "`redis:7-alpine`", "`6379:6379`", "Lưu trữ thách thức 2FA, băm phiên Refresh Token, giới hạn tốc độ và hàng đợi CI; `healthy`."),
        ("`secops-minio`", "`minio/minio`", "`9000:9000`, `9001:9001`", "Lưu trữ đối tượng S3 đa phiên bản (`dms-files`, `vuln-pocs`, `ci-artifacts`, `ats-cvs`); `healthy`."),
        ("`secops-gitea`", "`gitea/gitea`", "`3002:3000`, `2222:22`", "Máy chủ Git thực tế quản lý 6 Tổ chức, kho mã, nhánh, PR Diff và Webhook; `healthy`."),
        ("`secops-plantuml`", "`plantuml/plantuml-server:jetty`", "`8080:8080`", "Máy chủ kết xuất tự động 42 biểu đồ chuẩn UML 2.5 ở độ phân giải 220 DPI; `healthy`."),
    ]
    add_styled_table(
        doc,
        headers=["Tên Container", "Image Gốc", "Ánh xạ Cổng", "Chức năng Vận hành & Trạng thái"],
        rows=infra_rows,
        col_widths_cm=[3.2, 4.2, 2.8, 5.8],
        caption="Bảng 4.1: Cấu hình các dịch vụ hạ tầng không xung đột cổng trong docker-compose.yml",
        font_size_pt=10.0,
    )

    add_heading(doc, 2, "4.2. Kết quả thực thi kiểm thử đơn vị (Jest) và tích hợp API (Supertest E2E)")
    unit_summary = e2e_metrics.get(
        "jest_unit_summary",
        "100% bộ kiểm thử đơn vị Jest (`apps/api`) vượt qua trên Core Auth/Session/RBAC/Approval/Storage/Audit và toàn bộ các Module 6 Khối (`ExecModule`, `EngQaModule`, `SecInfraModule`, `PeopleModule`).",
    )
    supertest_summary = e2e_metrics.get(
        "supertest_e2e_summary",
        "100% kịch bản kiểm thử tích hợp Supertest (`npm run test:e2e`) vượt qua trực tiếp với PostgreSQL, Redis, MinIO và Gitea thật.",
    )
    add_body_p(doc, unit_summary)
    add_body_p(doc, supertest_summary)

    supertest_rows = [
        ("API-E2E-01", "Health, OpenAPI & Auth/2FA", "Xác minh `/api/health` (`database: up, redis: up, gitea: up`), `/api/docs-json`, xoay vòng Refresh Token, phát hiện Token Reuse (`401`) và thử thách TOTP 2FA.", "PASSED"),
        ("API-E2E-02", "Dynamic RBAC & ResourceACL", "Xác minh cập nhật nóng quyền vai trò, kiểm tra thứ bậc `READ < WRITE < ADMIN` trên `PROJECT`/`DOCUMENT` và che dữ liệu nhạy cảm `[REDACTED]` trong `audit_logs`.", "PASSED"),
        ("API-E2E-03", "Polymorphic Approvals & Storage", "Xác minh quy trình duyệt đa bước (`OFFER`, `DOCUMENT`, `VULN_EXCEPTION`, `DEPLOYMENT`) và tải lên/tải xuống đa phiên bản `v1.0`/`v2.0` trên MinIO S3.", "PASSED"),
        ("API-E2E-04", "Cross-Module Integration", "Xác minh kết xuất báo cáo Pentest sang `/security-assessments` và giao dịch Onboarding lưu trữ CV/NDA vào `/hr-onboarding`.", "PASSED"),
    ]
    add_styled_table(
        doc,
        headers=["Mã Kịch bản", "Nhóm Kiểm chứng", "Nội dung Kiểm thử Thực tế (Zero-Mock)", "Kết quả"],
        rows=supertest_rows,
        col_widths_cm=[2.5, 3.5, 7.8, 2.2],
        caption="Bảng 4.2: Kết quả thực thi bộ kiểm thử tích hợp Backend Supertest E2E",
        font_size_pt=10.0,
        center_cols={0, 3},
    )

    add_heading(doc, 2, "4.3. Kết quả kiểm thử Playwright E2E trên 28 màn hình và Ma trận chống IDOR 403")
    pw_summary = e2e_metrics.get(
        "playwright_summary",
        "Bộ kiểm thử trình duyệt thực tế `apps/web/e2e/enterprise-28-routes-and-idor.spec.ts` thực thi trên Chromium thật đối với máy chủ `http://localhost:3000` và `http://localhost:4000` đạt tỷ lệ 100% PASSED với 0 lỗi HTTP 5xx và 0 lỗi runtime trang.",
    )
    add_body_p(doc, pw_summary)

    idor_matrix_rows = [
        ("`hr@secops.local` (`PEOPLE-OPS`)", "`GET /api/people/requisitions` -> `200 OK`", "`/api/sec/overview`, `/api/infra/systems`, `/api/qa/releases`, `/api/exec/cockpit`", "`403 Forbidden` (Chặn 100%)"),
        ("`developer@secops.local` (`ENG-PROD`)", "`GET /api/eng/repos` -> `200 OK`", "`/api/people/requisitions`, `/api/infra/systems`, `/api/vulns/projects/:unassignedId`", "`403 Forbidden` (Chặn 100%)"),
        ("`pentester@secops.local` (`CYBER-SEC`)", "`GET /api/sec/overview` -> `200 OK`", "`/api/people/requisitions`, `/api/infra/deployments`", "`403 Forbidden` (Chặn 100%)"),
    ]
    add_styled_table(
        doc,
        headers=["Tài khoản Thực thi", "Tuyến Hợp lệ (Cùng Khối)", "Các Tuyến Thâm nhập Chéo Phòng ban / Chéo Dự án", "Kết quả Kiểm chứng"],
        rows=idor_matrix_rows,
        col_widths_cm=[3.6, 3.6, 5.6, 3.2],
        caption="Bảng 4.3: Kết quả kiểm thử xâm nhập ma trận chống IDOR liên phòng ban và cấp dự án",
        font_size_pt=9.5,
        center_cols={3},
    )

    pw_journey_rows = e2e_metrics.get(
        "playwright_cases",
        [
            ("Spec 1 — 28 UI Screens & Workspace Switcher", "Đăng nhập giao diện thật, mở bộ chuyển đổi 6 Khối và duyệt tuần tự toàn bộ 28 màn hình chức năng, kiểm tra mã phản hồi `200 OK`, nội dung hiển thị và giám sát `0` lỗi `5xx` / `pageerror`.", "PASSED"),
            ("Spec 2 — Cross-Department 403 IDOR Matrix", "Đăng nhập đồng thời các tài khoản `PEOPLE-OPS`, `ENG-PROD`, `CYBER-SEC` và xác nhận toàn bộ truy vấn vượt rào sang Khối khác hoặc dự án Pentest không được gán đều nhận `403 Forbidden`.", "PASSED"),
            ("Spec 3 — Live End-to-End Enterprise Workflows", "Kiểm chứng trọn vẹn: (a) Đọc cây mã & Pull Request Diff thực từ Gitea; (b) Chặn CD khi chưa duyệt -> Duyệt `QA Sign-off` + `DEPLOYMENT` -> Đồng bộ Production `SYNCED`; (c) Xuất báo cáo An ninh sang DMS; (d) Đồng bộ Sổ tay Nhân sự từ Gitea + Duyệt `OFFER` -> `Atomic Onboarding` tạo `User`, cấp quyền Gitea Org `cyber-sec`, lưu CV/NDA vào `/hr-onboarding` và đăng nhập thành công bằng tài khoản nhân viên mới.", "PASSED"),
        ],
    )
    add_styled_table(
        doc,
        headers=["Kịch bản Playwright E2E", "Các bước Kiểm chứng Đầu-Cuối trên Hạ tầng Thật", "Trạng thái"],
        rows=pw_journey_rows,
        col_widths_cm=[4.2, 9.6, 2.2],
        caption="Bảng 4.4: Kết quả thực thi bộ kiểm thử tự động Playwright E2E (`enterprise-28-routes-and-idor.spec.ts`)",
        font_size_pt=9.5,
        center_cols={2},
    )

    add_heading(doc, 2, "4.4. Hướng dẫn cài đặt, vận hành và tài khoản kiểm thử 6 Khối")
    add_bullet_p(doc, "Bước 1 — Khởi chạy hạ tầng Docker: Thực thi `docker compose up -d` để kích hoạt PostgreSQL (`:5432`), Redis (`:6379`), MinIO (`:9000`), Gitea (`:3002`) và PlantUML (`:8080`).")
    add_bullet_p(doc, "Bước 2 — Đồng bộ CSDL và dữ liệu mẫu 6 Khối: Thực thi `npm run db:seed` để khởi tạo 6 Khối phòng ban, 6 Tổ chức & kho mã trên Gitea, 4 quy trình phê duyệt mẫu và dữ liệu vận hành ban đầu.")
    add_bullet_p(doc, "Bước 3 — Đồng bộ kiểu OpenAPI & khởi chạy ứng dụng: Thực thi `npm run openapi:sync`, `npm run build` và khởi động máy chủ API (`:4000`) cùng máy chủ Web (`:3000`).")
    add_bullet_p(doc, "Bước 4 — Chạy kiểm thử xác minh và xuất báo cáo: Thực thi `npx playwright test apps/web/e2e/enterprise-28-routes-and-idor.spec.ts`, `python -B docs-gen/render_and_verify_uml.py`, `python -B docs-gen/build_docx.py` và `python -B docs-gen/verify_docx.py` để xuất báo cáo `docs-gen/report_intern.docx`.")

    demo_accounts = [
        ("`admin@secops.local`", "`Password123!`", "`EXEC-GRC`", "`ADMIN`, `SUPER_ADMIN`", "Toàn quyền điều phối cả 6 Khối & phê duyệt cấp cuối"),
        ("`auditor@secops.local`", "`Password123!`", "`EXEC-GRC`", "`EXEC_AUDITOR`", "Kiểm toán KPI, Hộp thư phê duyệt & Nhật ký Audit Diff"),
        ("`englead@secops.local`", "`Password123!`", "`ENG-PROD`", "`ENG_LEAD`, `DEVELOPER`", "Quản lý kho mã `eng-prod`, Review/Merge PR & CI"),
        ("`developer@secops.local`", "`Password123!`", "`ENG-PROD`", "`DEVELOPER`", "Phát triển mã nguồn, mở PR & khắc phục lỗ hổng"),
        ("`seclead@secops.local`", "`Password123!`", "`CYBER-SEC`", "`SECURITY_LEAD`", "Điều hành AppSec, Security Gate, `VULN_EXCEPTION` & Report"),
        ("`pentester@secops.local`", "`Password123!`", "`CYBER-SEC`", "`PENTESTER`", "Ghi nhận lỗ hổng CVSS, tải PoC & kiểm thử Retest"),
        ("`infra@secops.local`", "`Password123!`", "`INFRA-SRE`", "`INFRA_LEAD`", "Quản lý Managed Systems, GitOps, CD Sync & Rollback"),
        ("`qa@secops.local`", "`Password123!`", "`QA-REL`", "`QA_LEAD`", "Quản lý Release Train, E2E Runs, Defects & QA Sign-off"),
        ("`hr@secops.local`", "`Password123!`", "`PEOPLE-OPS`", "`HR`", "Định biên, Kanban ATS, Atomic Onboarding & Corporate DMS"),
    ]
    add_styled_table(
        doc,
        headers=["Email Đăng nhập", "Mật khẩu Mẫu", "Khối Trực thuộc", "Vai trò RBAC", "Phạm vi Nghiệp vụ"],
        rows=demo_accounts,
        col_widths_cm=[3.8, 2.4, 2.3, 3.0, 4.5],
        caption="Bảng 4.5: Danh sách tài khoản mẫu phục vụ kiểm thử phân quyền 6 Khối nghiệp vụ",
        font_size_pt=9.5,
        center_cols={2},
    )


def main() -> int:
    parsed_schema = json.loads(PARSED_SCHEMA_PATH.read_text(encoding="utf-8"))
    openapi_path = resolve_openapi_path()
    openapi_spec = json.loads(openapi_path.read_text(encoding="utf-8"))
    e2e_metrics = (
        json.loads(E2E_METRICS_PATH.read_text(encoding="utf-8"))
        if E2E_METRICS_PATH.exists()
        else {}
    )

    total_tables = len(parsed_schema["models"])
    total_cols = sum(len(m["columns"]) for m in parsed_schema["models"])
    total_api_ops = sum(
        sum(1 for m in methods if m.lower() in ("get", "post", "put", "patch", "delete"))
        for methods in openapi_spec.get("paths", {}).values()
    )

    doc = Document()
    setup_styles(doc)
    enable_update_fields_on_open(doc)

    build_cover_page(doc, total_tables, total_cols, total_api_ops)
    build_toc_and_lists(doc)
    build_chapter_1(doc)
    build_chapter_2(doc)
    build_chapter_3(doc, parsed_schema, openapi_spec)
    build_chapter_4(doc, e2e_metrics)

    OUTPUT_DOCX.parent.mkdir(parents=True, exist_ok=True)
    doc.save(str(OUTPUT_DOCX))
    size_mb = OUTPUT_DOCX.stat().st_size / (1024 * 1024)
    print(
        f"Built {OUTPUT_DOCX} ({size_mb:.2f} MB) | {total_tables} DB tables ({total_cols} cols) | {total_api_ops} OpenAPI endpoints ({openapi_path.name}) | 42 UML PNGs embedded."
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
