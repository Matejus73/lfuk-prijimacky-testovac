#!/usr/bin/env python3
"""Resumable pipeline for Step 3: per-option study links & Slovak explanations.

Subcommands:
  prepare  Build compact deduplicated batch packets for Bio & Chem questions.
  status   Show how many batch results exist / remain per subject.
  compile  Validate agent batch outputs, compute deterministic [0..1] crop boxes
           from study-materials/.bbox-cache/, and write:
             - src/data/studyOptionLinksBio.json
             - src/data/studyOptionLinksChem.json

Does NOT modify any existing src/data/studyLinks*.json or Otazky*.json files.
"""

from __future__ import annotations

import argparse
import difflib
import json
import os
import re
import sys
import unicodedata
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parent.parent
CATALOG_PATH = REPO_ROOT / "src" / "data" / "studyCatalog.json"
BIO_Q_PATH = REPO_ROOT / "src" / "data" / "OtazkyBio.json"
CHEM_Q_PATH = REPO_ROOT / "src" / "data" / "OtazkyChem.json"
BIO_LINKS_PATH = REPO_ROOT / "src" / "data" / "studyLinksBio.json"
CHEM_LINKS_PATH = REPO_ROOT / "src" / "data" / "studyLinksChem.json"
BIO_CROPS_PATH = REPO_ROOT / "src" / "data" / "studyLinkCropsBio.json"
CHEM_CROPS_PATH = REPO_ROOT / "src" / "data" / "studyLinkCropsChem.json"
BIO_OUT_PATH = REPO_ROOT / "src" / "data" / "studyOptionLinksBio.json"
CHEM_OUT_PATH = REPO_ROOT / "src" / "data" / "studyOptionLinksChem.json"

BBOX_DIR = REPO_ROOT / "study-materials" / ".bbox-cache"
SEARCH_INDEX_PATH = BBOX_DIR / "_search_index.json"
WORK_DIR = REPO_ROOT / "study-materials" / ".option-links-work"

TOKEN_RE = re.compile(r"[a-z0-9]+")
STOPWORDS = {
    "ale", "alebo", "ako", "ani", "aj", "bez", "by", "bude", "budu", "bola", "bolo", "boli",
    "byt", "cez", "ci", "co", "dalsi", "dalsie", "do", "ich", "ide", "iny", "ine", "inych",
    "je", "jeho", "jej", "ich", "ju", "ktory", "ktora", "ktore", "ktori", "ktorych", "ktorym",
    "len", "ma", "maju", "mali", "medzi", "moze", "mozu", "nad", "naj", "najma", "napr",
    "nastat", "nastane", "ne", "nie", "niektore", "niektorych", "od", "okrem", "patria", "patri",
    "pod", "podla", "po", "pre", "preto", "pri", "pripadne", "proti", "sa", "si", "so", "spolu",
    "su", "tak", "take", "tie", "tieto", "to", "toho", "tom", "tto", "tvoria", "tvori", "tvar",
    "uz", "viac", "vsetky", "vsetkych", "vysoka", "vysoke", "vznik", "vznika", "vznikaju",
    "vyuziva", "vyuzivaju", "za", "zabezpecuje", "zaklad", "zakladna", "zakladne", "ze", "zo",
    "obsahuje", "obsahuju", "oznacuje", "naziva", "nazyva", "plat", "plati", "platia", "pocet",
    "pomocou", "porovnani", "pouziva", "prebieha", "prebiehaju", "predstavuje", "priebehu",
    "rozlisujeme", "sposobuje", "sposobuju", "stvori", "tento", "tato", "toto", "tyka",
    "tykaju", "velky", "velke", "vlastnost", "vlastnosti", "vnutri", "vonkajsi", "znamy",
    "zlozenie", "zlozeny", "zvysuje", "znizuje",
}


def round4(v: float) -> float:
    return round(v, 4)


def clamp(v: float, lo: float, hi: float) -> float:
    return max(lo, min(hi, v))


def strip_diacritics_lower(text: str) -> str:
    nfd = unicodedata.normalize("NFD", text)
    return "".join(ch for ch in nfd if unicodedata.category(ch) != "Mn").lower()


def tokenize(text: str) -> list[str]:
    return [t for t in TOKEN_RE.findall(strip_diacritics_lower(text)) if len(t) >= 3]


def atomic_write_json(path: Path, data: Any, compact: bool = False) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(path.suffix + ".tmp")
    with tmp.open("w", encoding="utf-8") as f:
        if compact:
            json.dump(data, f, ensure_ascii=False, separators=(",", ":"))
        else:
            json.dump(data, f, ensure_ascii=False, indent=2)
    os.replace(tmp, path)


def load_bbox_cache() -> dict[str, dict[str, Any]]:
    cache: dict[str, dict[str, Any]] = {}
    for p in BBOX_DIR.glob("*.json"):
        if p.name.startswith("_"):
            continue
        cache[p.stem] = json.loads(p.read_text(encoding="utf-8"))
    return cache


def get_page_blocks_for_spread(
    page_data: dict[str, Any], is_spread: bool, spread_side: str | None
) -> list[tuple[int, dict[str, Any]]]:
    """Return (orig_block_idx, block_dict) filtered by spreadSide and skipping pure dust."""
    x_lo = 0.485 if (is_spread and spread_side == "right") else 0.0
    x_hi = 0.515 if (is_spread and spread_side == "left") else 1.0
    out: list[tuple[int, dict[str, Any]]] = []
    for idx, b in enumerate(page_data.get("blocks", [])):
        mid_x = b["x"] + b["w"] * 0.5
        if mid_x < x_lo or mid_x > x_hi:
            continue
        text = " ".join(b.get("text", "").split())
        if len(text) < 2:
            continue
        out.append((idx, b))
    return out


def compute_printed_page_for_pdf_page(
    link: dict[str, Any], pdf_page: int, is_spread: bool
) -> int | None:
    p_start = link.get("printedPageStart")
    if p_start is None:
        return None
    pdf_start = link["pdfPageStart"]
    if pdf_page == pdf_start:
        return int(p_start)
    delta = pdf_page - pdf_start
    return int(p_start) + delta * (2 if is_spread else 1)


def find_quote_box(
    blocks: list[dict[str, Any]],
    quote: str,
    x_lo: float,
    x_hi: float,
) -> dict[str, float] | None:
    q_toks = [t for t in tokenize(quote) if len(t) >= 2]
    if not q_toks:
        return None
    words: list[dict[str, Any]] = []
    for b in blocks:
        for w in b.get("words", []):
            toks = TOKEN_RE.findall(strip_diacritics_lower(w["t"]))
            if not toks:
                continue
            words.append(
                {
                    "x": w["x"],
                    "y": w["y"],
                    "w": w["w"],
                    "h": w["h"],
                    "t": w["t"],
                    "tok": toks[0],
                    "bx": b["x"],
                    "bw": b["w"],
                }
            )
    if not words:
        return None
    q_len = min(len(q_toks), len(words))
    q_slice = q_toks[:q_len]
    hay = [w["tok"] for w in words]

    # Exact contiguous match first
    for i in range(0, len(words) - q_len + 1):
        if hay[i : i + q_len] == q_slice:
            sel = words[i : i + q_len]
            return union_word_box(sel, x_lo, x_hi)

    # Fuzzy sliding window inside the referenced block range
    q_join = "".join(q_slice)
    best_score = 0.0
    best_span: tuple[int, int] | None = None
    for i in range(0, len(words) - q_len + 1):
        w_join = "".join(hay[i : i + q_len])
        score = difflib.SequenceMatcher(None, q_join, w_join).ratio()
        if score > best_score:
            best_score = score
            best_span = (i, i + q_len)
    if best_span and best_score >= 0.60:
        return union_word_box(words[best_span[0] : best_span[1]], x_lo, x_hi)
    return None


def union_word_box(
    words: list[dict[str, Any]],
    x_lo: float,
    x_hi: float,
    pad_x: float = 0.010,
    pad_y: float = 0.012,
    min_h: float = 0.085,
) -> dict[str, float]:
    min_y = min(w["y"] for w in words)
    max_y = max(w["y"] + w["h"] for w in words)
    # Always keep the full width of the containing column/block so lines are never clipped mid-word
    min_x = min(w["bx"] for w in words)
    max_x = max(w["bx"] + w["bw"] for w in words)
    cur_h = max_y - min_y
    if cur_h < min_h:
        extra = (min_h - cur_h) * 0.5
        min_y -= extra
        max_y += extra
    nx0 = clamp(min_x - pad_x, x_lo, x_hi)
    ny0 = clamp(min_y - pad_y, 0.0, 1.0)
    nx1 = clamp(max_x + pad_x, nx0 + 0.001, x_hi)
    ny1 = clamp(max_y + pad_y, ny0 + 0.001, 1.0)
    x = round4(nx0)
    y = round4(ny0)
    return {"x": x, "y": y, "w": round4(min(1.0 - x, nx1 - nx0)), "h": round4(min(1.0 - y, ny1 - ny0))}


def union_block_box(
    blocks: list[dict[str, Any]],
    x_lo: float,
    x_hi: float,
    pad_x: float = 0.010,
    pad_y: float = 0.009,
    min_h: float = 0.045,
) -> dict[str, float]:
    min_x = min(b["x"] for b in blocks)
    min_y = min(b["y"] for b in blocks)
    max_x = max(b["x"] + b["w"] for b in blocks)
    max_y = max(b["y"] + b["h"] for b in blocks)
    cur_h = max_y - min_y
    if cur_h < min_h:
        extra = (min_h - cur_h) * 0.5
        min_y -= extra
        max_y += extra
    nx0 = clamp(min_x - pad_x, x_lo, x_hi)
    ny0 = clamp(min_y - pad_y, 0.0, 1.0)
    nx1 = clamp(max_x + pad_x, nx0 + 0.001, x_hi)
    ny1 = clamp(max_y + pad_y, ny0 + 0.001, 1.0)
    x = round4(nx0)
    y = round4(ny0)
    return {"x": x, "y": y, "w": round4(min(1.0 - x, nx1 - nx0)), "h": round4(min(1.0 - y, ny1 - ny0))}


def anchor_from_text(text: str, *, end: bool = False, max_len: int = 72) -> str:
    clean = " ".join(text.split())
    if len(clean) <= max_len:
        return clean
    if end:
        return "…" + clean[-(max_len - 1) :].lstrip()
    return clean[: max_len - 1].rstrip() + "…"


def prepare_subject(
    subject_key: str,
    questions_path: Path,
    links_path: Path,
    catalog_by_id: dict[str, dict[str, Any]],
    bbox_cache: dict[str, dict[str, Any]],
    search_index: dict[str, Any],
    batch_size: int,
    max_extra_per_batch: int,
    max_block_chars: int,
) -> dict[str, Any]:
    questions = json.loads(questions_path.read_text(encoding="utf-8"))
    links_map = json.loads(links_path.read_text(encoding="utf-8"))

    subject_label = "Biology" if subject_key == "bio" else "Chemistry"
    search_mats: list[str] = search_index["materials"]
    search_tokens: dict[str, list[list[int]]] = search_index["tokens"]

    # Prefer subject textbooks for cross-book distractor lookups
    mat_priority: dict[str, int] = {}
    for mid, m in catalog_by_id.items():
        if m["subject"] == subject_label and m["category"] in ("textbook", "supplement"):
            mat_priority[mid] = 3
        elif m["subject"] == subject_label:
            mat_priority[mid] = 2
        elif m["category"] in ("textbook", "supplement"):
            mat_priority[mid] = 1
        else:
            mat_priority[mid] = 0

    batches_dir = WORK_DIR / subject_key / "batches"
    batches_dir.mkdir(parents=True, exist_ok=True)
    # Remove stale batch files if batch size changed
    for old in batches_dir.glob("batch_*.json"):
        old.unlink()

    num_batches = (len(questions) + batch_size - 1) // batch_size
    total_chars = 0
    max_chars = 0

    for b_idx in range(num_batches):
        chunk = questions[b_idx * batch_size : (b_idx + 1) * batch_size]
        source_pages: dict[str, dict[str, Any]] = {}
        page_sig_to_key: dict[tuple[str, int, str], str] = {}
        batch_linked_tokens: set[str] = set()
        batch_q_entries: list[dict[str, Any]] = []

        # Track (materialId, page, orig_block_idx) for extra cross-book blocks
        extra_blocks: dict[str, dict[str, Any]] = {}
        extra_sig_to_key: dict[tuple[str, int, int], str] = {}

        for q in chunk:
            qid = q["id"]
            links = links_map[qid]
            link_refs: list[dict[str, Any]] = []
            q_linked_tokens: set[str] = set()

            for li, link in enumerate(links):
                mid = link["materialId"]
                mat = catalog_by_id[mid]
                is_spread = bool(mat.get("isSpread", False))
                spread_side = link.get("spreadSide") if is_spread else None
                doc = bbox_cache.get(mid)
                if not doc:
                    continue
                pages_by_num = {p["page"]: p for p in doc["pages"]}
                p_keys: list[str] = []
                for pn in range(link["pdfPageStart"], link["pdfPageEnd"] + 1):
                    side_key = spread_side or "full"
                    sig = (mid, pn, side_key)
                    if sig in page_sig_to_key:
                        pk = page_sig_to_key[sig]
                    else:
                        pk = f"P{len(source_pages)}"
                        page_sig_to_key[sig] = pk
                        page_obj = pages_by_num.get(pn, {"blocks": []})
                        filtered = get_page_blocks_for_spread(page_obj, is_spread, spread_side)
                        blocks_out: list[dict[str, Any]] = []
                        for orig_idx, blk in filtered:
                            txt = " ".join(blk.get("text", "").split())
                            if len(txt) > max_block_chars:
                                txt = txt[:max_block_chars].rstrip() + "…"
                            blocks_out.append({"i": orig_idx, "t": txt})
                        entry: dict[str, Any] = {
                            "materialId": mid,
                            "shortTitle": mat["shortTitle"],
                            "page": pn,
                            "printedPage": compute_printed_page_for_pdf_page(link, pn, is_spread),
                            "isSpread": is_spread,
                            "spreadSide": spread_side,
                            "blocks": blocks_out,
                        }
                        source_pages[pk] = entry
                    p_keys.append(pk)
                    for blk in source_pages[pk]["blocks"]:
                        toks = tokenize(blk["t"])
                        q_linked_tokens.update(toks)
                        batch_linked_tokens.update(toks)

                link_refs.append(
                    {
                        "linkIndex": li,
                        "role": link["role"],
                        "materialId": mid,
                        "section": link["section"],
                        "pdfPageStart": link["pdfPageStart"],
                        "pdfPageEnd": link["pdfPageEnd"],
                        "printedPageStart": link.get("printedPageStart"),
                        "spreadSide": spread_side,
                        "pageKeys": p_keys,
                    }
                )

            # Find up to 1 cross-book block for options with rare terms absent from question's linked pages
            q_extra_refs: list[str] = []
            if len(extra_blocks) < max_extra_per_batch:
                linked_mats = {lr["materialId"] for lr in link_refs}
                for opt in q["options"]:
                    if len(extra_blocks) >= max_extra_per_batch:
                        break
                    opt_toks = [
                        t for t in tokenize(opt["text"]) if t not in STOPWORDS and len(t) >= 5
                    ]
                    missing_toks = [t for t in opt_toks if t not in q_linked_tokens]
                    if not missing_toks:
                        continue
                    # Pick most specific token (fewest postings in search index)
                    best_tok = None
                    best_df = 10**9
                    for t in missing_toks:
                        postings = search_tokens.get(t)
                        if not postings:
                            continue
                        df = sum(len(row) - 1 for row in postings)
                        if 1 <= df <= 60 and df < best_df:
                            best_df = df
                            best_tok = t
                    if not best_tok:
                        continue
                    # Pick best candidate material/page
                    cand_pages: list[tuple[int, str, int]] = []
                    for row in search_tokens[best_tok]:
                        mid = search_mats[row[0]]
                        if mid in linked_mats:
                            continue
                        prio = mat_priority.get(mid, 0)
                        for pn in row[1:]:
                            cand_pages.append((prio, mid, pn))
                    if not cand_pages:
                        continue
                    cand_pages.sort(key=lambda x: (-x[0], x[1], x[2]))
                    _, c_mid, c_pn = cand_pages[0]
                    c_doc = bbox_cache.get(c_mid)
                    if not c_doc:
                        continue
                    c_mat = catalog_by_id[c_mid]
                    c_page = next((p for p in c_doc["pages"] if p["page"] == c_pn), None)
                    if not c_page:
                        continue
                    # Find best matching block on that page
                    hit_blk_idx = -1
                    hit_blk = None
                    for orig_i, blk in enumerate(c_page.get("blocks", [])):
                        b_norm = strip_diacritics_lower(blk.get("text", ""))
                        if best_tok in b_norm:
                            hit_blk_idx = orig_i
                            hit_blk = blk
                            break
                    if hit_blk is None:
                        continue
                    sig = (c_mid, c_pn, hit_blk_idx)
                    if sig in extra_sig_to_key:
                        xk = extra_sig_to_key[sig]
                    else:
                        xk = f"X{len(extra_blocks)}"
                        extra_sig_to_key[sig] = xk
                        txt = " ".join(hit_blk.get("text", "").split())
                        if len(txt) > 360:
                            txt = txt[:360].rstrip() + "…"
                        spread_side = None
                        if c_mat["isSpread"]:
                            mx = hit_blk["x"] + hit_blk["w"] * 0.5
                            spread_side = "left" if mx < 0.5 else "right"
                        section_guess = ""
                        for te in c_mat.get("toc", []):
                            te_end = te.get("pdfPageEnd", te["pdfPageStart"])
                            if te["pdfPageStart"] <= c_pn <= te_end:
                                section_guess = f"{te['section']} {te['title']}".strip()
                        extra_blocks[xk] = {
                            "materialId": c_mid,
                            "shortTitle": c_mat["shortTitle"],
                            "page": c_pn,
                            "isSpread": bool(c_mat["isSpread"]),
                            "spreadSide": spread_side,
                            "section": section_guess or c_mat["shortTitle"],
                            "matchedToken": best_tok,
                            "i": hit_blk_idx,
                            "t": txt,
                        }
                    if xk not in q_extra_refs:
                        q_extra_refs.append(xk)

            batch_q_entries.append(
                {
                    "id": qid,
                    "question": q["question"],
                    "options": [
                        {"label": o["label"], "text": o["text"], "isCorrect": bool(o["is_correct"])}
                        for o in q["options"]
                    ],
                    "linkRefs": link_refs,
                    "extraRefs": q_extra_refs,
                }
            )

        packet = {
            "subject": subject_label,
            "subjectKey": subject_key,
            "batchIndex": b_idx,
            "batchId": f"batch_{b_idx:03d}",
            "questionIds": [q["id"] for q in chunk],
            "sourcePages": source_pages,
            "extraBlocks": extra_blocks,
            "questions": batch_q_entries,
        }
        out_file = batches_dir / f"batch_{b_idx:03d}.json"
        atomic_write_json(out_file, packet, compact=True)
        sz = out_file.stat().st_size
        total_chars += sz
        max_chars = max(max_chars, sz)

    return {
        "subject": subject_key,
        "questions": len(questions),
        "batches": num_batches,
        "batchSize": batch_size,
        "avgPacketKB": round(total_chars / max(1, num_batches) / 1024, 1),
        "maxPacketKB": round(max_chars / 1024, 1),
    }


def render_batch_prompt(packet: dict[str, Any]) -> str:
    """Render a compact, unambiguous prompt for one batch agent."""
    lines: list[str] = [
        f"Subject: {packet['subject']} | Batch: {packet['batchId']} ({len(packet['questions'])} questions, {len(packet['questions']) * 8} options).",
        "",
        "Task: For EVERY question and EVERY option a–h, produce:",
        "- `e`: Concise 1–2 sentence Slovak explanation of WHY the option is correct or incorrect. Be scientifically accurate and catch subtle wording (len, vždy, okrem, wrong numbers/units/formulas, negations).",
        "- `t`: Match type:",
        '  * `"exact"` — the referenced block(s) directly state or refute this option.',
        '  * `"related"` — the referenced block(s) (or cross-book `X` block) explain the relevant concept.',
        '  * `"question-fallback"` — no narrower passage applies (e.g. joke distractor or pure negation of main question concept); compiler reuses primary link L0.',
        "- `pk`: Page key from SOURCE PAGES (e.g. `\"P0\"`) or cross-book key from EXTRA BLOCKS (e.g. `\"X0\"`). Omit or set `\"\"` for `question-fallback`.",
        "- `bs` / `be`: Inclusive original block index (`i` value in `B[i]`) inside `pk` (for `X` blocks, omit or use its `i`).",
        "- `q`: Optional short exact quote (4–12 words copied from the cited block) to crop tightly to the exact sentence.",
        "",
        "Rules:",
        "- Write ALL `e` explanations in clean, natural Slovak (correct diacritics; do NOT copy OCR typos).",
        "- NEVER invent page keys or block indices not shown below.",
        "- Prefer citing the narrowest block(s) directly supporting or refuting the option.",
        "- For `isCorrect: false` distractors mentioning a specific wrong term/number, explain the real fact (e.g. which enzyme/bond/value IS correct).",
        "- Return the result by calling your `finish` tool matching the schema. Do NOT call any file/command tools — all evidence is provided right here.",
        "",
        "=== SOURCE PAGES ===",
    ]

    for pk, pg in packet["sourcePages"].items():
        side = f" [{pg['spreadSide']}]" if pg.get("spreadSide") else ""
        pr = f" book p.{pg['printedPage']}" if pg.get("printedPage") is not None else ""
        lines.append(f"[{pk}] {pg['materialId']} ({pg['shortTitle']}) PDF p.{pg['page']}{pr}{side}")
        for blk in pg["blocks"]:
            lines.append(f"  B{blk['i']}: {blk['t']}")

    if packet["extraBlocks"]:
        lines.append("")
        lines.append("=== EXTRA CROSS-BOOK BLOCKS ===")
        for xk, xb in packet["extraBlocks"].items():
            side = f" [{xb['spreadSide']}]" if xb.get("spreadSide") else ""
            lines.append(
                f"[{xk}] {xb['materialId']} ({xb['shortTitle']}) PDF p.{xb['page']}{side} sec=\"{xb['section']}\" (hit:{xb['matchedToken']}) B{xb['i']}: {xb['t']}"
            )

    lines.append("")
    lines.append("=== QUESTIONS ===")
    for q in packet["questions"]:
        refs = ", ".join(
            f"L{lr['linkIndex']}:{lr['role'][0]}:{'/'.join(lr['pageKeys'])} ({lr['section']})"
            for lr in q["linkRefs"]
        )
        extras = f" | extra: {','.join(q['extraRefs'])}" if q["extraRefs"] else ""
        lines.append(f"\n### {q['id']} | links: {refs}{extras}")
        lines.append(f"Q: {q['question']}")
        for opt in q["options"]:
            mark = "TRUE" if opt["isCorrect"] else "FALSE"
            lines.append(f"  {opt['label']}) [{mark}] {opt['text']}")

    return "\n".join(lines)


def compile_subject(
    subject_key: str,
    questions_path: Path,
    links_path: Path,
    crops_path: Path,
    out_path: Path,
    catalog_by_id: dict[str, dict[str, Any]],
    bbox_cache: dict[str, dict[str, Any]],
    allow_partial: bool,
) -> dict[str, Any]:
    questions = json.loads(questions_path.read_text(encoding="utf-8"))
    links_map = json.loads(links_path.read_text(encoding="utf-8"))
    crops_map = json.loads(crops_path.read_text(encoding="utf-8"))

    batches_dir = WORK_DIR / subject_key / "batches"
    results_dir = WORK_DIR / subject_key / "results"
    batch_files = sorted(batches_dir.glob("batch_*.json"))
    if not batch_files:
        raise RuntimeError(f"No batch files found in {batches_dir}; run `prepare` first.")

    compiled: dict[str, dict[str, Any]] = {}
    errors: list[str] = []
    match_counts = {"exact": 0, "related": 0, "question-fallback": 0}
    extra_cross_book_hits = 0
    quote_refined_crops = 0
    missing_batches: list[str] = []

    for bf in batch_files:
        rf = results_dir / bf.name
        if not rf.exists():
            missing_batches.append(bf.stem)
            continue
        packet = json.loads(bf.read_text(encoding="utf-8"))
        raw = json.loads(rf.read_text(encoding="utf-8"))
        raw_questions = raw.get("questions", raw)
        if not isinstance(raw_questions, dict):
            errors.append(f"{rf.name}: root 'questions' must be an object keyed by question ID")
            continue

        src_pages = packet["sourcePages"]
        extra_blocks = packet["extraBlocks"]

        for q in packet["questions"]:
            qid = q["id"]
            if qid not in raw_questions:
                errors.append(f"{rf.name}: missing question {qid}")
                continue
            q_raw = raw_questions[qid]
            q_links = links_map[qid]
            q_crops = crops_map[qid]
            q_out: dict[str, Any] = {}

            for opt in q["options"]:
                label = opt["label"]
                is_correct = bool(opt["isCorrect"])
                o_raw = q_raw.get(label)
                if not isinstance(o_raw, dict):
                    errors.append(f"{rf.name}: {qid}.{label} missing object")
                    continue
                explanation = str(o_raw.get("e", "")).strip()
                if len(explanation) < 10:
                    errors.append(f"{rf.name}: {qid}.{label} explanation too short: {explanation!r}")
                    continue

                mtype = str(o_raw.get("t", "question-fallback")).strip()
                if mtype not in ("exact", "related", "question-fallback"):
                    mtype = "question-fallback"

                pk = str(o_raw.get("pk") or "").strip()
                quote = str(o_raw.get("q") or "").strip()
                bs = o_raw.get("bs")
                be = o_raw.get("be")

                built_link: dict[str, Any] | None = None

                if mtype != "question-fallback" and pk in extra_blocks:
                    xb = extra_blocks[pk]
                    mid = xb["materialId"]
                    mat = catalog_by_id[mid]
                    doc = bbox_cache[mid]
                    page_data = next((p for p in doc["pages"] if p["page"] == xb["page"]), None)
                    if page_data and 0 <= xb["i"] < len(page_data["blocks"]):
                        blk = page_data["blocks"][xb["i"]]
                        is_spread = bool(mat.get("isSpread", False))
                        side = xb.get("spreadSide") if is_spread else None
                        x_lo = 0.485 if (is_spread and side == "right") else 0.0
                        x_hi = 0.515 if (is_spread and side == "left") else 1.0
                        qbox = find_quote_box([blk], quote, x_lo, x_hi) if quote else None
                        if qbox:
                            quote_refined_crops += 1
                        box = qbox or union_block_box([blk], x_lo, x_hi)
                        built_link = {
                            "materialId": mid,
                            "pdfPageStart": xb["page"],
                            "pdfPageEnd": xb["page"],
                            "section": xb["section"],
                            "startAnchor": anchor_from_text(quote or blk.get("text", ""), end=False),
                            "endAnchor": anchor_from_text(quote or blk.get("text", ""), end=True),
                            "boxes": [{"page": xb["page"], **box}],
                            "matchType": mtype,
                        }
                        if is_spread:
                            built_link["spreadSide"] = side or "both"
                        extra_cross_book_hits += 1

                elif mtype != "question-fallback" and pk in src_pages:
                    pg = src_pages[pk]
                    mid = pg["materialId"]
                    mat = catalog_by_id[mid]
                    doc = bbox_cache[mid]
                    page_data = next((p for p in doc["pages"] if p["page"] == pg["page"]), None)
                    # Find matching parent link metadata for section/printedPage
                    parent_link = next(
                        (
                            l
                            for l in q_links
                            if l["materialId"] == mid
                            and l["pdfPageStart"] <= pg["page"] <= l["pdfPageEnd"]
                        ),
                        q_links[0],
                    )
                    if page_data:
                        avail_indices = sorted(b["i"] for b in pg["blocks"])
                        valid_set = set(avail_indices)
                        if isinstance(bs, int) and bs in valid_set:
                            b_lo = bs
                            b_hi = be if (isinstance(be, int) and be in valid_set and be >= b_lo) else b_lo
                            # Keep ranges between bs..be inside avail_indices
                            sel_indices = [idx for idx in avail_indices if b_lo <= idx <= b_hi]
                        elif avail_indices:
                            sel_indices = avail_indices[: min(3, len(avail_indices))]
                        else:
                            sel_indices = []

                        sel_blocks = [page_data["blocks"][i] for i in sel_indices if 0 <= i < len(page_data["blocks"])]
                        if sel_blocks:
                            is_spread = bool(mat.get("isSpread", False))
                            side = pg.get("spreadSide") if is_spread else None
                            x_lo = 0.485 if (is_spread and side == "right") else 0.0
                            x_hi = 0.515 if (is_spread and side == "left") else 1.0
                            qbox = find_quote_box(sel_blocks, quote, x_lo, x_hi) if quote else None
                            if qbox:
                                quote_refined_crops += 1
                            box = qbox or union_block_box(sel_blocks, x_lo, x_hi)
                            first_txt = sel_blocks[0].get("text", "")
                            last_txt = sel_blocks[-1].get("text", "")
                            built_link = {
                                "materialId": mid,
                                "pdfPageStart": pg["page"],
                                "pdfPageEnd": pg["page"],
                                "section": parent_link["section"],
                                "startAnchor": anchor_from_text(quote or first_txt, end=False),
                                "endAnchor": anchor_from_text(quote or last_txt, end=True),
                                "boxes": [{"page": pg["page"], **box}],
                                "matchType": mtype,
                            }
                            if pg.get("printedPage") is not None:
                                built_link["printedPageStart"] = pg["printedPage"]
                            if is_spread:
                                built_link["spreadSide"] = side or parent_link.get("spreadSide", "both")

                if built_link is None:
                    # Fallback cleanly to question's primary link & verified crop
                    mtype = "question-fallback"
                    p_link = q_links[0]
                    p_crop = q_crops[0]
                    built_link = {
                        "materialId": p_link["materialId"],
                        "pdfPageStart": p_link["pdfPageStart"],
                        "pdfPageEnd": p_link["pdfPageEnd"],
                        "section": p_link["section"],
                        "startAnchor": p_link["startAnchor"],
                        "endAnchor": p_link["endAnchor"],
                        "boxes": p_crop["boxes"],
                        "matchType": "question-fallback",
                    }
                    if p_link.get("printedPageStart") is not None:
                        built_link["printedPageStart"] = p_link["printedPageStart"]
                    if catalog_by_id[p_link["materialId"]]["isSpread"]:
                        built_link["spreadSide"] = p_link.get("spreadSide", "both")

                match_counts[mtype] += 1
                q_out[label] = {
                    "isCorrect": is_correct,
                    "explanation": explanation,
                    "links": [built_link],
                }
            compiled[qid] = q_out

    if missing_batches and not allow_partial:
        raise RuntimeError(
            f"{subject_key}: {len(missing_batches)} missing batches ({missing_batches[:10]}...); pass --allow-partial to merge completed batches."
        )
    if errors:
        raise RuntimeError(f"{subject_key}: {len(errors)} validation errors:\n  " + "\n  ".join(errors[:20]))

    # Order output deterministically matching Otazky*.json
    ordered = {q["id"]: compiled[q["id"]] for q in questions if q["id"] in compiled}
    atomic_write_json(out_path, ordered, compact=True)

    total_opts = sum(match_counts.values())
    return {
        "subject": subject_key,
        "questionsCompiled": len(ordered),
        "totalOptions": total_opts,
        "missingBatches": len(missing_batches),
        "matchCounts": match_counts,
        "exactPct": round(100 * match_counts["exact"] / max(1, total_opts), 1),
        "relatedPct": round(100 * match_counts["related"] / max(1, total_opts), 1),
        "fallbackPct": round(100 * match_counts["question-fallback"] / max(1, total_opts), 1),
        "extraCrossBookHits": extra_cross_book_hits,
        "quoteRefinedCrops": quote_refined_crops,
        "fileSizeMB": round(out_path.stat().st_size / (1024 * 1024), 2),
    }


def main() -> int:
    parser = argparse.ArgumentParser(description="Option-level study links pipeline.")
    sub = parser.add_subparsers(dest="cmd", required=True)

    p_prep = sub.add_parser("prepare")
    p_prep.add_argument("--subject", choices=("bio", "chem", "all"), default="all")
    p_prep.add_argument("--batch-size", type=int, default=20)
    p_prep.add_argument("--max-extra", type=int, default=8)
    p_prep.add_argument("--max-block-chars", type=int, default=700)

    p_stat = sub.add_parser("status")
    p_stat.add_argument("--subject", choices=("bio", "chem", "all"), default="all")

    p_comp = sub.add_parser("compile")
    p_comp.add_argument("--subject", choices=("bio", "chem", "all"), default="all")
    p_comp.add_argument("--allow-partial", action="store_true")

    p_pr = sub.add_parser("prompt")
    p_pr.add_argument("subject", choices=("bio", "chem"))
    p_pr.add_argument("batch_id", help="e.g. batch_000")

    args = parser.parse_args()
    catalog = json.loads(CATALOG_PATH.read_text(encoding="utf-8"))
    catalog_by_id = {m["id"]: m for m in catalog}

    subjects = ["bio", "chem"] if getattr(args, "subject", "all") == "all" else [args.subject]

    if args.cmd == "prepare":
        bbox_cache = load_bbox_cache()
        search_index = json.loads(SEARCH_INDEX_PATH.read_text(encoding="utf-8"))
        out = []
        for s in subjects:
            qp = BIO_Q_PATH if s == "bio" else CHEM_Q_PATH
            lp = BIO_LINKS_PATH if s == "bio" else CHEM_LINKS_PATH
            out.append(
                prepare_subject(
                    s, qp, lp, catalog_by_id, bbox_cache, search_index,
                    args.batch_size, args.max_extra, args.max_block_chars,
                )
            )
        print(json.dumps(out, indent=2))
        return 0

    if args.cmd == "status":
        for s in subjects:
            bdir = WORK_DIR / s / "batches"
            rdir = WORK_DIR / s / "results"
            total = len(list(bdir.glob("batch_*.json"))) if bdir.exists() else 0
            done = len(list(rdir.glob("batch_*.json"))) if rdir.exists() else 0
            print(f"{s}: {done}/{total} batches complete")
        return 0

    if args.cmd == "prompt":
        p = WORK_DIR / args.subject / "batches" / f"{args.batch_id}.json"
        print(render_batch_prompt(json.loads(p.read_text(encoding="utf-8"))))
        return 0

    if args.cmd == "compile":
        bbox_cache = load_bbox_cache()
        out = []
        for s in subjects:
            qp = BIO_Q_PATH if s == "bio" else CHEM_Q_PATH
            lp = BIO_LINKS_PATH if s == "bio" else CHEM_LINKS_PATH
            cp = BIO_CROPS_PATH if s == "bio" else CHEM_CROPS_PATH
            op = BIO_OUT_PATH if s == "bio" else CHEM_OUT_PATH
            out.append(compile_subject(s, qp, lp, cp, op, catalog_by_id, bbox_cache, args.allow_partial))
        print(json.dumps(out, indent=2))
        return 0

    return 1


if __name__ == "__main__":
    raise SystemExit(main())
