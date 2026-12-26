#!/usr/bin/env python3
"""Pipeline for Step 4: Slovak Bio/Chem key-term glossary (`src/data/studyGlossary.json`).

Subcommands:
  prepare  Extract & stem candidate Bio/Chem terms from OtazkyBio.json / OtazkyChem.json
           and emit compact definition batches into study-materials/.glossary-work/.
  status   Show completed / remaining definition batches.
  compile  Merge agent definitions, deterministically match each term/alias to its best
           real textbook page + readable cutout `box` + exact `wordBox` in
           study-materials/.bbox-cache/, and write src/data/studyGlossary.json.
"""

from __future__ import annotations

import argparse
import json
import os
import re
import unicodedata
from collections import Counter, defaultdict
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parent.parent
CATALOG_PATH = REPO_ROOT / "src" / "data" / "studyCatalog.json"
BIO_Q_PATH = REPO_ROOT / "src" / "data" / "OtazkyBio.json"
CHEM_Q_PATH = REPO_ROOT / "src" / "data" / "OtazkyChem.json"
OUT_PATH = REPO_ROOT / "src" / "data" / "studyGlossary.json"

BBOX_DIR = REPO_ROOT / "study-materials" / ".bbox-cache"
SEARCH_INDEX_PATH = BBOX_DIR / "_search_index.json"
WORK_DIR = REPO_ROOT / "study-materials" / ".glossary-work"

WORD_RE = re.compile(r"[a-záčďéíĺľňóôŕšťúýž]{4,}", re.I)
NON_WORD_EDGE_RE = re.compile(r"^[^a-z0-9áčďéíĺľňóôŕšťúýž]+|[^a-z0-9áčďéíĺľňóôŕšťúýž]+$", re.I)

MUST_INCLUDE_TERMS = {
    "Biology": ["ATP", "ADP", "AMP", "DNA", "RNA", "mRNA", "tRNA", "rRNA", "NAD", "NADP", "FAD"],
    "Chemistry": ["pH", "pOH", "ATP", "ADP", "DNA", "RNA", "NAD", "NADP", "FAD"],
}

STOPWORDS = {
    # Pronouns / conjunctions / prepositions / particles / adverbs / numbers
    "ako", "ale", "alebo", "ani", "ano", "bez", "bola", "boli", "bolo", "bude", "budu", "byt",
    "cez", "cize", "coho", "dalsi", "dalsie", "dalsich", "dalsim", "dalsou", "dlhy", "dobre",
    "dole", "dva", "dve", "dvoch", "dvoma", "dalsiu", "este", "hore", "iba", "ich", "ine",
    "inych", "inym", "iny", "jeden", "jedna", "jedneho", "jednej", "jedno", "jednom", "jednu",
    "jeho", "jej", "ked", "ktora", "ktore", "ktoreho", "ktorej", "ktorou", "ktory", "ktorych",
    "ktorym", "kvoli", "len", "lebo", "maju", "mala", "mali", "malo", "maly", "mate", "medzi",
    "menej", "mimo", "mnoho", "moze", "mozu", "mozno", "musia", "musi", "nad", "najma",
    "najvacsi", "najviac", "naopak", "napr", "napriklad", "nas", "nema", "nemaju", "nemoze",
    "nemozu", "nie", "nieco", "niekedy", "niekolko", "niektore", "niektorych", "niektory",
    "nizka", "nizky", "nizsia", "novy", "nove", "novych", "obidva", "okolo", "okrem", "opa",
    "opat", "ostatne", "ostatnych", "pat", "patr", "patri", "patria", "plati", "platia",
    "pod", "podla", "podstatne", "pokial", "pomocou", "popri", "porov", "potom", "prave",
    "pred", "preto", "pretoze", "pri", "priamo", "pripad", "pripade", "pripadne", "proti",
    "prve", "prvy", "prvej", "prveho", "raz", "rovnako", "rovnaky", "rovnake", "rozne",
    "roznych", "rozny", "rozlicne", "sami", "sam", "sama", "seba", "sebe", "sedem", "sest",
    "silne", "silny", "skoro", "slabo", "spolu", "spravna", "spravne", "spravny", "stále",
    "stale", "styri", "styroch", "sucasne", "sucast", "sucastou", "svoj", "svoja", "svoje",
    "svojho", "svojich", "svojim", "svojou", "tak", "take", "takmer", "takto", "taky", "tam",
    "tato", "teda", "ten", "tento", "tie", "tieto", "tiez", "toho", "tohto", "tom", "tomto",
    "toto", "treba", "treti", "tri", "troch", "tvar", "tvori", "tvoria", "tvo", "tyka",
    "tykaju", "tym", "tymto", "týka", "urcite", "urcity", "velka", "velke", "velky", "velmi",
    "viac", "viacer", "viacerych", "vlastne", "vlastny", "von", "vsetci", "vsetka", "vsetko",
    "vsetky", "vsetkych", "vsetkym", "vsak", "vysoka", "vysoke", "vysoky", "vyssia", "vyssie",
    "vyssich", "vyuziva", "vyuzivaju", "vzdy", "zacal", "zacina", "zacinaju", "zas", "zato",
    "zatial", "zelena", "zlta", "znamy", "znamena", "znova", "zvycajne", "zvys",
    # Common generic exam verbs/nouns
    "byl", "cast", "casti", "celom", "cela", "cele", "cely", "cislo", "clovek", "cloveka",
    "cloveku", "dava", "daju", "deli", "delia", "dolezite", "dost", "druh", "druhy", "druhu",
    "druhov", "fakt", "form", "forma", "formy", "funkcia", "funkcie", "funkciu", "hlavne",
    "hodnota", "hodnoty", "hodnotu", "charakter", "ide", "iny", "iste", "jeho", "javy",
    "jednotka", "jednotky", "kladne", "klade", "konci", "konkretne", "kratsi", "kratky",
    "lave", "lava", "lavu", "lavy", "lava", "ludi", "ludsky", "ludskeho", "ludskom", "male",
    "maly", "mena", "meni", "menia", "menej", "miesto", "mieste", "mnoz", "mnozstvo", "moct",
    "moznost", "nasledne", "nastava", "nastat", "nastane", "nachadza", "nachadzaju", "nazov",
    "nazyva", "nazyvaju", "nebo", "nespravne", "obsahuje", "obsahuju", "odlisuje", "odpov",
    "opat", "opisuje", "organ", "otazka", "oznacuje", "oznacuju", "pocas", "pocet", "pociat",
    "podiel", "podmien", "podmienok", "pohyb", "pohybuje", "pochadza", "pokus", "porovn",
    "poskytuje", "posob", "posobi", "postup", "potreb", "pouziva", "pouzivaju", "pravdepodob",
    "pravde", "prave", "prava", "pravu", "pravy", "prebieha", "prebiehaju", "predstavuje",
    "predstavuju", "prejav", "prejavuje", "premen", "prenasa", "preto", "priebeh", "priebehu",
    "prij", "priklad", "pril", "princip", "pritom", "prito", "proces", "prostred", "prvy",
    "rast", "reaguje", "reaguju", "rozdiel", "rozlis", "roztok", "sada", "sklada", "skladaju",
    "skuma", "skumaju", "skupina", "skupiny", "skupinu", "skupin", "sluzi", "smer", "sposob",
    "sposobuje", "spol", "spociva", "sprav", "staci", "stava", "stav", "stavy", "strane",
    "stud", "sucet", "suvis", "telo", "tela", "tele", "tieto", "tvori", "typu", "typy",
    "ucast", "ucastni", "ucin", "udava", "ukaz", "ulohu", "umoznuje", "urcuje", "uroven",
    "usporiad", "vlastnost", "vlastnosti", "vnutri", "vodne", "vodny", "voda", "vody", "vode",
    "vonkajsi", "vplyv", "vratane", "vyjadruje", "vykon", "vykonava", "vyluc", "vyskyt",
    "vyskytuje", "vyskytuju", "vysled", "vyssie", "vyznam", "vznik", "vznika", "vznikaju",
    "vznikne", "vzniknu", "vztah", "zabezpecuje", "zabranuje", "zachovava", "zahrna",
    "zaklad", "zakladna", "zakladne", "zakladny", "zalezi", "zaobera", "zapric", "zaru",
    "zastup", "zavis", "zavisi", "zisk", "ziskava", "zlozen", "zlozenie", "zlozka", "zmena",
    "zmeny", "zmiz", "znak", "znaky", "znaku", "zniz", "znizuje", "zost", "zvys", "zvysuje",
    "ziadna", "ziadne", "ziadny", "ziv", "zive", "zivy", "zivych",
}

SLOVAK_SUFFIXES = (
    "ami", "och", "ych", "ymi", "ovy", "ova", "ove", "ovi", "ov", "om", "ou", "iu", "ie", "ia",
    "im", "in", "ej", "mu", "ho", "u", "y", "i", "a", "e", "o",
)


def round4(v: float) -> float:
    return round(v, 4)


def clamp(v: float, lo: float, hi: float) -> float:
    return max(lo, min(hi, v))


def strip_norm(text: str) -> str:
    nfd = unicodedata.normalize("NFD", text)
    return "".join(ch for ch in nfd if unicodedata.category(ch) != "Mn").lower()


def simple_stem(norm_word: str) -> str:
    if len(norm_word) <= 5:
        return norm_word
    for suf in SLOVAK_SUFFIXES:
        if norm_word.endswith(suf) and len(norm_word) - len(suf) >= 5:
            return norm_word[: -len(suf)]
    return norm_word


def atomic_write_json(path: Path, data: Any, compact: bool = False) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(path.suffix + ".tmp")
    with tmp.open("w", encoding="utf-8") as f:
        if compact:
            json.dump(data, f, ensure_ascii=False, separators=(",", ":"))
        else:
            json.dump(data, f, ensure_ascii=False, indent=2)
    os.replace(tmp, path)


def extract_candidates(
    subject_label: str,
    questions_path: Path,
    search_tokens: set[str],
    top_n: int,
) -> list[dict[str, Any]]:
    qs = json.loads(questions_path.read_text(encoding="utf-8"))
    freq = Counter()
    surfaces: dict[str, Counter] = defaultdict(Counter)

    for q in qs:
        txt = q["question"] + " " + " ".join(o["text"] for o in q["options"])
        for m in WORD_RE.finditer(txt):
            w = m.group(0).lower()
            nw = strip_norm(w)
            if len(nw) < 4 or nw in STOPWORDS:
                continue
            freq[nw] += 1
            surfaces[nw][w] += 1

    # Group by simple Slovak stem
    groups: dict[str, dict[str, Any]] = {}
    for nw, cnt in freq.items():
        if nw not in search_tokens:
            continue
        stem = simple_stem(nw)
        if stem in STOPWORDS:
            continue
        g = groups.setdefault(stem, {"stem": stem, "total": 0, "forms": Counter()})
        g["total"] += cnt
        g["forms"][nw] += cnt

    ranked = sorted(groups.values(), key=lambda g: (-g["total"], g["stem"]))

    # Emit top_n plus guaranteed short exam abbreviations
    out: list[dict[str, Any]] = []
    seen_stems: set[str] = set()
    for term in MUST_INCLUDE_TERMS.get(subject_label, []):
        nt = strip_norm(term)
        seen_stems.add(nt)
        out.append({"hint": term, "freq": 999, "forms": [nt]})

    for g in ranked:
        if len(out) >= top_n:
            break
        if g["stem"] in seen_stems:
            continue
        # Drop pure numbers / ultra-generic short fragments
        if g["total"] < 2:
            break
        top_forms = [f for f, _ in g["forms"].most_common(6)]
        # Best readable surface form
        best_norm = top_forms[0]
        best_surface = surfaces[best_norm].most_common(1)[0][0]
        out.append({"hint": best_surface, "freq": g["total"], "forms": top_forms})
        seen_stems.add(g["stem"])
    return out


def prepare(batch_size: int, top_per_subject: int) -> list[dict[str, Any]]:
    sidx = json.loads(SEARCH_INDEX_PATH.read_text(encoding="utf-8"))
    search_tokens = set(sidx["tokens"].keys())

    summaries = []
    for key, label, qpath in [
        ("bio", "Biology", BIO_Q_PATH),
        ("chem", "Chemistry", CHEM_Q_PATH),
    ]:
        cands = extract_candidates(label, qpath, search_tokens, top_per_subject)
        bdir = WORK_DIR / key / "batches"
        bdir.mkdir(parents=True, exist_ok=True)
        for old in bdir.glob("batch_*.json"):
            old.unlink()
        num_batches = (len(cands) + batch_size - 1) // batch_size
        for i in range(num_batches):
            chunk = cands[i * batch_size : (i + 1) * batch_size]
            packet = {
                "subject": label,
                "subjectKey": key,
                "batchId": f"batch_{i:03d}",
                "candidates": chunk,
            }
            atomic_write_json(bdir / f"batch_{i:03d}.json", packet, compact=True)
        summaries.append({"subject": key, "candidates": len(cands), "batches": num_batches})
    return summaries


def render_prompt(subject: str, batch_id: str) -> str:
    p = WORK_DIR / subject / "batches" / f"{batch_id}.json"
    pkt = json.loads(p.read_text(encoding="utf-8"))
    lines = [
        f"Subject: {pkt['subject']} | Glossary Batch: {pkt['batchId']} ({len(pkt['candidates'])} candidate word groups)",
        "",
        "Task: From the candidate groups below (extracted from LF UK medical entrance exam questions), SELECT ONLY genuine",
        f"{pkt['subject']} / medical-exam domain terms (concepts, organelles, tissues, organs, hormones, enzymes, compounds, elements, bonds, laws, reactions, processes, genetic/ecological/chemical terms).",
        "",
        "Skip/DROP generic non-domain words (adjectives like 'krátky'/'rôzny'/'spoločný', generic verbs, ordinals, everyday words, counting words).",
        "",
        "For EACH kept term, return:",
        "- `term`: Clean canonical Slovak nominative singular form with proper diacritics (e.g. `ribozóm`, `mitóza`, `kovalentná väzba` or `enzým`, `elektrolyt`, `oxidácia`, `ATP`). Preserve uppercase for acronyms (`DNA`, `ATP`, `pH`, `FAD`).",
        "- `d`: Concise, medically/chemically accurate 1-sentence Slovak definition (exam-ready, max ~180 chars).",
        "- `a`: Array of lowercase diacritic-stripped alias strings from the group's `forms` (plus the term's own stripped form!) so clicking any inflection matches this entry.",
        "",
        "Rules:",
        "- Keep high signal: typically 50–80% of candidates are real domain terms.",
        "- Do NOT duplicate the same canonical term within a batch.",
        "- Write ALL `d` definitions in clean, accurate Slovak.",
        "- Call `finish` directly with `{ \"entries\": [ ... ] }`. Do NOT call any other tools.",
        "",
        "=== CANDIDATES ===",
    ]
    for idx, c in enumerate(pkt["candidates"]):
        lines.append(f"{idx+1}. {c['hint']} (freq={c['freq']}) | forms: {', '.join(c['forms'])}")
    return "\n".join(lines)


def find_best_book_occurrence(
    search_forms: list[str],
    subject: str,
    catalog_by_id: dict[str, dict[str, Any]],
    bbox_cache: dict[str, dict[str, Any]],
    search_index: dict[str, Any],
) -> dict[str, Any] | None:
    mats = search_index["materials"]
    tokens = search_index["tokens"]

    norm_forms = sorted({strip_norm(f) for f in search_forms if len(f.strip()) >= 2}, key=len, reverse=True)
    if not norm_forms:
        return None

    # Gather candidate (priority, materialId, page) tuples
    page_scores: dict[tuple[str, int], int] = {}
    for form in norm_forms[:8]:
        postings = tokens.get(form)
        if not postings:
            continue
        for row in postings:
            mid = mats[row[0]]
            mat = catalog_by_id.get(mid)
            if not mat:
                continue
            subj_match = (subject == "Both") or (mat["subject"] == subject)
            if subj_match and mat["category"] in ("textbook", "supplement"):
                prio = 30
            elif subj_match:
                prio = 20
            elif mat["category"] in ("textbook", "supplement"):
                prio = 10
            else:
                prio = 5
            for pn in row[1:]:
                key = (mid, pn)
                # Slight bonus for matching the exact canonical form first
                form_bonus = 4 if form == norm_forms[0] else 0
                page_scores[key] = max(page_scores.get(key, 0), prio + form_bonus)

    if not page_scores:
        return None

    # Evaluate top ~24 candidate pages to pick the most definition-like block
    top_pages = sorted(page_scores.items(), key=lambda x: (-x[1], x[0][0], x[0][1]))[:24]
    form_set = set(norm_forms)

    best_hit: tuple[float, dict[str, Any]] | None = None
    for (mid, pn), base_prio in top_pages:
        doc = bbox_cache.get(mid)
        mat = catalog_by_id[mid]
        if not doc:
            continue
        page_data = next((p for p in doc["pages"] if p["page"] == pn), None)
        if not page_data:
            continue

        for blk in page_data.get("blocks", []):
            words = blk.get("words", [])
            if len(words) < 3:
                continue
            hit_word = None
            hit_idx = -1
            for wi, w in enumerate(words):
                cleaned = NON_WORD_EDGE_RE.sub("", w["t"])
                nw = strip_norm(cleaned)
                if nw in form_set:
                    hit_word = w
                    hit_idx = wi
                    break
            if hit_word is None:
                continue

            btxt = " ".join(blk.get("text", "").split())
            btxt_low = btxt.lower()
            score = float(base_prio)
            # Prefer definition-like blocks!
            if " je " in btxt_low or " = " in btxt_low or " – " in btxt or " - " in btxt:
                score += 6.0
            if ":" in btxt[:40]:
                score += 3.0
            if hit_idx <= 4:
                score += 5.0  # Term introduced near start of paragraph/definition!
            if 60 <= len(btxt) <= 550:
                score += 4.0  # Clean readable paragraph length
            elif len(btxt) < 25:
                score -= 4.0  # Probably just a diagram label

            if best_hit is None or score > best_hit[0]:
                is_spread = bool(mat.get("isSpread", False))
                spread_side = None
                x_lo, x_hi = 0.0, 1.0
                if is_spread:
                    mid_x = blk["x"] + blk["w"] * 0.5
                    if mid_x < 0.5:
                        spread_side = "left"
                        x_hi = 0.515
                    else:
                        spread_side = "right"
                        x_lo = 0.485

                # Readable paragraph cutout around hit_word (full block width, min_h >= 0.085)
                pad_x, pad_y, min_h = 0.010, 0.012, 0.085
                wy0 = hit_word["y"]
                wy1 = hit_word["y"] + hit_word["h"]
                cur_h = wy1 - wy0
                if cur_h < min_h:
                    extra = (min_h - cur_h) * 0.5
                    wy0 -= extra
                    wy1 += extra
                bx0 = clamp(blk["x"] - pad_x, x_lo, x_hi)
                by0 = clamp(wy0 - pad_y, 0.0, 1.0)
                bx1 = clamp(blk["x"] + blk["w"] + pad_x, bx0 + 0.001, x_hi)
                by1 = clamp(wy1 + pad_y, by0 + 0.001, 1.0)
                rx = round4(bx0)
                ry = round4(by0)
                crop_box = {
                    "page": pn,
                    "x": rx,
                    "y": ry,
                    "w": round4(min(1.0 - rx, bx1 - bx0)),
                    "h": round4(min(1.0 - ry, by1 - by0)),
                }

                # Exact word highlight box
                wx0 = clamp(hit_word["x"] - 0.002, x_lo, x_hi)
                wy0_e = clamp(hit_word["y"] - 0.002, 0.0, 1.0)
                wx1 = clamp(hit_word["x"] + hit_word["w"] + 0.002, wx0 + 0.001, x_hi)
                wy1_e = clamp(hit_word["y"] + hit_word["h"] + 0.002, wy0_e + 0.001, 1.0)
                wrx = round4(wx0)
                wry = round4(wy0_e)
                word_box = {
                    "page": pn,
                    "x": wrx,
                    "y": wry,
                    "w": round4(min(1.0 - wrx, wx1 - wx0)),
                    "h": round4(min(1.0 - wry, wy1_e - wy0_e)),
                }

                section = ""
                printed_page = None
                for te in mat.get("toc", []):
                    te_end = te.get("pdfPageEnd", te["pdfPageStart"])
                    if te["pdfPageStart"] <= pn <= te_end:
                        section = f"{te['section']} {te['title']}".strip()
                        if te.get("printedPageStart") is not None:
                            printed_page = int(te["printedPageStart"]) + (pn - int(te["pdfPageStart"])) * (2 if is_spread else 1)

                res: dict[str, Any] = {
                    "materialId": mid,
                    "pdfPage": pn,
                    "section": section or mat["shortTitle"],
                    "box": crop_box,
                    "wordBox": word_box,
                }
                if printed_page is not None:
                    res["printedPage"] = printed_page
                if is_spread:
                    res["spreadSide"] = spread_side or "both"
                best_hit = (score, res)

    return best_hit[1] if best_hit else None


def compile_glossary() -> dict[str, Any]:
    catalog = json.loads(CATALOG_PATH.read_text(encoding="utf-8"))
    catalog_by_id = {m["id"]: m for m in catalog}
    search_index = json.loads(SEARCH_INDEX_PATH.read_text(encoding="utf-8"))
    bbox_cache = {
        p.stem: json.loads(p.read_text(encoding="utf-8"))
        for p in BBOX_DIR.glob("*.json")
        if not p.name.startswith("_")
    }

    entries: dict[str, dict[str, Any]] = {}
    missing_book_hit = 0
    deduped = 0

    for key, subject_label in [("bio", "Biology"), ("chem", "Chemistry")]:
        rdir = WORK_DIR / key / "results"
        if not rdir.exists():
            raise RuntimeError(f"Missing results dir {rdir}")
        for rf in sorted(rdir.glob("batch_*.json")):
            data = json.loads(rf.read_text(encoding="utf-8"))
            for item in data.get("entries", []):
                term = str(item.get("term", "")).strip()
                definition = str(item.get("d", "")).strip()
                if not term or len(definition) < 12:
                    continue
                norm_key = strip_norm(term).replace(" ", "_")
                aliases_raw = [strip_norm(a).strip() for a in item.get("a", []) if a and str(a).strip()]
                canon_norm = strip_norm(term)
                aliases = sorted({a for a in aliases_raw + [canon_norm] if a})

                if norm_key in entries:
                    deduped += 1
                    existing = entries[norm_key]
                    if existing["subject"] != subject_label:
                        existing["subject"] = "Both"
                    existing["aliases"] = sorted(set(existing["aliases"]) | set(aliases))
                    continue

                occ = find_best_book_occurrence(aliases, subject_label, catalog_by_id, bbox_cache, search_index)
                entry: dict[str, Any] = {
                    "term": term,
                    "subject": subject_label,
                    "aliases": aliases,
                    "definition": definition,
                }
                if occ:
                    entry.update(occ)
                else:
                    missing_book_hit += 1
                entries[norm_key] = entry

    # Alias lookup index for O(1) client-side word lookup
    alias_index: dict[str, str] = {}
    for k, e in entries.items():
        for a in e["aliases"]:
            # Prefer exact key owner if collision occurs
            if a not in alias_index or a == strip_norm(e["term"]):
                alias_index[a] = k

    sorted_entries = {k: entries[k] for k in sorted(entries.keys())}
    sorted_aliases = {k: alias_index[k] for k in sorted(alias_index.keys())}

    payload = {
        "version": 1,
        "count": len(sorted_entries),
        "entries": sorted_entries,
        "aliasIndex": sorted_aliases,
    }
    atomic_write_json(OUT_PATH, payload, compact=True)
    return {
        "glossaryTerms": len(sorted_entries),
        "aliasCount": len(sorted_aliases),
        "dedupedCrossSubject": deduped,
        "withBookBox": len(sorted_entries) - missing_book_hit,
        "missingBookBox": missing_book_hit,
        "fileSizeKB": round(OUT_PATH.stat().st_size / 1024, 1),
    }


def main() -> int:
    parser = argparse.ArgumentParser(description="Slovak Bio/Chem glossary pipeline.")
    sub = parser.add_subparsers(dest="cmd", required=True)
    p_prep = sub.add_parser("prepare")
    p_prep.add_argument("--batch-size", type=int, default=100)
    p_prep.add_argument("--top", type=int, default=600)
    p_pr = sub.add_parser("prompt")
    p_pr.add_argument("subject", choices=("bio", "chem"))
    p_pr.add_argument("batch_id")
    sub.add_parser("status")
    sub.add_parser("compile")

    args = parser.parse_args()
    if args.cmd == "prepare":
        print(json.dumps(prepare(args.batch_size, args.top), indent=2))
        return 0
    if args.cmd == "prompt":
        print(render_prompt(args.subject, args.batch_id))
        return 0
    if args.cmd == "status":
        for s in ("bio", "chem"):
            bdir = WORK_DIR / s / "batches"
            rdir = WORK_DIR / s / "results"
            t = len(list(bdir.glob("batch_*.json"))) if bdir.exists() else 0
            d = len(list(rdir.glob("batch_*.json"))) if rdir.exists() else 0
            print(f"{s}: {d}/{t} batches complete")
        return 0
    if args.cmd == "compile":
        print(json.dumps(compile_glossary(), indent=2))
        return 0
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
