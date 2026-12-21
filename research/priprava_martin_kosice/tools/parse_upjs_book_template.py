#!/usr/bin/env python3
"""Template parser for converting official UPJŠ 1500+1500 PDF/OCR text + answer key
into app-ready Question[] JSON files and applying UPJS_errata_2026.json automatically.

Usage:
  python3 parse_upjs_book_template.py \\
      --subject Biology \\
      --questions-txt upjs_bio_ocr.txt \\
      --key-txt upjs_bio_key.txt \\
      --errata ../upjs_kosice/UPJS_errata_2026.json \\
      --out ../upjs_kosice/UPJS_OtazkyBio.json

Self-test:
  python3 parse_upjs_book_template.py --self-test
"""

from __future__ import annotations

import argparse
import json
import re
from pathlib import Path

LABELS = ["a", "b", "c", "d", "e", "f", "g", "h"]

Q_HEADER_RE = re.compile(r"^\s*(\d{1,4})[.)]\s+(.+?)\s*$")
OPT_LINE_RE = re.compile(r"^\s*([a-hA-H])[)\.]\s+(.+?)\s*$")
KEY_LINE_RE = re.compile(r"^\s*(\d{1,4})[:.\s-]+([a-hA-H,\s-]*|0|nic|ziadna|žiadna)\s*$", re.IGNORECASE)


def parse_answer_key(text: str) -> dict[int, set[str]]:
    """Parse key lines like '359. a, b, c, d, f' or '12: -' (0 correct)."""
    key: dict[int, set[str]] = {}
    for raw_line in text.splitlines():
        line = raw_line.strip()
        if not line:
            continue
        m = KEY_LINE_RE.match(line)
        if not m:
            continue
        qnum = int(m.group(1))
        vals_raw = m.group(2).lower()
        if vals_raw in {"", "-", "0", "nic", "ziadna", "žiadna"}:
            key[qnum] = set()
        else:
            letters = {ch for ch in re.findall(r"[a-h]", vals_raw)}
            key[qnum] = letters
    return key


def parse_questions(text: str, subject: str, key: dict[int, set[str]]) -> list[dict]:
    """Parse 8-option questions from clean OCR/PDF text."""
    prefix = "UPJS_BIO" if subject == "Biology" else "UPJS_CHEM"
    items: list[dict] = []
    cur_num: int | None = None
    cur_stem_parts: list[str] = []
    cur_opts: dict[str, str] = {}
    cur_opt_label: str | None = None

    def flush():
        nonlocal cur_num, cur_stem_parts, cur_opts, cur_opt_label
        if cur_num is None:
            return
        missing = [lbl for lbl in LABELS if lbl not in cur_opts]
        if missing:
            raise ValueError(f"Question {cur_num} is missing options {missing}")
        correct_set = key.get(cur_num)
        if correct_set is None:
            raise KeyError(f"Missing answer key entry for question {cur_num}")
        items.append(
            {
                "id": f"{prefix}_{cur_num}",
                "subject": subject,
                "question": " ".join(cur_stem_parts).strip(),
                "options": [
                    {
                        "label": lbl,
                        "text": cur_opts[lbl].strip(),
                        "is_correct": lbl in correct_set,
                    }
                    for lbl in LABELS
                ],
            }
        )
        cur_num = None
        cur_stem_parts = []
        cur_opts = {}
        cur_opt_label = None

    for raw_line in text.splitlines():
        line = raw_line.strip()
        if not line:
            continue
        m_opt = OPT_LINE_RE.match(line)
        if cur_num is not None and m_opt:
            lbl = m_opt.group(1).lower()
            cur_opts[lbl] = m_opt.group(2)
            cur_opt_label = lbl
            continue
        m_q = Q_HEADER_RE.match(line)
        if m_q and (cur_num is None or len(cur_opts) == 8):
            flush()
            cur_num = int(m_q.group(1))
            cur_stem_parts = [m_q.group(2)]
            continue
        if cur_num is not None:
            if cur_opt_label is not None:
                cur_opts[cur_opt_label] += " " + line
            else:
                cur_stem_parts.append(line)

    flush()
    return items


def apply_errata(questions: list[dict], errata_path: Path, subject: str) -> int:
    """Apply official faculty errata overrides by question ID."""
    if not errata_path or not errata_path.exists():
        return 0
    data = json.loads(errata_path.read_text(encoding="utf-8"))
    if data.get("subject") != subject:
        return 0
    by_id = {c["id"]: set(c["correctLabels"]) for c in data.get("corrections", [])}
    patched = 0
    for q in questions:
        if q["id"] in by_id:
            target = by_id[q["id"]]
            for opt in q["options"]:
                opt["is_correct"] = opt["label"] in target
            patched += 1
    return patched


def run_self_test():
    sample_q = """
359. Vzorova otazka pre kontrolu errat:
a) moznost A
b) moznost B
c) moznost C
d) moznost D
e) moznost E
f) moznost F
g) moznost G
h) moznost H

360. Druha vzorova otazka:
a) moznost A2
b) moznost B2
c) moznost C2
d) moznost D2
e) moznost E2
f) moznost F2
g) moznost G2
h) moznost H2
"""
    sample_key = "359. a, b\n360. a\n"
    key = parse_answer_key(sample_key)
    parsed = parse_questions(sample_q, "Biology", key)
    errata = Path(__file__).resolve().parents[1] / "upjs_kosice" / "UPJS_errata_2026.json"
    patched = apply_errata(parsed, errata, "Biology")
    assert len(parsed) == 2
    assert patched == 2
    assert [o["label"] for o in parsed[0]["options"] if o["is_correct"]] == ["a", "b", "c", "d", "f"]
    assert [o["label"] for o in parsed[1]["options"] if o["is_correct"]] == ["a", "e", "h"]
    print("Self-test passed: parsed 2 questions and patched 2 errata entries (359, 360).")


def main():
    parser = argparse.ArgumentParser(description="Convert UPJŠ 1500+1500 OCR text to app JSON.")
    parser.add_argument("--self-test", action="store_true")
    parser.add_argument("--subject", choices=["Biology", "Chemistry"])
    parser.add_argument("--questions-txt", type=Path)
    parser.add_argument("--key-txt", type=Path)
    parser.add_argument("--errata", type=Path)
    parser.add_argument("--out", type=Path)
    args = parser.parse_args()

    if args.self_test:
        run_self_test()
        return

    if not all([args.subject, args.questions_txt, args.key_txt, args.out]):
        parser.error("--subject, --questions-txt, --key-txt and --out are required unless --self-test is passed.")

    key = parse_answer_key(args.key_txt.read_text(encoding="utf-8"))
    questions = parse_questions(args.questions_txt.read_text(encoding="utf-8"), args.subject, key)
    patched = apply_errata(questions, args.errata, args.subject)
    args.out.write_text(json.dumps(questions, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Exported {len(questions)} {args.subject} questions (patched {patched} errata) -> {args.out}")


if __name__ == "__main__":
    main()
