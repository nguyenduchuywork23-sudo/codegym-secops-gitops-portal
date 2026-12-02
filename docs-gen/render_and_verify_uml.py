"""Render all 42 strict UML 2.5 PlantUML (.puml) files via http://localhost:8080/png/... and verify 100% UML_RULES.md compliance."""
from __future__ import annotations

import http.client
import json
import os
import re
import socket
import sys
import time
import urllib.error
import urllib.request
import zlib
from collections import Counter
from io import BytesIO
from pathlib import Path
from PIL import Image

Image.MAX_IMAGE_PIXELS = None

ROOT = Path(__file__).resolve().parent.parent
SRC_DIR = ROOT / "docs-gen" / "diagrams" / "src"
OUT_DIR = ROOT / "docs-gen" / "diagrams" / "out"
REPORT_JSON = ROOT / "docs-gen" / "diagrams" / "validation_report.json"

NO_PROXY_OPENER = urllib.request.build_opener(urllib.request.ProxyHandler({}))

REQUIRED_42_FILES = [
    # 07 Use Case Diagrams
    "01_uc_general.puml",
    "02_uc_exec_grc.puml",
    "03_uc_eng_prod.puml",
    "04_uc_cyber_sec.puml",
    "05_uc_infra_sre.puml",
    "06_uc_qa_rel.puml",
    "07_uc_people_ops.puml",
    # 04 Swimlane Activity Diagrams
    "08_act_hiring_to_onboarding.puml",
    "09_act_gitops_ci_secgate.puml",
    "10_act_vuln_retest_exception.puml",
    "11_act_qa_signoff_prod_cd.puml",
    # 16 Decomposed Crisp Sequence Diagrams
    "seq_01_auth_local_and_2fa.puml",
    "seq_02_oauth2_sso_and_refresh_rotation.puml",
    "seq_03_rbac_dept_acl_guard.puml",
    "seq_04_eng_repo_commit_and_pr.puml",
    "seq_05_gitea_webhook_cicd_pipeline.puml",
    "seq_06_eng_pr_merge_security_gate.puml",
    "seq_07_sec_vuln_report_and_poc.puml",
    "seq_08_sec_vuln_exception_approval.puml",
    "seq_09_sec_report_export_to_dms.puml",
    "seq_10_qa_test_run_and_signoff.puml",
    "seq_11_infra_gated_cd_sync.puml",
    "seq_12_infra_one_click_rollback.puml",
    "seq_13_people_requisition_and_offer.puml",
    "seq_14_people_atomic_onboarding.puml",
    "seq_15_dms_versioning_and_publish.puml",
    "seq_16_dms_gitea_handbook_sync.puml",
    # 05 State Machine Diagrams
    "20_state_candidate.puml",
    "21_state_vulnerability.puml",
    "22_state_cicd_pipeline.puml",
    "23_state_document_version.puml",
    "24_state_approval_request.puml",
    # 01 Component & Deployment Architecture Diagram
    "25_arch_component_deployment.puml",
    # 01 Domain & Core Class Diagram
    "26_class_core_and_domains.puml",
    # 08 Decomposed Crisp Crow's Foot ERD Diagrams
    "erd_01_master_architecture_overview.puml",
    "erd_02_core_iam_and_departments.puml",
    "erd_03_rbac_acl_and_audit.puml",
    "erd_04_polymorphic_approval_engine.puml",
    "erd_05_gitops_cicd_and_infra.puml",
    "erd_06_qa_release_management.puml",
    "erd_07_cybersec_vuln_tracker.puml",
    "erd_08_people_ats_storage_dms.puml",
]

STALE_PREFIXES = (
    "12_seq_",
    "13_seq_",
    "14_seq_",
    "15_seq_",
    "16_seq_",
    "17_seq_",
    "18_seq_",
    "19_seq_",
    "27_erd_",
    "28_erd_",
    "29_erd_",
)

PLANTUML_ALPHABET = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_"


def encode_plantuml_deflate(text: str) -> str:
    compressed = zlib.compress(text.encode("utf-8"), 9)[2:-4]
    res = []
    for i in range(0, len(compressed), 3):
        b1 = compressed[i]
        b2 = compressed[i + 1] if i + 1 < len(compressed) else 0
        b3 = compressed[i + 2] if i + 2 < len(compressed) else 0
        c1 = b1 >> 2
        c2 = ((b1 & 0x3) << 4) | (b2 >> 4)
        c3 = ((b2 & 0xF) << 2) | (b3 >> 6)
        c4 = b3 & 0x3F
        res.append(PLANTUML_ALPHABET[c1 & 0x3F])
        res.append(PLANTUML_ALPHABET[c2 & 0x3F])
        res.append(PLANTUML_ALPHABET[c3 & 0x3F])
        res.append(PLANTUML_ALPHABET[c4 & 0x3F])
    return "".join(res)


def resolve_plantuml_server() -> str:
    candidates = []
    if os.environ.get("PLANTUML_SERVER_URL"):
        candidates.append(os.environ["PLANTUML_SERVER_URL"].rstrip("/"))
    candidates.append("http://localhost:8080")
    candidates.append("http://127.0.0.1:8080")
    try:
        host_ip = socket.gethostbyname(socket.gethostname())
        if host_ip and host_ip != "127.0.0.1":
            candidates.append(f"http://{host_ip}:8080")
    except Exception:
        pass

    probe_suffix = "/png/SyfFKj2rKt3CoKnELR1Io4ZDoSa70000"
    for url in candidates:
        try:
            req = urllib.request.Request(f"{url}{probe_suffix}", method="GET")
            with NO_PROXY_OPENER.open(req, timeout=5) as resp:
                body = resp.read()
                if resp.status == 200 and body.startswith(b"\x89PNG"):
                    return url
        except Exception:
            continue
    raise RuntimeError("PlantUML server not reachable on port 8080")


def fetch_rendered(server_url: str, puml_text: str, fmt: str) -> tuple[int, dict, bytes]:
    encoded = encode_plantuml_deflate(puml_text)
    get_url = f"{server_url}/{fmt}/{encoded}"
    if len(get_url) < 7500:
        for attempt in range(3):
            try:
                req = urllib.request.Request(get_url, headers={"Connection": "close"}, method="GET")
                with NO_PROXY_OPENER.open(req, timeout=90) as resp:
                    return resp.status, dict(resp.headers), resp.read()
            except urllib.error.HTTPError as e:
                if e.code not in (414, 400):
                    return e.code, dict(e.headers), e.read()
                break
            except (urllib.error.URLError, http.client.HTTPException, OSError):
                time.sleep(0.4 * (attempt + 1))

    post_url = f"{server_url}/{fmt}"
    last_exc: Exception | None = None
    for attempt in range(3):
        try:
            req = urllib.request.Request(
                post_url,
                data=puml_text.encode("utf-8"),
                headers={"Content-Type": "text/plain; charset=utf-8", "Connection": "close"},
                method="POST",
            )
            with NO_PROXY_OPENER.open(req, timeout=90) as resp:
                return resp.status, dict(resp.headers), resp.read()
        except urllib.error.HTTPError as e:
            return e.code, dict(e.headers), e.read()
        except (urllib.error.URLError, http.client.HTTPException, OSError) as e:
            last_exc = e
            time.sleep(0.5 * (attempt + 1))
    if last_exc:
        raise last_exc
    raise RuntimeError(f"Failed to render {fmt}")


def validate_uml_rules(puml_name: str, text: str) -> list[str]:
    issues: list[str] = []
    if "\ufffd" in text or "\u25a1" in text:
        issues.append("Broken UTF-8 replacement character detected in .puml source")

    required_headers = [
        "skinparam dpi 220",
        "skinparam backgroundColor #FFFFFF",
        "skinparam shadowing false",
        "skinparam roundcorner 4",
        'skinparam defaultFontName "DejaVu Sans"',
        "skinparam defaultFontSize 12",
        "skinparam packageStyle rectangle",
        "skinparam classAttributeIconSize 0",
        "skinparam sequenceMessageAlign center",
        "skinparam responseMessageBelowArrow true",
    ]
    for h in required_headers:
        if h not in text:
            issues.append(f"Missing boilerplate header line: '{h}'")
    if not re.search(r"skinparam\s+maxMessageSize\s+(?:140|180)\b", text):
        issues.append("Missing 'skinparam maxMessageSize 140' or '180'")

    is_uc = "_uc_" in puml_name
    is_seq = "_seq_" in puml_name or puml_name.startswith("seq_")
    is_erd = "_erd_" in puml_name or puml_name.startswith("erd_")
    is_uc_or_seq = is_uc or is_seq

    if is_uc_or_seq and "skinparam linetype ortho" in text:
        issues.append("linetype ortho must be omitted on Use Case and Sequence diagrams")
    if not is_uc_or_seq and "skinparam linetype ortho" not in text:
        issues.append("Missing skinparam linetype ortho")

    if is_uc:
        if "left to right direction" not in text:
            issues.append("Use Case missing 'left to right direction'")
        if 'rectangle "Hệ thống Enterprise SEC-OPS, GitOps & GRC Portal"' not in text:
            issues.append("Use Case boundary title mismatch")
        actors = set(re.findall(r'actor\s+"[^"]+"\s+as\s+(\w+)', text))
        usecases = set(re.findall(r'usecase\s+"[^"]+"\s+as\s+(\w+)', text))
        for line in text.splitlines():
            s = line.strip()
            if not s or s.startswith("'") or s.startswith("@"):
                continue
            m_arrow = re.match(r"^(\w+)\s*(<?[-.]+>?\|?>?)\s*(\w+)", s)
            if m_arrow:
                lhs, op, rhs = m_arrow.group(1), m_arrow.group(2), m_arrow.group(3)
                if (lhs in actors and rhs in usecases) or (lhs in usecases and rhs in actors):
                    if op != "--":
                        issues.append(f"Actor-UseCase link must be '--', found '{op}': {s}")
                if lhs in actors and rhs in actors and op != "--|>":
                    issues.append(f"Actor generalization must be '--|>', found '{op}': {s}")
                if lhs in usecases and rhs in usecases:
                    if "<<include>>" not in s and "<<extend>>" not in s:
                        issues.append(f"Chained UseCase without include/extend: {s}")
                    if op != "..>":
                        issues.append(f"Include/extend must use '..>', found '{op}': {s}")

    elif is_seq:
        if 'autonumber "<b>[00]"' not in text:
            issues.append('Sequence missing autonumber "<b>[00]"')
        for kw in ("actor ", "boundary ", "control ", "entity ", "database "):
            if kw not in text:
                issues.append(f"Sequence missing stereotype '{kw.strip()}'")
        act_counts: Counter[str] = Counter()
        deact_counts: Counter[str] = Counter()
        for line in text.splitlines():
            s = line.strip()
            if not s or s.startswith("'"):
                continue
            m_act = re.match(r"^activate\s+(\w+)$", s)
            if m_act:
                act_counts[m_act.group(1)] += 1
            m_deact = re.match(r"^deactivate\s+(\w+)$", s)
            if m_deact:
                deact_counts[m_deact.group(1)] += 1
            m_solid = re.match(r"^(\w+)\s*->\s*(\w+)\s*:\s*(.*)$", s)
            if m_solid and re.search(r"\bHTTP\s+[245]\d\d\b", m_solid.group(3)):
                issues.append(f"HTTP response must use dashed '-->': {s}")
        if act_counts != deact_counts:
            issues.append(f"Unbalanced activate/deactivate: {dict(act_counts)} vs {dict(deact_counts)}")
        if "-->" not in text:
            issues.append("Sequence missing dashed return '-->'")

    elif "_state_" in puml_name:
        if "[*] -->" not in text or "--> [*]" not in text:
            issues.append("State diagram missing '[*] -->' or '--> [*]'")
        for line in text.splitlines():
            s = line.strip()
            if "-->" in s and not s.startswith("'"):
                if ":" not in s:
                    issues.append(f"Transition missing label: {s}")
                else:
                    lbl = s.split(":", 1)[1]
                    if "[" not in lbl or "]" not in lbl or "/" not in lbl:
                        issues.append(f"Transition must match 'event [guard] / action': {s}")

    elif "_act_" in puml_name:
        for tok in ("start", "stop", "if (", "fork", "fork again", "end fork"):
            if tok not in text:
                issues.append(f"Activity diagram missing '{tok}'")
        if len(re.findall(r"^\|[^|]+\|", text, re.MULTILINE)) < 2:
            issues.append("Activity diagram missing vertical swimlanes")

    elif "_class_" in puml_name:
        for tok in ("--|>", "..|>", "*--", "o--", "-->", "..>"):
            if tok not in text:
                issues.append(f"Class diagram missing relationship '{tok}'")
        for vis in ("+", "-", "#"):
            if vis not in text:
                issues.append(f"Class diagram missing visibility '{vis}'")

    elif is_erd:
        for tok in ("hide circle", "entity ", "<<PK>>", "<<FK>>"):
            if tok not in text:
                issues.append(f"ERD missing '{tok}'")
        if "--o{" not in text and "--|{" not in text:
            issues.append("ERD missing Crow's Foot cardinality ('--o{' or '--|{')")

    elif "_arch_" in puml_name:
        for tok in ("node ", "artifact ", "component ", "database "):
            if tok not in text:
                issues.append(f"Architecture diagram missing '{tok.strip()}'")

    return issues


def main() -> int:
    assert len(REQUIRED_42_FILES) == 42, f"Expected 42 canonical files, got {len(REQUIRED_42_FILES)}"

    server_url = resolve_plantuml_server()
    print(f"Using PlantUML Server: {server_url}")
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    # Confirm ZERO stale 12_seq_*..19_seq_* or 27_erd_*..29_erd_* files remain
    stale_src = [p.name for p in SRC_DIR.iterdir() if p.name.startswith(STALE_PREFIXES)]
    stale_out = [p.name for p in OUT_DIR.iterdir() if p.name.startswith(STALE_PREFIXES)]
    if stale_src or stale_out:
        print(f"ERROR: Stale superseded files remain! src={stale_src}, out={stale_out}")
        return 1

    missing = [f for f in REQUIRED_42_FILES if not (SRC_DIR / f).exists()]
    if missing:
        print(f"ERROR: Missing required .puml files: {missing}")
        return 1

    extra_src = sorted(set(p.name for p in SRC_DIR.glob("*.puml")) - set(REQUIRED_42_FILES))
    if extra_src:
        print(f"ERROR: Unexpected extra .puml files in {SRC_DIR}: {extra_src}")
        return 1

    results = []
    any_error = False

    for fname in REQUIRED_42_FILES:
        puml_path = SRC_DIR / fname
        text = puml_path.read_text(encoding="utf-8")
        rule_issues = validate_uml_rules(fname, text)

        png_status, png_headers, png_bytes = fetch_rendered(server_url, text, "png")
        time.sleep(0.05)
        svg_status, svg_headers, svg_bytes = fetch_rendered(server_url, text, "svg")
        time.sleep(0.05)
        svg_text = svg_bytes.decode("utf-8", errors="replace")

        render_errors = []
        if png_status != 200:
            render_errors.append(f"PNG HTTP {png_status}")
        if svg_status != 200:
            render_errors.append(f"SVG HTTP {svg_status}")
        if not png_bytes.startswith(b"\x89PNG\r\n\x1a\n"):
            render_errors.append("Invalid PNG header signature")
        for hk, hv in png_headers.items():
            if hk.lower() == "x-plantuml-diagram-error" or "error" in hk.lower():
                render_errors.append(f"{hk}: {hv}")
        if "Syntax Error?" in svg_text or "Cannot decode" in svg_text:
            render_errors.append("PlantUML Syntax Error banner detected in rendered SVG")
        if "\ufffd" in svg_text or "\u25a1" in svg_text:
            render_errors.append("Broken UTF-8 character detected in rendered SVG")

        out_png = OUT_DIR / f"{puml_path.stem}.png"
        out_png.write_bytes(png_bytes)

        with Image.open(BytesIO(png_bytes)) as img:
            width, height = img.size

        if width >= 16380 or height >= 16380:
            render_errors.append(f"Image clipped at PlantUML limit ({width}x{height})")

        aspect_ratio = round(width / max(height, 1), 2)
        needs_landscape = aspect_ratio > 1.35
        ok = not rule_issues and not render_errors and width > 250 and height > 150
        if not ok:
            any_error = True

        entry = {
            "file": fname,
            "png": out_png.name,
            "width": width,
            "height": height,
            "aspect_ratio": aspect_ratio,
            "needs_landscape": needs_landscape,
            "size_kb": round(len(png_bytes) / 1024, 1),
            "rule_issues": rule_issues,
            "render_errors": render_errors,
            "ok": ok,
        }
        results.append(entry)
        status_str = "PASS" if ok else "FAIL"
        orient_str = "LANDSCAPE" if needs_landscape else "PORTRAIT "
        print(
            f"[{status_str}] {fname:40s} -> {width:5d}x{height:<5d} (AR {aspect_ratio:4.2f} {orient_str}, {entry['size_kb']:6.1f} KB)"
            + (f" | ERRORS: {rule_issues + render_errors}" if not ok else "")
        )

    expected_pngs = {f"{Path(f).stem}.png" for f in REQUIRED_42_FILES}
    extra_out = sorted(set(p.name for p in OUT_DIR.glob("*.png")) - expected_pngs)
    if extra_out:
        print(f"ERROR: Unexpected extra .png files in {OUT_DIR}: {extra_out}")
        any_error = True

    REPORT_JSON.write_text(json.dumps(results, indent=2, ensure_ascii=False), encoding="utf-8")
    landscape_cnt = sum(1 for r in results if r["needs_landscape"])
    portrait_cnt = len(results) - landscape_cnt
    print(
        f"\nRendered & verified {len(results)}/42 diagrams ({portrait_cnt} Portrait, {landscape_cnt} Landscape) -> {'100% ALL PASS' if not any_error else 'FAILED'}"
    )
    return 1 if any_error else 0


if __name__ == "__main__":
    sys.exit(main())
