#!/usr/bin/env python3
"""Parse downloaded SK SCIO PDFs into structured calibration/reference JSON files."""

import json
import os
import re
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
SCIO_DIR = ROOT / "research" / "08_scio"
OUT_DIR = ROOT / "research" / "priprava_martin_kosice" / "jlfuk_martin" / "scio_reference"
OUT_DIR.mkdir(parents=True, exist_ok=True)


def pdftotext(path: Path, two_col_from_p2: bool = False) -> str:
    if not two_col_from_p2:
        return subprocess.check_output(["pdftotext", str(path), "-"], stderr=subprocess.DEVNULL, text=True)
    info = subprocess.check_output(["pdfinfo", str(path)], text=True)
    m = re.search(r"Pages:\s+(\d+)", info)
    pages = int(m.group(1)) if m else 1
    out = [subprocess.check_output(["pdftotext", "-f", "1", "-l", "1", str(path), "-"], stderr=subprocess.DEVNULL, text=True)]
    for p in range(2, pages + 1):
        left = subprocess.check_output(
            ["pdftotext", "-f", str(p), "-l", str(p), "-x", "0", "-y", "60", "-W", "297", "-H", "740", str(path), "-"],
            stderr=subprocess.DEVNULL,
            text=True,
        )
        right = subprocess.check_output(
            ["pdftotext", "-f", str(p), "-l", str(p), "-x", "297", "-y", "60", "-W", "298", "-H", "740", str(path), "-"],
            stderr=subprocess.DEVNULL,
            text=True,
        )
        out.append(left + "\n" + right)
    return "\n".join(out)


def clean_scio_text(raw: str) -> str:
    lines = []
    for line in raw.splitlines():
        s = line.strip()
        if not s:
            lines.append("")
            continue
        if s.startswith("© Scio") or s.startswith("© www.scio.cz"):
            continue
        if "Všetky práva vyhradené" in s or "Žiadna časť tohto materiálu" in s or "Obsah textov úloh nevyjadruje" in s:
            continue
        if re.fullmatch(r"\d{1,2}", s):
            continue
        if s in {"111 verbálna časť 111", "222 analytická časť 222", "verbálna časť", "analytická časť"}:
            continue
        lines.append(line)
    return "\n".join(lines)


def parse_mc_questions(cleaned: str, expected_max: int) -> list[dict]:
    # Split on lines starting with "N." where N is 1..expected_max
    pattern = re.compile(r"(?:^|\n)\s*(\d{1,2})\.\s*\n?(.*?)(?=(?:\n\s*\d{1,2}\.\s*(?:\n|$))|\Z)", re.S)
    items = []
    seen = set()
    for m in pattern.finditer(cleaned):
        qnum = int(m.group(1))
        if not (1 <= qnum <= expected_max) or qnum in seen:
            continue
        body = m.group(2).strip()
        # Locate options (A) ... (B) ... (C) ... (D) ...
        opt_matches = list(re.finditer(r"\(([ABCD])\)\s*", body))
        if len(opt_matches) < 4:
            continue
        # Take the last 4 (A),(B),(C),(D) markers if there were parenthetical notes earlier
        # Actually options are strictly ordered A, B, C, D at the end
        abcd = []
        for idx in range(len(opt_matches) - 3):
            if [opt_matches[idx + k].group(1) for k in range(4)] == ["A", "B", "C", "D"]:
                abcd = opt_matches[idx : idx + 4]
        if not abcd:
            continue
        q_text = re.sub(r"\s+", " ", body[: abcd[0].start()]).strip()
        options = []
        for k in range(4):
            start = abcd[k].end()
            end = abcd[k + 1].start() if k < 3 else len(body)
            opt_text = re.sub(r"\s+", " ", body[start:end]).strip()
            options.append({"label": abcd[k].group(1).lower(), "text": opt_text})
        seen.add(qnum)
        items.append({"number": qnum, "question": q_text, "options": options})
    return sorted(items, key=lambda x: x["number"])


def extract_stats(raw: str) -> dict:
    stats = {}
    for key, pat in [
        ("participants", r"Počet účastníků:\s*([\d\s]+)"),
        ("net_success_pct", r"Čistá úspěšnost:\s*([\d,]+\s*%)"),
        ("median_score", r"Medián skóre:\s*([\d,]+)"),
        ("task_count", r"Počet úloh:\s*(\d+)"),
        ("max_score", r"Max\. možné skóre:\s*([\d,]+)"),
        ("min_score", r"Min\. možné skóre:\s*(-?[\d,]+)"),
    ]:
        m = re.search(pat, raw)
        if m:
            stats[key] = re.sub(r"\s+", " ", m.group(1)).strip()
    return stats


def main():
    # 1. Official 2023/2024 samples WITH keys
    sol_txt = pdftotext(SCIO_DIR / "Riesenie_SK_2024_skoly.pdf")
    vsp_keys = dict(re.findall(r"(\d+)-([ABCD])", sol_txt.split("MAT")[0]))
    bio_keys = dict(re.findall(r"(\d+)\.([ABCD])", sol_txt.split("Bio")[1].split("Che")[0]))
    che_keys = dict(re.findall(r"(\d+)\.([ABCD])", sol_txt.split("Che")[1]))

    bio_2024_raw = clean_scio_text(pdftotext(SCIO_DIR / "BIO_SK_2024_skoly.pdf"))
    vsp_2023_raw = clean_scio_text(pdftotext(SCIO_DIR / "VSP_SK_2023_skoly.pdf"))

    samples = {
        "note": "Oficiálne ukážkové mini-testy Scio pre školy (2023/2024) s oficiálnym kľúčom z Riesenie_SK_2024_skoly.pdf. Určené ako kalibračný/referenčný korpus (© Scio).",
        "bio_2024_keys": bio_keys,
        "che_2024_keys": che_keys,
        "vsp_2023_keys": vsp_keys,
        "bio_2024_parsed": parse_mc_questions(bio_2024_raw, 8),
        "vsp_2023_parsed": parse_mc_questions(vsp_2023_raw, 15),
    }
    (OUT_DIR / "scio_sk_2023_2024_official_samples.json").write_text(
        json.dumps(samples, ensure_ascii=False, indent=2), encoding="utf-8"
    )

    # 2. Sharp 2026 SK calibration corpus (structure + stats + parsed prompts, NO keys)
    sharp_files = [
        ("BIO_SK_2026_04_T6.pdf", "Biology", 40),
        ("BIO_SK_2026_05_T7.pdf", "Biology", 40),
        ("CHE_SK_2026_04_T6.pdf", "Chemistry", 30),
        ("CHE_SK_2026_05_T7.pdf", "Chemistry", 30),
        ("VSP_SK_2026_04_T6_A.pdf", "VSP", 66),
        ("VSP_SK_2026_04_T6_B.pdf", "VSP", 66),
        ("VSP_SK_2026_05_T7.pdf", "VSP", 66),
    ]
    corpus = {
        "note": "Štrukturálny a kalibračný korpus z ostrých slovenských SCIO NPS testov 2026 (bez kľúčov odpovedí). Používať výlučne na analýzu štýlu, náročnosti a tréning/evaluáciu generatívneho agenta (© Scio 2026).",
        "tests": [],
    }
    for fname, subj, n_expected in sharp_files:
        raw = pdftotext(SCIO_DIR / fname, two_col_from_p2=(subj == "Biology"))
        cleaned = clean_scio_text(raw)
        parsed = parse_mc_questions(cleaned, n_expected)
        corpus["tests"].append(
            {
                "source_file": fname,
                "subject": subj,
                "expected_tasks": n_expected,
                "parsed_count": len(parsed),
                "official_stats": extract_stats(raw),
                "tasks": parsed,
            }
        )
        print(f"{fname}: parsed {len(parsed)}/{n_expected} tasks | stats={corpus['tests'][-1]['official_stats']}")

    (OUT_DIR / "scio_sk_2026_calibration_corpus.json").write_text(
        json.dumps(corpus, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    print("Done! Official 2024 Bio parsed:", len(samples["bio_2024_parsed"]), "VSP 2023 parsed:", len(samples["vsp_2023_parsed"]))


if __name__ == "__main__":
    main()
