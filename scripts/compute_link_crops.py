#!/usr/bin/env python3
"""Deterministically compute normalized visual crop boxes for question-level study links.

Maps `startAnchor` / `endAnchor` in `src/data/studyLinksBio.json` and
`src/data/studyLinksChem.json` onto `study-materials/.bbox-cache/<materialId>.json`.

Does NOT modify any existing `src/data/studyLinks*.json` files.
Outputs:
  - src/data/studyLinkCropsBio.json
  - src/data/studyLinkCropsChem.json
"""

from __future__ import annotations

import argparse
import difflib
import json
import os
import re
import subprocess
import tempfile
import unicodedata
from pathlib import Path
from typing import Any

from PIL import Image

REPO_ROOT = Path(__file__).resolve().parent.parent
CATALOG_PATH = REPO_ROOT / "src" / "data" / "studyCatalog.json"
BIO_LINKS_PATH = REPO_ROOT / "src" / "data" / "studyLinksBio.json"
CHEM_LINKS_PATH = REPO_ROOT / "src" / "data" / "studyLinksChem.json"
BIO_CROPS_OUT = REPO_ROOT / "src" / "data" / "studyLinkCropsBio.json"
CHEM_CROPS_OUT = REPO_ROOT / "src" / "data" / "studyLinkCropsChem.json"
STUDY_DIR = REPO_ROOT / "study-materials"
DEFAULT_BBOX_DIR = STUDY_DIR / ".bbox-cache"

TOKEN_RE = re.compile(r"[a-z0-9]+")


def round4(value: float) -> float:
    return round(value, 4)


def clamp(value: float, lo: float, hi: float) -> float:
    return max(lo, min(hi, value))


def strip_diacritics_lower(text: str) -> str:
    nfd = unicodedata.normalize("NFD", text)
    stripped = "".join(ch for ch in nfd if unicodedata.category(ch) != "Mn")
    return stripped.lower()


def normalize_ocr_token(tok: str) -> str:
    """Normalize minor OCR substitutions for fuzzy anchor matching."""
    t = strip_diacritics_lower(tok)
    t = t.replace("0", "o").replace("1", "l")
    return t


def tokenize_anchor(text: str) -> list[str]:
    # Strip leading/trailing ellipses and punctuation quotes
    cleaned = text.strip().strip("….\"'„“‚‘—–-()[] ")
    norm = strip_diacritics_lower(cleaned)
    raw = TOKEN_RE.findall(norm)
    # Remove trailing hyphen-break fragment artifacts if single char at edge? Keep short tokens >= 1
    return [normalize_ocr_token(tok) for tok in raw if tok]


def filter_page_words(
    page_data: dict[str, Any], is_spread: bool, spread_side: str | None
) -> tuple[list[dict[str, Any]], float, float]:
    """Return ordered word list restricted to the requested spread side, plus x bounds."""
    x_min_bound = 0.0
    x_max_bound = 1.0
    if is_spread and spread_side == "left":
        x_max_bound = 0.515
    elif is_spread and spread_side == "right":
        x_min_bound = 0.485

    words: list[dict[str, Any]] = []
    for block in page_data.get("blocks", []):
        bx_mid = block["x"] + block["w"] * 0.5
        if bx_mid < x_min_bound or bx_mid > x_max_bound:
            continue
        for w in block.get("words", []):
            wx_mid = w["x"] + w["w"] * 0.5
            if wx_mid < x_min_bound or wx_mid > x_max_bound:
                continue
            toks = tokenize_anchor(w["t"])
            if not toks:
                continue
            norm_t = "".join(toks)
            words.append(
                {
                    "x": w["x"],
                    "y": w["y"],
                    "w": w["w"],
                    "h": w["h"],
                    "t": w["t"],
                    "norm": norm_t,
                    "tok": toks[0],
                    "block_x": block["x"],
                    "block_w": block["w"],
                }
            )
    return words, x_min_bound, x_max_bound


def find_anchor_span(
    words: list[dict[str, Any]],
    anchor_text: str,
    *,
    is_end: bool = False,
    min_word_idx: int = 0,
) -> tuple[int, int, float] | None:
    """Locate (start_idx, end_idx_inclusive, score) of an anchor phrase within page words."""
    tokens = tokenize_anchor(anchor_text)
    if not tokens or not words or min_word_idx >= len(words):
        return None

    # Use up to 10 meaningful tokens from the leading edge (startAnchor) or trailing edge (endAnchor)
    if is_end:
        query = tokens[-10:]
    else:
        query = tokens[:10]

    q_len = len(query)
    if q_len == 0:
        return None

    q_joined = "".join(query)
    haystack = [w["tok"] for w in words]

    # Fast exact contiguous token match
    best_exact: tuple[int, int, float] | None = None
    max_search_start = len(words) - q_len
    if max_search_start >= min_word_idx:
        for i in range(min_word_idx, max_search_start + 1):
            if haystack[i : i + q_len] == query:
                if is_end:
                    best_exact = (i, i + q_len - 1, 1.0)
                else:
                    return (i, i + q_len - 1, 1.0)
        if best_exact is not None:
            return best_exact

    # Try shorter exact n-gram (4+ tokens) to handle stray OCR glitches at edges
    if q_len >= 5:
        sub_len = min(5, q_len - 1)
        sub_queries = (
            [query[-sub_len:], query[-sub_len - 1 : -1]] if is_end else [query[:sub_len], query[1 : sub_len + 1]]
        )
        for sq in sub_queries:
            if len(sq) < 3:
                continue
            for i in range(min_word_idx, len(words) - len(sq) + 1):
                if haystack[i : i + len(sq)] == sq:
                    return (i, i + len(sq) - 1, 0.90)

    # Fuzzy sliding-window search using token overlap + character SequenceMatcher
    query_set = {t for t in query if len(t) >= 3}
    win_len = max(1, min(q_len, len(words) - min_word_idx))
    best_score = 0.0
    best_span: tuple[int, int] | None = None

    # Pre-filter candidate starts where at least 1 meaningful query token (or prefix) matches
    # Fallback to scanning all positions if query_set is empty
    candidate_indices: list[int] = []
    if query_set:
        hit_positions: list[int] = []
        for idx in range(min_word_idx, len(words)):
            wt = haystack[idx]
            if wt in query_set or (len(wt) >= 4 and any(qt.startswith(wt[:4]) or wt.startswith(qt[:4]) for qt in query_set)):
                hit_positions.append(idx)
        seen_starts: set[int] = set()
        for hp in hit_positions:
            lo = max(min_word_idx, hp - win_len + 1)
            hi = min(len(words) - win_len, hp)
            for s in range(lo, hi + 1):
                if s not in seen_starts:
                    seen_starts.add(s)
                    candidate_indices.append(s)
        candidate_indices.sort()
    else:
        candidate_indices = list(range(min_word_idx, len(words) - win_len + 1))

    # Cap candidates gently on huge pages
    if len(candidate_indices) > 400:
        # Rank quickly by token overlap first
        scored_fast = []
        for s in candidate_indices:
            win_toks = haystack[s : s + win_len]
            overlap = sum(1 for t in win_toks if t in query_set)
            scored_fast.append((overlap, s))
        scored_fast.sort(reverse=True)
        candidate_indices = sorted(s for _, s in scored_fast[:250])

    for s in candidate_indices:
        e = s + win_len - 1
        win_joined = "".join(haystack[s : e + 1])
        ratio = difflib.SequenceMatcher(None, q_joined, win_joined).ratio()
        if query_set:
            win_set = {t for t in haystack[s : e + 1] if len(t) >= 3}
            jacc = len(query_set & win_set) / max(1, len(query_set))
            score = ratio * 0.65 + jacc * 0.35
        else:
            score = ratio
        if score > best_score or (is_end and score >= best_score - 1e-6 and score > 0.45):
            best_score = score
            best_span = (s, e)

    if best_span is None or best_score < 0.46:
        return None
    return (best_span[0], best_span[1], best_score)


def union_box(
    selected_words: list[dict[str, Any]],
    x_min_bound: float,
    x_max_bound: float,
    pad_x: float = 0.010,
    pad_y: float = 0.009,
    min_height: float = 0.055,
    snap_to_block_width: bool = True,
) -> dict[str, float] | None:
    if not selected_words:
        return None
    min_x = min(w["x"] for w in selected_words)
    min_y = min(w["y"] for w in selected_words)
    max_x = max(w["x"] + w["w"] for w in selected_words)
    max_y = max(w["y"] + w["h"] for w in selected_words)

    if snap_to_block_width and len(selected_words) >= 4:
        # Snap left/right to the spanning block bounds so mid-sentence crops keep full lines readable
        min_bx = min(w["block_x"] for w in selected_words)
        max_bx = max(w["block_x"] + w["block_w"] for w in selected_words)
        min_x = min(min_x, min_bx)
        max_x = max(max_x, max_bx)

    # Expand tiny slivers symmetrically so cropped cards are always legible
    cur_h = max_y - min_y
    if cur_h < min_height:
        extra = (min_height - cur_h) * 0.5
        min_y -= extra
        max_y += extra

    nx0 = clamp(min_x - pad_x, x_min_bound, x_max_bound)
    ny0 = clamp(min_y - pad_y, 0.0, 1.0)
    nx1 = clamp(max_x + pad_x, nx0 + 0.001, x_max_bound)
    ny1 = clamp(max_y + pad_y, ny0 + 0.001, 1.0)

    x = round4(nx0)
    y = round4(ny0)
    w = round4(min(1.0 - x, nx1 - nx0))
    h = round4(min(1.0 - y, ny1 - ny0))
    if w <= 0.0 or h <= 0.0:
        return None
    return {"x": x, "y": y, "w": w, "h": h}


def fallback_page_box(
    page_data: dict[str, Any], is_spread: bool, spread_side: str | None
) -> dict[str, float]:
    words, x_min_bound, x_max_bound = filter_page_words(page_data, is_spread, spread_side)
    ub = union_box(words, x_min_bound, x_max_bound, pad_x=0.02, pad_y=0.02, min_height=0.08)
    if ub is not None:
        return ub
    # Completely empty/image page fallback: respect spread side half
    x = round4(x_min_bound)
    w = round4(min(1.0 - x, x_max_bound - x_min_bound))
    return {"x": x, "y": 0.0, "w": w, "h": 1.0}


def compute_crop_for_link(
    link: dict[str, Any],
    material: dict[str, Any],
    bbox_doc: dict[str, Any] | None,
) -> tuple[list[dict[str, Any]], str]:
    p_start = int(link["pdfPageStart"])
    p_end = int(link["pdfPageEnd"])
    is_spread = bool(material.get("isSpread", False))
    spread_side = link.get("spreadSide")

    if bbox_doc is None:
        # Material not yet in bbox cache
        x_lo = 0.485 if (is_spread and spread_side == "right") else 0.0
        x_hi = 0.515 if (is_spread and spread_side == "left") else 1.0
        return (
            [
                {"page": p, "x": round4(x_lo), "y": 0.0, "w": round4(x_hi - x_lo), "h": 1.0}
                for p in range(p_start, p_end + 1)
            ],
            "page-fallback",
        )

    pages_by_num = {p["page"]: p for p in bbox_doc.get("pages", [])}
    start_anchor = link.get("startAnchor", "")
    end_anchor = link.get("endAnchor", "")

    boxes: list[dict[str, Any]] = []
    start_score = 0.0
    end_score = 0.0
    start_matched = False
    end_matched = False

    if p_start == p_end:
        page_data = pages_by_num.get(p_start)
        if not page_data:
            x_lo = 0.485 if (is_spread and spread_side == "right") else 0.0
            x_hi = 0.515 if (is_spread and spread_side == "left") else 1.0
            return ([{"page": p_start, "x": round4(x_lo), "y": 0.0, "w": round4(x_hi - x_lo), "h": 1.0}], "page-fallback")

        words, x_lo, x_hi = filter_page_words(page_data, is_spread, spread_side)
        if not words:
            return ([{"page": p_start, **fallback_page_box(page_data, is_spread, spread_side)}], "page-fallback")

        s_match = find_anchor_span(words, start_anchor, is_end=False, min_word_idx=0)
        e_min = s_match[0] if s_match else 0
        e_match = find_anchor_span(words, end_anchor, is_end=True, min_word_idx=e_min)

        if s_match and e_match:
            start_matched = True
            end_matched = True
            start_score = s_match[2]
            end_score = e_match[2]
            sel_lo = s_match[0]
            sel_hi = max(s_match[1], e_match[1])
            sel = words[sel_lo : sel_hi + 1]
        elif s_match:
            start_matched = True
            start_score = s_match[2]
            # Anchor start found; include reasonable trailing span (~140 words or rest of half)
            sel_lo = s_match[0]
            sel_hi = min(len(words) - 1, sel_lo + 140)
            sel = words[sel_lo : sel_hi + 1]
        elif e_match:
            end_matched = True
            end_score = e_match[2]
            sel_hi = e_match[1]
            sel_lo = max(0, sel_hi - 140)
            sel = words[sel_lo : sel_hi + 1]
        else:
            sel = words

        ub = union_box(sel, x_lo, x_hi)
        if ub is None:
            ub = fallback_page_box(page_data, is_spread, spread_side)
        boxes.append({"page": p_start, **ub})
    else:
        for pn in range(p_start, p_end + 1):
            page_data = pages_by_num.get(pn)
            if not page_data:
                continue
            words, x_lo, x_hi = filter_page_words(page_data, is_spread, spread_side)
            if not words:
                boxes.append({"page": pn, **fallback_page_box(page_data, is_spread, spread_side)})
                continue
            if pn == p_start:
                s_match = find_anchor_span(words, start_anchor, is_end=False, min_word_idx=0)
                if s_match:
                    start_matched = True
                    start_score = s_match[2]
                    sel = words[s_match[0] :]
                else:
                    sel = words
            elif pn == p_end:
                e_match = find_anchor_span(words, end_anchor, is_end=True, min_word_idx=0)
                if e_match:
                    end_matched = True
                    end_score = e_match[2]
                    sel = words[: e_match[1] + 1]
                else:
                    sel = words
            else:
                sel = words
            ub = union_box(sel, x_lo, x_hi)
            boxes.append({"page": pn, **(ub or fallback_page_box(page_data, is_spread, spread_side))})

    if start_matched and end_matched and min(start_score, end_score) >= 0.78:
        quality = "exact"
    elif start_matched or end_matched:
        quality = "fuzzy"
    else:
        quality = "page-fallback"

    return boxes, quality


def render_preview_crops(
    samples: list[dict[str, Any]],
    catalog_by_id: dict[str, dict[str, Any]],
    preview_dir: Path,
    dpi: int = 130,
) -> list[str]:
    preview_dir.mkdir(parents=True, exist_ok=True)
    saved: list[str] = []
    with tempfile.TemporaryDirectory(prefix="crop_prev_") as tmp:
        tmp_dir = Path(tmp)
        for i, item in enumerate(samples):
            mat = catalog_by_id[item["materialId"]]
            pdf_path = STUDY_DIR / mat["relativePath"]
            box = item["boxes"][0]
            page = box["page"]
            prefix = tmp_dir / f"s_{i}"
            proc = subprocess.run(
                [
                    "pdftoppm",
                    "-r",
                    str(dpi),
                    "-png",
                    "-f",
                    str(page),
                    "-l",
                    str(page),
                    "-singlefile",
                    str(pdf_path),
                    str(prefix),
                ],
                capture_output=True,
                text=True,
                timeout=60,
            )
            if proc.returncode != 0:
                continue
            with Image.open(prefix.with_suffix(".png")) as im:
                W, H = im.size
                x0 = int(clamp(box["x"], 0.0, 1.0) * W)
                y0 = int(clamp(box["y"], 0.0, 1.0) * H)
                x1 = int(clamp(box["x"] + box["w"], 0.0, 1.0) * W)
                y1 = int(clamp(box["y"] + box["h"], 0.0, 1.0) * H)
                if x1 <= x0 or y1 <= y0:
                    continue
                crop = im.crop((x0, y0, x1, y1))
                fname = f"{i+1:02d}_{item['qid']}_L{item['linkIndex']}_{item['materialId']}_p{page}_{item['quality']}.png"
                out_file = preview_dir / fname
                crop.save(out_file)
                saved.append(str(out_file))
    return saved


def process_subject(
    subject_name: str,
    links_path: Path,
    out_path: Path,
    catalog_by_id: dict[str, dict[str, Any]],
    bbox_cache: dict[str, dict[str, Any] | None],
) -> tuple[dict[str, Any], list[dict[str, Any]]]:
    links_map = json.loads(links_path.read_text(encoding="utf-8"))
    result: dict[str, list[dict[str, Any]]] = {}
    counts = {"exact": 0, "fuzzy": 0, "page-fallback": 0}
    total_links = 0
    total_boxes = 0
    candidates: list[dict[str, Any]] = []

    for qid, links in links_map.items():
        q_entries: list[dict[str, Any]] = []
        for idx, link in enumerate(links):
            mid = link["materialId"]
            mat = catalog_by_id[mid]
            bbox_doc = bbox_cache.get(mid)
            boxes, quality = compute_crop_for_link(link, mat, bbox_doc)
            q_entries.append(
                {
                    "linkIndex": idx,
                    "materialId": mid,
                    "boxes": boxes,
                    "matchQuality": quality,
                }
            )
            counts[quality] += 1
            total_links += 1
            total_boxes += len(boxes)
            if bbox_doc is not None and boxes:
                candidates.append(
                    {
                        "subject": subject_name,
                        "qid": qid,
                        "linkIndex": idx,
                        "materialId": mid,
                        "isSpread": bool(mat.get("isSpread", False)),
                        "source": bbox_doc.get("source", ""),
                        "boxes": boxes,
                        "quality": quality,
                    }
                )
        result[qid] = q_entries

    out_path.parent.mkdir(parents=True, exist_ok=True)
    tmp = out_path.with_suffix(out_path.suffix + ".tmp")
    with tmp.open("w", encoding="utf-8") as f:
        json.dump(result, f, ensure_ascii=False, separators=(",", ":"))
    os.replace(tmp, out_path)

    stats = {
        "subject": subject_name,
        "questions": len(result),
        "totalLinks": total_links,
        "totalBoxes": total_boxes,
        "exact": counts["exact"],
        "fuzzy": counts["fuzzy"],
        "pageFallback": counts["page-fallback"],
        "exactPct": round(100.0 * counts["exact"] / max(1, total_links), 1),
        "fuzzyPct": round(100.0 * counts["fuzzy"] / max(1, total_links), 1),
        "fallbackPct": round(100.0 * counts["page-fallback"] / max(1, total_links), 1),
        "fileSizeKB": round(out_path.stat().st_size / 1024, 1),
    }
    return stats, candidates


def pick_diverse_samples(candidates: list[dict[str, Any]], count: int) -> list[dict[str, Any]]:
    """Select diverse samples covering text, scanned, spread, exact, fuzzy, and fallback."""
    buckets: dict[str, list[dict[str, Any]]] = {
        "bio-scanned-exact": [],
        "bio-rp-exact": [],
        "chem-text-exact": [],
        "chem-spread-exact": [],
        "fuzzy": [],
        "page-fallback": [],
    }
    for c in candidates:
        if c["quality"] == "page-fallback":
            buckets["page-fallback"].append(c)
        elif c["quality"] == "fuzzy":
            buckets["fuzzy"].append(c)
        elif c["isSpread"]:
            buckets["chem-spread-exact"].append(c)
        elif c["source"] == "tesseract" and c["subject"] == "Biology":
            buckets["bio-scanned-exact"].append(c)
        elif c["subject"] == "Chemistry":
            buckets["chem-text-exact"].append(c)
        else:
            buckets["bio-rp-exact"].append(c)

    picked: list[dict[str, Any]] = []
    seen_q: set[str] = set()
    round_idx = 0
    while len(picked) < count:
        added = False
        for key, items in buckets.items():
            if len(picked) >= count:
                break
            # Spread across the list deterministically
            if not items:
                continue
            step = max(1, len(items) // 5)
            pos = (round_idx * step) % len(items)
            cand = items[pos]
            sig = f"{cand['qid']}:{cand['linkIndex']}"
            if sig not in seen_q:
                seen_q.add(sig)
                picked.append(cand)
                added = True
        if not added:
            break
        round_idx += 1
        if round_idx > 20:
            break
    return picked


def main() -> int:
    parser = argparse.ArgumentParser(description="Compute deterministic crop boxes for study links.")
    parser.add_argument("--bbox-dir", type=Path, default=DEFAULT_BBOX_DIR)
    parser.add_argument("--preview-dir", type=Path, default=None, help="Optional dir to save cropped PNG previews.")
    parser.add_argument("--preview-count", type=int, default=16)
    args = parser.parse_args()

    catalog = json.loads(CATALOG_PATH.read_text(encoding="utf-8"))
    catalog_by_id = {m["id"]: m for m in catalog}

    # Load all cached bbox documents once
    bbox_cache: dict[str, dict[str, Any] | None] = {}
    for p in args.bbox_dir.glob("*.json"):
        if p.name.startswith("_"):
            continue
        bbox_cache[p.stem] = json.loads(p.read_text(encoding="utf-8"))

    print(f"Loaded {len(bbox_cache)} bbox cache files from {args.bbox_dir}")
    bio_stats, bio_cands = process_subject(
        "Biology", BIO_LINKS_PATH, BIO_CROPS_OUT, catalog_by_id, bbox_cache
    )
    chem_stats, chem_cands = process_subject(
        "Chemistry", CHEM_LINKS_PATH, CHEM_CROPS_OUT, catalog_by_id, bbox_cache
    )
    print(json.dumps({"bio": bio_stats, "chem": chem_stats}, indent=2))

    if args.preview_dir:
        samples = pick_diverse_samples(bio_cands + chem_cands, args.preview_count)
        saved = render_preview_crops(samples, catalog_by_id, args.preview_dir)
        print(f"Rendered {len(saved)} preview crops to {args.preview_dir}:")
        for s in saved:
            print(" ", s)

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
