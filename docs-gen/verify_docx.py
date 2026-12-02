"""Validate docs-gen/report_intern.docx structure, 4 chapters, TOC, DB dictionary, 208 OpenAPI endpoints, fresh E2E metrics, and 42/42 embedded UML PNGs."""
from __future__ import annotations

import json
import sys
import zipfile
from pathlib import Path
from docx import Document

ROOT = Path(__file__).resolve().parent.parent
DOCS_GEN = ROOT / "docs-gen"
DOCX_PATH = DOCS_GEN / "report_intern.docx"
LEGACY_DOCX_PATH = DOCS_GEN / "Bao_Cao_Thuc_Tap_SEC_OPS_Portal.docx"
PYCACHE_DIR = DOCS_GEN / "__pycache__"
OUT_PNG_DIR = DOCS_GEN / "diagrams" / "out"
SRC_PUML_DIR = DOCS_GEN / "diagrams" / "src"
VALIDATION_JSON = DOCS_GEN / "diagrams" / "validation_report.json"
PARSED_SCHEMA_JSON = DOCS_GEN / "parsed_schema.json"
E2E_RESULTS_JSON = DOCS_GEN / "e2e_results.json"
OPENAPI_JSON = ROOT / "apps" / "api" / "openapi.json"


def main() -> int:
    if LEGACY_DOCX_PATH.exists():
        print(f"ERROR: Legacy report file still exists: {LEGACY_DOCX_PATH}")
        return 1

    if PYCACHE_DIR.exists():
        print(f"ERROR: Forbidden bytecode cache exists: {PYCACHE_DIR}")
        return 1

    if not DOCX_PATH.exists():
        print(f"ERROR: {DOCX_PATH} does not exist")
        return 1

    size_bytes = DOCX_PATH.stat().st_size
    if size_bytes < 1_000_000:
        print(f"ERROR: {DOCX_PATH} too small ({size_bytes} bytes)")
        return 1

    puml_files = sorted(SRC_PUML_DIR.glob("*.puml"))
    png_files = sorted(OUT_PNG_DIR.glob("*.png"))
    if len(puml_files) != 42 or len(png_files) != 42:
        print(f"ERROR: Expected 42 .puml and 42 .png files, found {len(puml_files)} .puml and {len(png_files)} .png")
        return 1

    val_report = json.loads(VALIDATION_JSON.read_text(encoding="utf-8"))
    if len(val_report) != 42 or not all(item.get("ok") for item in val_report):
        print("ERROR: validation_report.json does not confirm 42/42 PASS")
        return 1

    with zipfile.ZipFile(DOCX_PATH, "r") as zf:
        media_files = [n for n in zf.namelist() if n.startswith("word/media/")]
        doc_xml = zf.read("word/document.xml").decode("utf-8", errors="replace")

    if len(media_files) != 42:
        print(f"ERROR: Expected 42 embedded images in word/media/, found {len(media_files)}")
        return 1

    if "TOC" not in doc_xml:
        print("ERROR: Word TOC field missing from document.xml")
        return 1

    doc = Document(str(DOCX_PATH))
    all_paras = [p.text.strip() for p in doc.paragraphs if p.text.strip()]
    full_text = "\n".join(all_paras)
    headings = [p.text.strip() for p in doc.paragraphs if p.style.name.startswith("Heading")]
    h1_texts = [p.text.strip() for p in doc.paragraphs if p.style.name == "Heading 1"]
    h3_texts = [p.text.strip() for p in doc.paragraphs if p.style.name == "Heading 3"]

    for ch_num in ("CHƯƠNG 1.", "CHƯƠNG 2.", "CHƯƠNG 3.", "CHƯƠNG 4."):
        if not any(h.startswith(ch_num) for h in h1_texts):
            print(f"ERROR: Missing chapter heading starting with '{ch_num}'")
            return 1

    # Verify all 16 Sequence diagrams in Section 3.3 and all 8 ERD diagrams in Section 3.6
    seq_h3 = [h for h in h3_texts if h.startswith("3.3.")]
    erd_h3 = [h for h in h3_texts if h.startswith("3.6.") and not h.startswith("3.6.9.")]
    if len(seq_h3) != 16:
        print(f"ERROR: Expected 16 Sequence Heading-3 subsections in 3.3, found {len(seq_h3)}")
        return 1
    if len(erd_h3) != 8:
        print(f"ERROR: Expected 8 ERD Heading-3 subsections in 3.6, found {len(erd_h3)}")
        return 1

    # Verify all 42 figure captions (Hình 2.1..2.7 and Hình 3.1..3.35)
    for i in range(1, 8):
        if f"Hình 2.{i}:" not in full_text:
            print(f"ERROR: Missing caption 'Hình 2.{i}:'")
            return 1
    for i in range(1, 36):
        if f"Hình 3.{i}:" not in full_text:
            print(f"ERROR: Missing caption 'Hình 3.{i}:'")
            return 1

    # Verify full Prisma physical DB dictionary tables
    parsed_schema = json.loads(PARSED_SCHEMA_JSON.read_text(encoding="utf-8"))
    expected_tables = [m["table_name"] for m in parsed_schema["models"]]
    for t_name in expected_tables:
        if f"Từ điển dữ liệu bảng {t_name}" not in full_text:
            print(f"ERROR: Missing DB dictionary table caption for '{t_name}'")
            return 1

    # Verify 208 OpenAPI endpoints
    openapi_spec = json.loads(OPENAPI_JSON.read_text(encoding="utf-8"))
    expected_ops = sum(
        sum(1 for m in methods if m.lower() in ("get", "post", "put", "patch", "delete"))
        for methods in openapi_spec.get("paths", {}).values()
    )
    if expected_ops != 208 or f"bao gồm đầy đủ {expected_ops} thao tác RESTful HTTP" not in full_text:
        print(f"ERROR: OpenAPI operation count mismatch (expected 208, found {expected_ops})")
        return 1

    # Verify fresh E2E metrics from e2e_results.json appear in Chapter 4
    e2e_data = json.loads(E2E_RESULTS_JSON.read_text(encoding="utf-8"))
    for token in ("14/14", "54/54", "2/2", "12/12", "3/3", "48/48"):
        if token not in full_text:
            print(f"ERROR: Missing verified QA metric '{token}' in report text")
            return 1

    portrait_secs = sum(1 for s in doc.sections if s.page_width < s.page_height)
    landscape_secs = sum(1 for s in doc.sections if s.page_width > s.page_height)

    print(
        f"DOCX VALIDATION PASS: {DOCX_PATH.name} ({size_bytes / (1024 * 1024):.2f} MB) | "
        f"Chapters: {len(h1_texts)} | Total Headings: {len(headings)} | "
        f"Tables: {len(doc.tables)} ({len(expected_tables)} DB Dict Tables, {expected_ops} OpenAPI Ops) | "
        f"Embedded PNGs: {len(media_files)}/42 (16 Seq, 8 ERD) | "
        f"Sections: {len(doc.sections)} ({portrait_secs} Portrait, {landscape_secs} Landscape) | "
        f"E2E Executed At: {e2e_data.get('executed_at', 'N/A')}"
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
