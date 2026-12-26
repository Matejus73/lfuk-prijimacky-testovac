#!/usr/bin/env python3
"""Build word/block bounding-box cache and search index for study-materials PDFs.

Outputs (all inside study-materials/.bbox-cache/, which is gitignored):
  - <materialId>.json   Normalized [0..1] block + word bounding boxes per page
  - _index.json         Summary metadata per processed material
  - _search_index.json  Compact diacritic-insensitive token -> (materialIdx, page[]) index

For clean text PDFs, native coordinates are extracted via `pdftotext -bbox-layout`.
For scanned/partial PDFs (or pages with broken/fragmented text layers such as `bio-6`),
pages are rendered via `pdftoppm` and OCR'd via `tesseract` using the Slovak model
(`slk.traineddata`, preferring `tessdata_best`).

Double-page spread PDFs (`isSpread: true`) are split at the gutter during OCR so lines
from left and right book pages are never merged together.
"""

from __future__ import annotations

import argparse
import concurrent.futures
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
import unicodedata
import xml.etree.ElementTree as ET
from pathlib import Path
from typing import Any

from PIL import Image

REPO_ROOT = Path(__file__).resolve().parent.parent
CATALOG_PATH = REPO_ROOT / "src" / "data" / "studyCatalog.json"
BIO_LINKS_PATH = REPO_ROOT / "src" / "data" / "studyLinksBio.json"
CHEM_LINKS_PATH = REPO_ROOT / "src" / "data" / "studyLinksChem.json"
STUDY_DIR = REPO_ROOT / "study-materials"
TEXT_CACHE_INDEX_PATH = STUDY_DIR / ".text-cache" / "_index.json"
DEFAULT_OUT_DIR = STUDY_DIR / ".bbox-cache"
DEFAULT_TESSDATA_DIR = DEFAULT_OUT_DIR / "tessdata"

XHTML_NS = "{http://www.w3.org/1999/xhtml}"
# Strip XML 1.0 illegal control characters occasionally emitted by pdftotext
ILLEGAL_XML_RE = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")
TOKEN_RE = re.compile(r"[a-z0-9]+")


def round4(value: float) -> float:
    return round(value, 4)


def clamp01(value: float) -> float:
    if value < 0.0:
        return 0.0
    if value > 1.0:
        return 1.0
    return value


def normalize_box(
    x0: float, y0: float, x1: float, y1: float, width: float, height: float
) -> tuple[float, float, float, float] | None:
    if width <= 0 or height <= 0:
        return None
    nx0 = clamp01(x0 / width)
    ny0 = clamp01(y0 / height)
    nx1 = clamp01(x1 / width)
    ny1 = clamp01(y1 / height)
    if nx1 <= nx0 or ny1 <= ny0:
        return None
    x = round4(nx0)
    y = round4(ny0)
    w = round4(min(1.0 - x, nx1 - nx0))
    h = round4(min(1.0 - y, ny1 - ny0))
    if w <= 0.0 or h <= 0.0:
        return None
    return x, y, w, h


def strip_diacritics_lower(text: str) -> str:
    nfd = unicodedata.normalize("NFD", text)
    stripped = "".join(ch for ch in nfd if unicodedata.category(ch) != "Mn")
    return stripped.lower()


def extract_tokens(text: str) -> list[str]:
    norm = strip_diacritics_lower(text)
    return [tok for tok in TOKEN_RE.findall(norm) if len(tok) >= 2 and len(tok) <= 48]


def atomic_write_json(path: Path, data: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp_path = path.with_suffix(path.suffix + ".tmp")
    with tmp_path.open("w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, separators=(",", ":"))
    os.replace(tmp_path, path)


def load_catalog() -> list[dict[str, Any]]:
    return json.loads(CATALOG_PATH.read_text(encoding="utf-8"))


def load_text_cache_kinds() -> dict[str, str]:
    if not TEXT_CACHE_INDEX_PATH.exists():
        return {}
    entries = json.loads(TEXT_CACHE_INDEX_PATH.read_text(encoding="utf-8"))
    if isinstance(entries, list):
        return {e["relativePath"]: e.get("kind", "UNKNOWN") for e in entries if "relativePath" in e}
    if isinstance(entries, dict):
        return {e["relativePath"]: e.get("kind", "UNKNOWN") for e in entries.values() if "relativePath" in e}
    return {}


def load_used_material_ids() -> set[str]:
    used: set[str] = set()
    for p in (BIO_LINKS_PATH, CHEM_LINKS_PATH):
        if not p.exists():
            continue
        data = json.loads(p.read_text(encoding="utf-8"))
        for arr in data.values():
            for link in arr:
                mid = link.get("materialId")
                if mid:
                    used.add(mid)
    return used


def is_fragmented_page_words(words: list[dict[str, Any]]) -> bool:
    """Detect broken OCR text layers where words are split into single glyphs."""
    if not words:
        return True
    if len(words) < 40:
        return False
    lengths = [len(w["t"]) for w in words]
    avg_len = sum(lengths) / len(lengths)
    single_ratio = sum(1 for ln in lengths if ln == 1) / len(lengths)
    return avg_len < 2.2 and single_ratio > 0.55


def parse_pdftotext_bbox_page(
    pdf_path: Path, page_num: int, timeout: int = 45
) -> dict[str, Any]:
    proc = subprocess.run(
        [
            "pdftotext",
            "-bbox-layout",
            "-f",
            str(page_num),
            "-l",
            str(page_num),
            str(pdf_path),
            "-",
        ],
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        timeout=timeout,
    )
    if proc.returncode != 0:
        raise RuntimeError(f"pdftotext failed on {pdf_path} p.{page_num}: {proc.stderr.strip()}")

    cleaned_xml = ILLEGAL_XML_RE.sub("", proc.stdout)
    try:
        root = ET.fromstring(cleaned_xml)
    except ET.ParseError as exc:
        raise RuntimeError(f"Invalid bbox XML on {pdf_path} p.{page_num}: {exc}") from exc

    page_el = root.find(f".//{XHTML_NS}page")
    if page_el is None:
        return {
            "page": page_num,
            "width": 0,
            "height": 0,
            "source": "empty",
            "blocks": [],
        }

    width = float(page_el.attrib.get("width", "0"))
    height = float(page_el.attrib.get("height", "0"))

    blocks: list[dict[str, Any]] = []
    for block_el in page_el.iter(f"{XHTML_NS}block"):
        bx0 = float(block_el.attrib.get("xMin", "0"))
        by0 = float(block_el.attrib.get("yMin", "0"))
        bx1 = float(block_el.attrib.get("xMax", "0"))
        by1 = float(block_el.attrib.get("yMax", "0"))

        words: list[dict[str, Any]] = []
        lines_text: list[str] = []
        for line_el in block_el.findall(f"{XHTML_NS}line"):
            line_words: list[str] = []
            for word_el in line_el.findall(f"{XHTML_NS}word"):
                text = (word_el.text or "").strip()
                if not text:
                    continue
                wx0 = float(word_el.attrib.get("xMin", "0"))
                wy0 = float(word_el.attrib.get("yMin", "0"))
                wx1 = float(word_el.attrib.get("xMax", "0"))
                wy1 = float(word_el.attrib.get("yMax", "0"))
                nb = normalize_box(wx0, wy0, wx1, wy1, width, height)
                if nb is None:
                    continue
                wx, wy, ww, wh = nb
                words.append({"x": wx, "y": wy, "w": ww, "h": wh, "t": text})
                line_words.append(text)
            if line_words:
                lines_text.append(" ".join(line_words))

        if not words:
            continue
        bb = normalize_box(bx0, by0, bx1, by1, width, height)
        if bb is None:
            min_x = min(w["x"] for w in words)
            min_y = min(w["y"] for w in words)
            max_x = max(w["x"] + w["w"] for w in words)
            max_y = max(w["y"] + w["h"] for w in words)
            bb = (round4(min_x), round4(min_y), round4(max_x - min_x), round4(max_y - min_y))
        bx, by, bw, bh = bb
        blocks.append(
            {
                "x": bx,
                "y": by,
                "w": bw,
                "h": bh,
                "text": "\n".join(lines_text),
                "words": words,
            }
        )

    return {
        "page": page_num,
        "width": round(width, 2),
        "height": round(height, 2),
        "source": "pdftotext" if blocks else "empty",
        "blocks": blocks,
    }


def parse_tesseract_tsv_blocks(
    tsv_text: str,
    crop_offset_x: int,
    full_width: int,
    full_height: int,
    psm_min_conf: float = 15.0,
) -> list[dict[str, Any]]:
    grouped: dict[tuple[int, int], list[dict[str, Any]]] = {}
    lines_map: dict[tuple[int, int, int], list[str]] = {}

    for i, raw_line in enumerate(tsv_text.splitlines()):
        if i == 0:
            continue
        parts = raw_line.split("\t")
        if len(parts) < 12:
            continue
        level = parts[0]
        if level != "5":
            continue
        text = parts[11].strip()
        if not text:
            continue
        try:
            conf = float(parts[10])
            block_num = int(parts[2])
            par_num = int(parts[3])
            line_num = int(parts[4])
            left = int(parts[6])
            top = int(parts[7])
            w_px = int(parts[8])
            h_px = int(parts[9])
        except ValueError:
            continue

        # Filter obvious low-confidence single-character dust/speckle noise
        if conf < psm_min_conf and (len(text) <= 1 or not any(ch.isalnum() for ch in text)):
            continue
        if conf < 0:
            continue

        nb = normalize_box(
            left + crop_offset_x,
            top,
            left + crop_offset_x + w_px,
            top + h_px,
            float(full_width),
            float(full_height),
        )
        if nb is None:
            continue
        wx, wy, ww, wh = nb
        key = (block_num, par_num)
        grouped.setdefault(key, []).append({"x": wx, "y": wy, "w": ww, "h": wh, "t": text})
        lines_map.setdefault((block_num, par_num, line_num), []).append(text)

    blocks: list[dict[str, Any]] = []
    for key in sorted(grouped.keys()):
        words = grouped[key]
        if not words:
            continue
        min_x = min(w["x"] for w in words)
        min_y = min(w["y"] for w in words)
        max_x = max(w["x"] + w["w"] for w in words)
        max_y = max(w["y"] + w["h"] for w in words)
        block_lines = [
            " ".join(lines_map[lk])
            for lk in sorted(k for k in lines_map if k[0] == key[0] and k[1] == key[1])
        ]
        blocks.append(
            {
                "x": round4(min_x),
                "y": round4(min_y),
                "w": round4(min(1.0 - min_x, max_x - min_x)),
                "h": round4(min(1.0 - min_y, max_y - min_y)),
                "text": "\n".join(block_lines),
                "words": words,
            }
        )
    return blocks


def run_tesseract_on_image(
    img_path: Path, tessdata_dir: Path, lang: str, psm: int, timeout: int = 120
) -> str:
    env = os.environ.copy()
    env["OMP_THREAD_LIMIT"] = "1"
    cmd = [
        "tesseract",
        str(img_path),
        "stdout",
        "--tessdata-dir",
        str(tessdata_dir),
        "-l",
        lang,
        "--psm",
        str(psm),
        "-c",
        "tessedit_create_txt=0",
        "-c",
        "tessedit_create_tsv=1",
    ]
    proc = subprocess.run(
        cmd,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        env=env,
        timeout=timeout,
    )
    if proc.returncode != 0:
        raise RuntimeError(f"tesseract failed on {img_path}: {proc.stderr.strip()}")
    return proc.stdout


def ocr_pdf_page(
    pdf_path: Path,
    page_num: int,
    is_spread: bool,
    dpi: int,
    tessdata_dir: Path,
    lang: str,
    psm: int,
) -> dict[str, Any]:
    with tempfile.TemporaryDirectory(prefix="bbox_ocr_") as tmp:
        tmp_dir = Path(tmp)
        prefix = tmp_dir / "page"
        proc = subprocess.run(
            [
                "pdftoppm",
                "-r",
                str(dpi),
                "-gray",
                "-png",
                "-f",
                str(page_num),
                "-l",
                str(page_num),
                "-singlefile",
                str(pdf_path),
                str(prefix),
            ],
            capture_output=True,
            text=True,
            timeout=90,
        )
        if proc.returncode != 0:
            raise RuntimeError(f"pdftoppm failed on {pdf_path} p.{page_num}: {proc.stderr.strip()}")

        png_path = prefix.with_suffix(".png")
        with Image.open(png_path) as im:
            full_w, full_h = im.size
            if is_spread and full_w > full_h * 1.1:
                mid = full_w // 2
                left_path = tmp_dir / "left.png"
                right_path = tmp_dir / "right.png"
                im.crop((0, 0, mid, full_h)).save(left_path)
                im.crop((mid, 0, full_w, full_h)).save(right_path)
                left_tsv = run_tesseract_on_image(left_path, tessdata_dir, lang, psm)
                right_tsv = run_tesseract_on_image(right_path, tessdata_dir, lang, psm)
                blocks = parse_tesseract_tsv_blocks(
                    left_tsv, 0, full_w, full_h
                ) + parse_tesseract_tsv_blocks(right_tsv, mid, full_w, full_h)
            else:
                tsv = run_tesseract_on_image(png_path, tessdata_dir, lang, psm)
                blocks = parse_tesseract_tsv_blocks(tsv, 0, full_w, full_h)

    return {
        "page": page_num,
        "width": full_w,
        "height": full_h,
        "source": "tesseract" if blocks else "empty",
        "blocks": blocks,
    }


def process_page_worker(args: tuple[Any, ...]) -> dict[str, Any]:
    (
        pdf_path_str,
        page_num,
        prefer_ocr,
        is_spread,
        allow_ocr,
        dpi,
        tessdata_dir_str,
        lang,
        psm,
    ) = args
    pdf_path = Path(pdf_path_str)
    tessdata_dir = Path(tessdata_dir_str)

    if prefer_ocr:
        if not allow_ocr:
            return {
                "page": page_num,
                "width": 0,
                "height": 0,
                "source": "pending-ocr",
                "blocks": [],
            }
        return ocr_pdf_page(pdf_path, page_num, is_spread, dpi, tessdata_dir, lang, psm)

    page_data = parse_pdftotext_bbox_page(pdf_path, page_num)
    all_words = [w for b in page_data["blocks"] for w in b["words"]]
    if is_fragmented_page_words(all_words):
        if allow_ocr:
            ocr_data = ocr_pdf_page(pdf_path, page_num, is_spread, dpi, tessdata_dir, lang, psm)
            if ocr_data["blocks"]:
                return ocr_data
        elif not all_words:
            page_data["source"] = "pending-ocr"
        else:
            page_data["source"] = "pdftotext-fragmented"
    return page_data


def summarize_material(data: dict[str, Any], out_path: Path) -> dict[str, Any]:
    pages = data["pages"]
    sources: dict[str, int] = {}
    total_blocks = 0
    total_words = 0
    for p in pages:
        src = p["source"]
        sources[src] = sources.get(src, 0) + 1
        total_blocks += len(p["blocks"])
        total_words += sum(len(b["words"]) for b in p["blocks"])
    return {
        "id": data["materialId"],
        "relativePath": data["relativePath"],
        "source": data["source"],
        "isSpread": data["isSpread"],
        "pageCount": len(pages),
        "totalBlocks": total_blocks,
        "totalWords": total_words,
        "sources": sources,
        "sizeBytes": out_path.stat().st_size if out_path.exists() else 0,
    }


def rebuild_search_index(out_dir: Path, catalog: list[dict[str, Any]]) -> dict[str, Any]:
    material_ids: list[str] = []
    index_summary: list[dict[str, Any]] = []
    postings: dict[str, dict[int, list[int]]] = {}

    for m in catalog:
        mid = m["id"]
        path = out_dir / f"{mid}.json"
        if not path.exists():
            continue
        data = json.loads(path.read_text(encoding="utf-8"))
        m_idx = len(material_ids)
        material_ids.append(mid)
        index_summary.append(summarize_material(data, path))

        for page in data["pages"]:
            p_num = page["page"]
            if not page["blocks"]:
                continue
            seen_on_page: set[str] = set()
            for block in page["blocks"]:
                for tok in extract_tokens(block.get("text", "")):
                    if tok not in seen_on_page:
                        seen_on_page.add(tok)
                        postings.setdefault(tok, {}).setdefault(m_idx, []).append(p_num)

    # Compact format: { "materials": [...], "tokens": { tok: [[mIdx, p1, p2, ...], ...] } }
    compact_tokens: dict[str, list[list[int]]] = {}
    for tok in sorted(postings.keys()):
        by_mat = postings[tok]
        compact_tokens[tok] = [[m_idx, *sorted(pages)] for m_idx, pages in sorted(by_mat.items())]

    search_index = {
        "version": 1,
        "materials": material_ids,
        "tokenCount": len(compact_tokens),
        "tokens": compact_tokens,
    }
    search_path = out_dir / "_search_index.json"
    atomic_write_json(search_path, search_index)

    idx_path = out_dir / "_index.json"
    atomic_write_json(idx_path, index_summary)
    return {
        "materialsIndexed": len(material_ids),
        "uniqueTokens": len(compact_tokens),
        "searchIndexBytes": search_path.stat().st_size,
    }


def parse_page_range(spec: str | None, total_pages: int) -> list[int]:
    if not spec:
        return list(range(1, total_pages + 1))
    pages: set[int] = set()
    for part in spec.split(","):
        part = part.strip()
        if not part:
            continue
        if "-" in part:
            a_s, b_s = part.split("-", 1)
            a = max(1, int(a_s))
            b = min(total_pages, int(b_s))
            pages.update(range(a, b + 1))
        else:
            p = int(part)
            if 1 <= p <= total_pages:
                pages.add(p)
    return sorted(pages)


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Build study-materials bbox cache and search index.")
    parser.add_argument(
        "--scope",
        choices=("used", "textbooks", "all"),
        default="used",
        help="Which materials to process (default: used = 36 materials linked from questions).",
    )
    parser.add_argument("--ids", type=str, default=None, help="Comma-separated material IDs override.")
    parser.add_argument("--pages", type=str, default=None, help="Optional page range (only with single --ids), e.g. 1-5.")
    parser.add_argument("--out-dir", type=Path, default=DEFAULT_OUT_DIR)
    parser.add_argument("--tessdata-dir", type=Path, default=DEFAULT_TESSDATA_DIR)
    parser.add_argument("--lang", type=str, default="slk")
    parser.add_argument("--dpi", type=int, default=220)
    parser.add_argument("--psm", type=int, default=3)
    parser.add_argument("--workers", type=int, default=max(1, min(12, os.cpu_count() or 4)))
    parser.add_argument("--force", action="store_true", help="Reprocess even if cached JSON exists.")
    parser.add_argument(
        "--upgrade-ocr",
        action="store_true",
        help="Reprocess only pages previously marked pending-ocr or pdftotext-fragmented.",
    )
    parser.add_argument("--no-ocr", action="store_true", help="Extract native pdftotext bboxes only; skip OCR.")
    parser.add_argument("--rebuild-index-only", action="store_true")
    parser.add_argument("--dry-run", action="store_true")
    return parser.parse_args()


def find_tessdata_dir(preferred: Path, lang: str) -> Path | None:
    candidates = [
        preferred,
        Path("/usr/share/tesseract-ocr/5/tessdata"),
        Path("/usr/share/tesseract-ocr/4.00/tessdata"),
    ]
    for d in candidates:
        if (d / f"{lang}.traineddata").is_file():
            return d
    return None


def main() -> int:
    args = parse_args()
    catalog = load_catalog()
    out_dir: Path = args.out_dir
    out_dir.mkdir(parents=True, exist_ok=True)

    if args.rebuild_index_only:
        stats = rebuild_search_index(out_dir, catalog)
        print(f"Rebuilt search index: {json.dumps(stats)}")
        return 0

    tesseract_bin = shutil.which("tesseract")
    tessdata_dir = find_tessdata_dir(args.tessdata_dir, args.lang)
    allow_ocr = not args.no_ocr and tesseract_bin is not None and tessdata_dir is not None

    if not args.no_ocr and not allow_ocr:
        print(
            f"[warn] OCR disabled: tesseract={tesseract_bin}, "
            f"{args.lang}.traineddata in {args.tessdata_dir}/system={tessdata_dir}",
            file=sys.stderr,
        )

    kinds = load_text_cache_kinds()
    used_ids = load_used_material_ids()

    if args.ids:
        wanted = {x.strip() for x in args.ids.split(",") if x.strip()}
        materials = [m for m in catalog if m["id"] in wanted]
    elif args.scope == "used":
        materials = [m for m in catalog if m["id"] in used_ids]
    elif args.scope == "textbooks":
        materials = [
            m for m in catalog if m["category"] in ("textbook", "supplement", "textbook-legacy")
        ]
    else:
        materials = list(catalog)

    if args.pages and len(materials) != 1:
        print("--pages requires exactly one material in --ids", file=sys.stderr)
        return 2

    if args.dry_run:
        for m in materials:
            k = kinds.get(m["relativePath"], "UNKNOWN")
            print(f"{m['id']:24s} kind={k:8s} pages={m['pages']:3d} spread={str(m['isSpread']):5s} {m['relativePath']}")
        print(f"Total: {len(materials)} materials, {sum(m['pages'] for m in materials)} pages, allow_ocr={allow_ocr}")
        return 0

    # Process text materials quickly first, then scanned/partial materials
    materials.sort(key=lambda m: (0 if kinds.get(m["relativePath"]) == "TEXT" else 1, m["pages"], m["id"]))

    t_start = time.time()
    processed_count = 0
    skipped_count = 0
    ocr_pages_total = 0
    pdftotext_pages_total = 0
    pending_materials: list[str] = []

    for m in materials:
        mid = m["id"]
        rel_path = m["relativePath"]
        pdf_path = STUDY_DIR / rel_path
        out_path = out_dir / f"{mid}.json"
        if not pdf_path.is_file():
            print(f"[skip] Missing PDF: {mid} ({pdf_path})", file=sys.stderr)
            continue

        kind = kinds.get(rel_path, "UNKNOWN")
        prefer_ocr = kind in ("SCANNED", "PARTIAL") or mid == "bio-6"
        page_nums = parse_page_range(args.pages, m["pages"])

        existing_by_page: dict[int, dict[str, Any]] = {}
        if out_path.exists() and not args.force:
            existing_data = json.loads(out_path.read_text(encoding="utf-8"))
            existing_by_page = {p["page"]: p for p in existing_data.get("pages", [])}
            if args.upgrade_ocr:
                needs_work = [
                    pn
                    for pn in page_nums
                    if pn not in existing_by_page
                    or existing_by_page[pn]["source"] in ("pending-ocr", "pdftotext-fragmented")
                ]
                if not needs_work:
                    skipped_count += 1
                    continue
                target_pages = needs_work
            elif not args.pages:
                skipped_count += 1
                continue
            else:
                target_pages = page_nums
        else:
            target_pages = page_nums

        if prefer_ocr and not allow_ocr and args.no_ocr:
            # Record cleanly as pending-ocr only when requested explicitly? Skip to keep cache clean.
            pending_materials.append(mid)
            print(f"[pending-ocr] {mid} ({kind}, {len(target_pages)}p) — waiting for Tesseract")
            continue

        m_start = time.time()
        tasks = [
            (
                str(pdf_path),
                pn,
                prefer_ocr,
                bool(m["isSpread"]),
                allow_ocr,
                args.dpi,
                str(tessdata_dir or args.tessdata_dir),
                args.lang,
                args.psm,
            )
            for pn in target_pages
        ]

        workers = min(args.workers, max(1, len(tasks)))
        results: list[dict[str, Any]] = []
        if workers == 1:
            for t in tasks:
                results.append(process_page_worker(t))
        else:
            with concurrent.futures.ThreadPoolExecutor(max_workers=workers) as ex:
                future_map = {ex.submit(process_page_worker, t): t[1] for t in tasks}
                done = 0
                for fut in concurrent.futures.as_completed(future_map):
                    res = fut.result()
                    results.append(res)
                    done += 1
                    if prefer_ocr and (done % 10 == 0 or done == len(tasks)):
                        elapsed = time.time() - m_start
                        print(f"  {mid}: {done}/{len(tasks)} pages ({elapsed:.1f}s)", flush=True)

        merged = dict(existing_by_page)
        for res in results:
            merged[res["page"]] = res
        ordered_pages = [merged[pn] for pn in sorted(merged.keys())]

        src_set = {p["source"] for p in ordered_pages if p["source"] not in ("empty",)}
        if not src_set:
            mat_source = "empty"
        elif len(src_set) == 1:
            mat_source = next(iter(src_set))
        else:
            mat_source = "mixed"

        payload = {
            "materialId": mid,
            "relativePath": rel_path,
            "source": mat_source,
            "isSpread": bool(m["isSpread"]),
            "pageCount": len(ordered_pages),
            "pages": ordered_pages,
        }
        atomic_write_json(out_path, payload)

        m_elapsed = time.time() - m_start
        p_ocr = sum(1 for p in results if p["source"] == "tesseract")
        p_txt = sum(1 for p in results if p["source"] == "pdftotext")
        p_words = sum(len(b["words"]) for p in ordered_pages for b in p["blocks"])
        ocr_pages_total += p_ocr
        pdftotext_pages_total += p_txt
        processed_count += 1
        print(
            f"[done] {mid:24s} src={mat_source:12s} pages={len(ordered_pages):3d} "
            f"words={p_words:6d} ocr={p_ocr:3d} txt={p_txt:3d} ({m_elapsed:.1f}s)",
            flush=True,
        )

    idx_stats = rebuild_search_index(out_dir, catalog)
    total_elapsed = time.time() - t_start
    print(
        f"\nFinished in {total_elapsed:.1f}s | processed={processed_count} skipped={skipped_count} "
        f"pending_ocr={len(pending_materials)} ocr_pages={ocr_pages_total} txt_pages={pdftotext_pages_total}"
    )
    print(f"Search index: {json.dumps(idx_stats)}")
    if pending_materials:
        print(f"Pending OCR materials ({len(pending_materials)}): {', '.join(pending_materials)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
