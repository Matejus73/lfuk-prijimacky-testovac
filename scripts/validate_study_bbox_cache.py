#!/usr/bin/env python3
"""Validate study-materials/.bbox-cache/ geometry, coverage, and search index."""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parent.parent
CATALOG_PATH = REPO_ROOT / "src" / "data" / "studyCatalog.json"
BIO_LINKS_PATH = REPO_ROOT / "src" / "data" / "studyLinksBio.json"
CHEM_LINKS_PATH = REPO_ROOT / "src" / "data" / "studyLinksChem.json"
DEFAULT_CACHE_DIR = REPO_ROOT / "study-materials" / ".bbox-cache"

EPS = 1e-4


def check_box(box: dict[str, Any], ctx: str, errors: list[str]) -> None:
    try:
        x = float(box["x"])
        y = float(box["y"])
        w = float(box["w"])
        h = float(box["h"])
    except (KeyError, TypeError, ValueError):
        errors.append(f"{ctx}: invalid box fields {box}")
        return

    if not (-EPS <= x <= 1.0 + EPS and -EPS <= y <= 1.0 + EPS):
        errors.append(f"{ctx}: origin out of bounds ({x}, {y})")
    if w <= 0 or h <= 0:
        errors.append(f"{ctx}: non-positive size ({w}, {h})")
    if x + w > 1.0 + EPS or y + h > 1.0 + EPS:
        errors.append(f"{ctx}: exceeds page bounds x+w={x+w:.4f}, y+h={y+h:.4f}")


def load_used_ids() -> set[str]:
    used: set[str] = set()
    for p in (BIO_LINKS_PATH, CHEM_LINKS_PATH):
        data = json.loads(p.read_text(encoding="utf-8"))
        for arr in data.values():
            for link in arr:
                used.add(link["materialId"])
    return used


def main() -> int:
    parser = argparse.ArgumentParser(description="Validate study-materials bbox cache.")
    parser.add_argument("--cache-dir", type=Path, default=DEFAULT_CACHE_DIR)
    parser.add_argument("--require-used", action="store_true", help="Fail if any of the 36 linked materials is missing.")
    parser.add_argument("--require-no-pending", action="store_true", help="Fail if any page is still pending-ocr or fragmented.")
    args = parser.parse_args()

    cache_dir: Path = args.cache_dir
    catalog = json.loads(CATALOG_PATH.read_text(encoding="utf-8"))
    by_id = {m["id"]: m for m in catalog}
    used_ids = load_used_ids()

    errors: list[str] = []
    warnings: list[str] = []

    index_path = cache_dir / "_index.json"
    search_path = cache_dir / "_search_index.json"
    if not index_path.exists():
        errors.append(f"Missing {index_path}")
        print("\n".join(errors), file=sys.stderr)
        return 1
    if not search_path.exists():
        errors.append(f"Missing {search_path}")
        print("\n".join(errors), file=sys.stderr)
        return 1

    present_ids: set[str] = set()
    total_pages = 0
    total_blocks = 0
    total_words = 0
    total_bytes = 0
    pending_pages = 0
    fragmented_pages = 0
    source_counts: dict[str, int] = {}

    for p in sorted(cache_dir.glob("*.json")):
        if p.name.startswith("_"):
            continue
        mid = p.stem
        present_ids.add(mid)
        total_bytes += p.stat().st_size
        if mid not in by_id:
            errors.append(f"Unknown materialId in cache: {mid}")
            continue
        mat = by_id[mid]
        data = json.loads(p.read_text(encoding="utf-8"))
        pages = data.get("pages", [])
        if len(pages) != mat["pages"]:
            warnings.append(f"{mid}: cached {len(pages)} pages vs catalog {mat['pages']} pages")
        seen_pages: set[int] = set()
        for page in pages:
            pn = page.get("page")
            if not isinstance(pn, int) or pn < 1 or pn > mat["pages"]:
                errors.append(f"{mid}: invalid page number {pn}")
                continue
            if pn in seen_pages:
                errors.append(f"{mid}: duplicate page {pn}")
                continue
            seen_pages.add(pn)
            src = page.get("source", "unknown")
            source_counts[src] = source_counts.get(src, 0) + 1
            if src == "pending-ocr":
                pending_pages += 1
            elif src == "pdftotext-fragmented":
                fragmented_pages += 1
            total_pages += 1
            for b_idx, block in enumerate(page.get("blocks", [])):
                total_blocks += 1
                check_box(block, f"{mid} p.{pn} block[{b_idx}]", errors)
                for w_idx, word in enumerate(block.get("words", [])):
                    total_words += 1
                    if not isinstance(word.get("t"), str) or not word["t"]:
                        errors.append(f"{mid} p.{pn} block[{b_idx}] word[{w_idx}]: empty text")
                    check_box(word, f"{mid} p.{pn} block[{b_idx}] word[{w_idx}]", errors)

    missing_used = sorted(used_ids - present_ids)
    if missing_used:
        msg = f"Missing {len(missing_used)} linked materials: {', '.join(missing_used)}"
        if args.require_used:
            errors.append(msg)
        else:
            warnings.append(msg)

    if pending_pages > 0 or fragmented_pages > 0:
        msg = f"Incomplete pages: pending-ocr={pending_pages}, pdftotext-fragmented={fragmented_pages}"
        if args.require_no_pending:
            errors.append(msg)
        else:
            warnings.append(msg)

    search_data = json.loads(search_path.read_text(encoding="utf-8"))
    s_mats = search_data.get("materials", [])
    tokens = search_data.get("tokens", {})
    if len(s_mats) != len(present_ids):
        errors.append(f"Search index materials count ({len(s_mats)}) != cache files ({len(present_ids)})")
    for tok, entries in tokens.items():
        if not isinstance(entries, list):
            errors.append(f"Invalid postings for token {tok}")
            break
        for row in entries:
            if not row or not (0 <= row[0] < len(s_mats)):
                errors.append(f"Out-of-range materialIdx for token {tok}: {row}")
                break

    summary = {
        "cachedMaterials": len(present_ids),
        "usedMaterialsCovered": f"{len(used_ids - set(missing_used))}/{len(used_ids)}",
        "totalPages": total_pages,
        "totalBlocks": total_blocks,
        "totalWords": total_words,
        "sources": source_counts,
        "cacheSizeMB": round(total_bytes / (1024 * 1024), 2),
        "searchTokens": len(tokens),
        "searchIndexKB": round(search_path.stat().st_size / 1024, 1),
        "errors": len(errors),
        "warnings": len(warnings),
    }
    print(json.dumps(summary, indent=2))
    for w in warnings:
        print(f"WARN: {w}")
    for e in errors[:25]:
        print(f"ERROR: {e}", file=sys.stderr)
    if len(errors) > 25:
        print(f"... and {len(errors) - 25} more errors", file=sys.stderr)
    return 1 if errors else 0


if __name__ == "__main__":
    raise SystemExit(main())
