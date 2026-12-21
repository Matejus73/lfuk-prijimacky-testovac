#!/usr/bin/env python3
"""Validate all generated question banks, explanations, configs, and study material indexes
against src/types.ts contracts and repo file existence.
"""

from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
STAGING = ROOT / "research" / "priprava_martin_kosice"

VALID_4 = ["a", "b", "c", "d"]
VALID_8 = ["a", "b", "c", "d", "e", "f", "g", "h"]


def validate_question_bank(
    bank_path: Path,
    expected_subject: str,
    expected_labels: list[str],
    single_choice: bool,
    explanation_ids: set[str] | None = None,
    min_q_len: int = 8,
    allow_dup_texts: bool = False,
) -> tuple[int, dict[int, int]]:
    assert bank_path.exists(), f"Missing bank: {bank_path}"
    data = json.loads(bank_path.read_text(encoding="utf-8"))
    assert isinstance(data, list) and len(data) > 0, f"Empty/non-list bank: {bank_path}"

    seen_ids: set[str] = set()
    correct_hist: dict[int, int] = {}

    for i, item in enumerate(data):
        assert set(item.keys()) == {"id", "subject", "question", "options"}, f"{bank_path}[{i}] bad keys: {item.keys()}"
        qid = item["id"]
        assert isinstance(qid, str) and qid.strip(), f"{bank_path}[{i}] empty id"
        assert qid not in seen_ids, f"{bank_path}: duplicate id {qid}"
        seen_ids.add(qid)

        assert item["subject"] == expected_subject, f"{qid}: subject={item['subject']} != {expected_subject}"
        assert isinstance(item["question"], str) and len(item["question"].strip()) >= min_q_len, f"{qid}: short/empty question"

        opts = item["options"]
        assert isinstance(opts, list) and len(opts) == len(expected_labels), f"{qid}: options len={len(opts)}"
        labels = []
        texts = []
        correct_cnt = 0
        for opt in opts:
            assert set(opt.keys()) == {"label", "text", "is_correct"}, f"{qid}: bad option keys"
            assert isinstance(opt["label"], str)
            assert isinstance(opt["text"], str) and opt["text"].strip(), f"{qid} option {opt['label']} empty"
            assert isinstance(opt["is_correct"], bool), f"{qid} option {opt['label']} non-bool is_correct"
            labels.append(opt["label"])
            texts.append(opt["text"])
            if opt["is_correct"]:
                correct_cnt += 1

        assert labels == expected_labels, f"{qid}: labels={labels} != {expected_labels}"
        if not allow_dup_texts:
            assert len(set(texts)) == len(expected_labels), f"{qid}: duplicate option texts"
        if single_choice:
            assert correct_cnt == 1, f"{qid}: single-choice must have exactly 1 correct, got {correct_cnt}"
        else:
            assert 0 <= correct_cnt <= 8, f"{qid}: invalid correct_cnt={correct_cnt}"

        correct_hist[correct_cnt] = correct_hist.get(correct_cnt, 0) + 1

    if explanation_ids is not None:
        missing_exp = seen_ids - explanation_ids
        assert not missing_exp, f"{bank_path}: missing explanations for {sorted(missing_exp)[:5]}"

    return len(data), dict(sorted(correct_hist.items()))


def load_explanations(path: Path) -> set[str]:
    assert path.exists(), f"Missing explanations: {path}"
    data = json.loads(path.read_text(encoding="utf-8"))
    assert isinstance(data, list) and data
    ids = set()
    for row in data:
        assert isinstance(row.get("id"), str) and row["id"]
        assert isinstance(row.get("explanation"), str) and len(row["explanation"].strip()) >= 10
        assert row["id"] not in ids, f"Duplicate explanation id {row['id']}"
        ids.add(row["id"])
    return ids


def validate_configs_and_paths():
    cfg_path = STAGING / "schools_config.json"
    cfg = json.loads(cfg_path.read_text(encoding="utf-8"))
    assert {s["id"] for s in cfg["schools"]} == {"lfuk", "jlfuk", "upjs"}
    for school in cfg["schools"]:
        for key, rel in school.get("dataFiles", {}).items():
            full = ROOT / rel
            assert full.exists(), f"schools_config {school['id']}.{key} missing path: {rel}"

    idx_path = STAGING / "ucebne_materialy_sk" / "study_materials_index.json"
    idx = json.loads(idx_path.read_text(encoding="utf-8"))
    mat_ids = set()
    for m in idx["materials"]:
        assert m["id"] not in mat_ids
        mat_ids.add(m["id"])
        assert (ROOT / m["path"]).exists(), f"Missing study material: {m['path']}"
        for rf in m.get("relatedFiles", []):
            assert (ROOT / rf).exists(), f"Missing related study file: {rf}"

    plan_path = STAGING / "ucebne_materialy_sk" / "LFUK_Bratislava_studijny_plan.json"
    plan = json.loads(plan_path.read_text(encoding="utf-8"))
    for section, topics in plan["studyPlan"].items():
        for topic in topics:
            for pm in topic["primaryMaterials"]:
                assert pm["materialId"] in mat_ids, f"LFUK plan references unknown materialId: {pm['materialId']}"

    for rel in [
        "jlfuk_martin/JLFUK_syllabus.json",
        "jlfuk_martin/scio_reference/scio_sk_2023_2024_official_samples.json",
        "jlfuk_martin/scio_reference/scio_sk_2026_calibration_corpus.json",
        "upjs_kosice/UPJS_errata_2026.json",
        "upjs_kosice/UPJS_syllabus.json",
        "00_IMPLEMENTACNA_SPECIFIKACIA.md",
    ]:
        p = STAGING / rel
        assert p.exists(), f"Missing expected deliverable: {rel}"


def main():
    validate_configs_and_paths()

    jlf_exp_ids = load_explanations(STAGING / "jlfuk_martin" / "JLFUK_explanations.json")
    jb, jbh = validate_question_bank(STAGING / "jlfuk_martin" / "JLFUK_OtazkyBio.json", "Biology", VALID_4, True, jlf_exp_ids)
    jc, jch = validate_question_bank(STAGING / "jlfuk_martin" / "JLFUK_OtazkyChem.json", "Chemistry", VALID_4, True, jlf_exp_ids)
    jv, jvh = validate_question_bank(STAGING / "jlfuk_martin" / "JLFUK_OtazkyVSP.json", "VSP", VALID_4, True, jlf_exp_ids)

    upjs_exp_ids = load_explanations(STAGING / "upjs_kosice" / "UPJS_explanations.json")
    ub, ubh = validate_question_bank(STAGING / "upjs_kosice" / "UPJS_OtazkyBio_starter.json", "Biology", VALID_8, False, upjs_exp_ids)
    uc, uch = validate_question_bank(STAGING / "upjs_kosice" / "UPJS_OtazkyChem_starter.json", "Chemistry", VALID_8, False, upjs_exp_ids)

    # Also cross-check existing app LFUK banks (read-only schema parity)
    lb, lbh = validate_question_bank(ROOT / "src" / "data" / "OtazkyBio.json", "Biology", VALID_8, False, min_q_len=1, allow_dup_texts=True)
    lc, lch = validate_question_bank(ROOT / "src" / "data" / "OtazkyChem.json", "Chemistry", VALID_8, False, min_q_len=1, allow_dup_texts=True)

    print(f"JLF UK Martin : Bio={jb} {jbh}, Chem={jc} {jch}, VSP={jv} {jvh}, Explanations={len(jlf_exp_ids)}")
    print(f"UPJS LF Kosice: Bio={ub} {ubh}, Chem={uc} {uch}, Explanations={len(upjs_exp_ids)}")
    print(f"LFUK parity   : Bio={lb} {lbh}, Chem={lc} {lch}")
    print("ALL VALIDATIONS PASSED.")


if __name__ == "__main__":
    main()
