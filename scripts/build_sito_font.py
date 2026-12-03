#!/usr/bin/env python3
"""
Builds `src/assets/fonts/sito-colander-variable.ttf` from the source
`hoss-round-xnarrow-variable.ttf`, preserving all 4 variable axes
(wght, HOLE, HRND, RAND) while:
  1. Replacing the uniform lsb=5/rsb=10 sidebearings with 2D-profile
     optical sidebearings (giving broad-surface glyphs like S proper
     breathing room).
  2. Fixing gvar phantom point deltas along the wght axis so bold/black
     weights (e.g. wght=1120) never eat up sidebearings or collide.
  3. Computing 2D optical pair kerning across A-Z, 0-9, and punctuation
     and writing both OpenType `GPOS` (kern feature) and legacy `kern`
     (format 0) tables so CSS text and the WebGL SDF renderer share
     identical optical spacing.
"""

from __future__ import annotations

import math
import os
import struct
import sys
from pathlib import Path

SOURCE_TTF = Path("/home/matejsucak/Downloads/hoss-round-xnarrow-variable.ttf")
OUT_TTF = Path(__file__).resolve().parent.parent / "src" / "assets" / "fonts" / "sito-colander-variable.ttf"

# Target reference optical gap between two straight vertical stems (like H + H) at wght=700
TARGET_STEM_PAIR_GAP = 26.0
MIN_PHYSICAL_GAP = 16.0
SAMPLE_YS = [20 + i * 20 for i in range(35)]  # 20..700 across cap height 720


def parse_ttf_tables(data: bytes) -> dict[str, bytes]:
    num_tables = struct.unpack(">H", data[4:6])[0]
    tables: dict[str, bytes] = {}
    for i in range(num_tables):
        off = 12 + i * 16
        tag = data[off : off + 4].decode("ascii")
        tbl_off, tbl_len = struct.unpack(">II", data[off + 8 : off + 16])
        tables[tag] = data[tbl_off : tbl_off + tbl_len]
    return tables


def calc_checksum(buf: bytes) -> int:
    padded = buf + b"\x00" * ((4 - len(buf) % 4) % 4)
    total = 0
    for i in range(0, len(padded), 4):
        total = (total + struct.unpack(">I", padded[i : i + 4])[0]) & 0xFFFFFFFF
    return total


def build_ttf(tables: dict[str, bytes]) -> bytes:
    tags = sorted(tables.keys())
    num_tables = len(tags)
    max_pow2 = 1
    entry_selector = 0
    while max_pow2 * 2 <= num_tables:
        max_pow2 *= 2
        entry_selector += 1
    search_range = max_pow2 * 16
    range_shift = num_tables * 16 - search_range

    header = struct.pack(">IHHHH", 0x00010000, num_tables, search_range, entry_selector, range_shift)
    dir_size = 12 + num_tables * 16

    # Zero out head.checkSumAdjustment before computing checksums
    head = bytearray(tables["head"])
    head[8:12] = b"\x00\x00\x00\x00"
    tables["head"] = bytes(head)

    offset = dir_size
    directory = bytearray()
    body = bytearray()
    head_offset = 0

    for tag in tags:
        raw = tables[tag]
        csum = calc_checksum(raw)
        if tag == "head":
            head_offset = offset
        directory.extend(tag.encode("ascii"))
        directory.extend(struct.pack(">III", csum, offset, len(raw)))
        pad = (4 - len(raw) % 4) % 4
        body.extend(raw)
        body.extend(b"\x00" * pad)
        offset += len(raw) + pad

    full = bytearray(header + directory + body)
    whole_csum = calc_checksum(bytes(full))
    adj = (0xB1B0AFBA - whole_csum) & 0xFFFFFFFF
    full[head_offset + 8 : head_offset + 12] = struct.pack(">I", adj)
    return bytes(full)


def decode_simple_glyph(raw: bytes):
    if not raw:
        return None
    n_contours, x_min, y_min, x_max, y_max = struct.unpack(">5h", raw[:10])
    if n_contours <= 0:
        return None
    ends = list(struct.unpack(f">{n_contours}H", raw[10 : 10 + 2 * n_contours]))
    n_pts = ends[-1] + 1
    inst_len = struct.unpack(">H", raw[10 + 2 * n_contours : 12 + 2 * n_contours])[0]
    inst = raw[12 + 2 * n_contours : 12 + 2 * n_contours + inst_len]
    p = 12 + 2 * n_contours + inst_len

    flags: list[int] = []
    while len(flags) < n_pts:
        fl = raw[p]
        p += 1
        flags.append(fl)
        if fl & 8:
            rep = raw[p]
            p += 1
            flags.extend([fl] * rep)

    xs: list[int] = []
    cx = 0
    for fl in flags:
        if fl & 2:
            dx = raw[p]
            p += 1
            if not (fl & 16):
                dx = -dx
        elif fl & 16:
            dx = 0
        else:
            dx = struct.unpack(">h", raw[p : p + 2])[0]
            p += 2
        cx += dx
        xs.append(cx)

    ys: list[int] = []
    cy = 0
    for fl in flags:
        if fl & 4:
            dy = raw[p]
            p += 1
            if not (fl & 32):
                dy = -dy
        elif fl & 32:
            dy = 0
        else:
            dy = struct.unpack(">h", raw[p : p + 2])[0]
            p += 2
        cy += dy
        ys.append(cy)

    return {
        "n_contours": n_contours,
        "ends": ends,
        "inst": inst,
        "flags": flags,
        "xs": xs,
        "ys": ys,
        "bbox": (x_min, y_min, x_max, y_max),
    }


def encode_simple_glyph(g) -> bytes:
    xs = g["xs"]
    ys = g["ys"]
    flags = g["flags"]
    ends = g["ends"]
    inst = g["inst"]
    n_contours = g["n_contours"]

    x_min, x_max = min(xs), max(xs)
    y_min, y_max = min(ys), max(ys)

    out = bytearray()
    out.extend(struct.pack(">5h", n_contours, x_min, y_min, x_max, y_max))
    out.extend(struct.pack(f">{n_contours}H", *ends))
    out.extend(struct.pack(">H", len(inst)))
    out.extend(inst)

    out_flags = bytearray()
    out_x = bytearray()
    out_y = bytearray()

    prev_x = 0
    prev_y = 0
    for idx in range(len(xs)):
        on_curve = flags[idx] & 1
        dx = xs[idx] - prev_x
        dy = ys[idx] - prev_y
        prev_x = xs[idx]
        prev_y = ys[idx]

        fl = on_curve
        if dx == 0:
            fl |= 16
        elif -255 <= dx <= 255:
            fl |= 2
            if dx > 0:
                fl |= 16
            out_x.append(abs(dx))
        else:
            out_x.extend(struct.pack(">h", dx))

        if dy == 0:
            fl |= 32
        elif -255 <= dy <= 255:
            fl |= 4
            if dy > 0:
                fl |= 32
            out_y.append(abs(dy))
        else:
            out_y.extend(struct.pack(">h", dy))

        out_flags.append(fl)

    out.extend(out_flags)
    out.extend(out_x)
    out.extend(out_y)
    # Pad to 4-byte boundary for clean loca offsets
    while len(out) % 4 != 0:
        out.append(0)
    return bytes(out)


def unpack_points(buf: bytes, pos: int, n_pts: int) -> tuple[list[int], int]:
    b = buf[pos]
    pos += 1
    if b == 0:
        return list(range(n_pts)), pos
    if b & 0x80:
        count = ((b & 0x7F) << 8) | buf[pos]
        pos += 1
    else:
        count = b & 0x7F
    pts: list[int] = []
    cur = 0
    while len(pts) < count:
        hdr = buf[pos]
        pos += 1
        words = bool(hdr & 0x80)
        run = (hdr & 0x7F) + 1
        for _ in range(run):
            if words:
                d = struct.unpack(">H", buf[pos : pos + 2])[0]
                pos += 2
            else:
                d = buf[pos]
                pos += 1
            cur += d
            pts.append(cur)
    return pts, pos


def pack_points(pts: list[int], total_pts: int) -> bytes:
    if len(pts) == total_pts and pts == list(range(total_pts)):
        return b"\x00"
    out = bytearray()
    n = len(pts)
    if n < 128:
        out.append(n)
    else:
        out.append(0x80 | ((n >> 8) & 0x7F))
        out.append(n & 0xFF)
    deltas = []
    prev = 0
    for p in pts:
        deltas.append(p - prev)
        prev = p
    i = 0
    while i < len(deltas):
        is_word = deltas[i] > 255
        run_start = i
        while i < len(deltas) and (deltas[i] > 255) == is_word and (i - run_start) < 128:
            i += 1
        run_len = i - run_start
        out.append((0x80 if is_word else 0x00) | (run_len - 1))
        for d in deltas[run_start:i]:
            if is_word:
                out.extend(struct.pack(">H", d))
            else:
                out.append(d)
    return bytes(out)


def unpack_deltas(buf: bytes, pos: int, n: int) -> tuple[list[int], int]:
    res: list[int] = []
    while len(res) < n:
        hdr = buf[pos]
        pos += 1
        run = (hdr & 0x3F) + 1
        if hdr & 0x80:
            res.extend([0] * run)
        elif hdr & 0x40:
            for _ in range(run):
                res.append(struct.unpack(">h", buf[pos : pos + 2])[0])
                pos += 2
        else:
            for _ in range(run):
                res.append(struct.unpack(">b", buf[pos : pos + 1])[0])
                pos += 1
    return res, pos


def pack_deltas(vals: list[int]) -> bytes:
    out = bytearray()
    i = 0
    n = len(vals)
    while i < n:
        if vals[i] == 0:
            j = i
            while j < n and vals[j] == 0 and (j - i) < 64:
                j += 1
            out.append(0x80 | (j - i - 1))
            i = j
        elif -128 <= vals[i] <= 127:
            j = i
            while j < n and vals[j] != 0 and -128 <= vals[j] <= 127 and (j - i) < 64:
                # stop early if there's a run of >=2 zeros ahead
                if j + 1 < n and vals[j] == 0 and vals[j + 1] == 0:
                    break
                j += 1
            out.append(j - i - 1)
            for v in vals[i:j]:
                out.extend(struct.pack(">b", v))
            i = j
        else:
            j = i
            while j < n and (vals[j] < -128 or vals[j] > 127) and (j - i) < 64:
                j += 1
            out.append(0x40 | (j - i - 1))
            for v in vals[i:j]:
                out.extend(struct.pack(">h", v))
            i = j
    return bytes(out)


def parse_cmap_ascii(cmap_bytes: bytes) -> dict[int, int]:
    num_sub = struct.unpack(">H", cmap_bytes[2:4])[0]
    mapping: dict[int, int] = {}
    for i in range(num_sub):
        _, _, sub_off = struct.unpack(">HHI", cmap_bytes[4 + i * 8 : 12 + i * 8])
        fmt = struct.unpack(">H", cmap_bytes[sub_off : sub_off + 2])[0]
        if fmt == 4:
            seg_count = struct.unpack(">H", cmap_bytes[sub_off + 6 : sub_off + 8])[0] // 2
            ends = struct.unpack(f">{seg_count}H", cmap_bytes[sub_off + 14 : sub_off + 14 + seg_count * 2])
            starts = struct.unpack(
                f">{seg_count}H",
                cmap_bytes[sub_off + 16 + seg_count * 2 : sub_off + 16 + seg_count * 4],
            )
            deltas = struct.unpack(
                f">{seg_count}h",
                cmap_bytes[sub_off + 16 + seg_count * 4 : sub_off + 16 + seg_count * 6],
            )
            ranges = struct.unpack(
                f">{seg_count}H",
                cmap_bytes[sub_off + 16 + seg_count * 6 : sub_off + 16 + seg_count * 8],
            )
            for idx, (s, e, d, r) in enumerate(zip(starts, ends, deltas, ranges)):
                if s == 0xFFFF:
                    continue
                for cp in range(s, e + 1):
                    if r == 0:
                        gid = (cp + d) & 0xFFFF
                    else:
                        roff = sub_off + 16 + seg_count * 6 + idx * 2 + r + (cp - s) * 2
                        gid = struct.unpack(">H", cmap_bytes[roff : roff + 2])[0]
                        if gid != 0:
                            gid = (gid + d) & 0xFFFF
                    mapping[cp] = gid
            break
    return mapping


def trace_outer_contour(xs: list[int], ys: list[int], flags: list[int], ends: list[int]) -> list[tuple[float, float]]:
    """Flatten TrueType quadratic outline of contour[0] into dense polyline."""
    end = ends[0] + 1
    pts = [(float(xs[i]), float(ys[i]), bool(flags[i] & 1)) for i in range(end)]
    # Ensure we start on an on-curve point
    n = len(pts)
    on_idx = next((i for i, p in enumerate(pts) if p[2]), None)
    if on_idx is None:
        # All off-curve: synthesize midpoints
        poly: list[tuple[float, float]] = []
        for i in range(n):
            p0 = ((pts[i][0] + pts[(i - 1) % n][0]) * 0.5, (pts[i][1] + pts[(i - 1) % n][1]) * 0.5)
            p1 = (pts[i][0], pts[i][1])
            p2 = ((pts[i][0] + pts[(i + 1) % n][0]) * 0.5, (pts[i][1] + pts[(i + 1) % n][1]) * 0.5)
            for s in range(6):
                t = s / 6.0
                mt = 1.0 - t
                poly.append((mt * mt * p0[0] + 2 * mt * t * p1[0] + t * t * p2[0], mt * mt * p0[1] + 2 * mt * t * p1[1] + t * t * p2[1]))
        return poly

    ordered = pts[on_idx:] + pts[:on_idx]
    poly = []
    i = 0
    while i < n:
        p0 = (ordered[i][0], ordered[i][1])
        nxt = ordered[(i + 1) % n]
        if nxt[2]:
            # Straight segment p0 -> nxt
            for s in range(4):
                t = s / 4.0
                poly.append((p0[0] + (nxt[0] - p0[0]) * t, p0[1] + (nxt[1] - p0[1]) * t))
            i += 1
        else:
            ctrl = (nxt[0], nxt[1])
            j = (i + 2) % n
            while not ordered[j][2]:
                p2 = ((ctrl[0] + ordered[j][0]) * 0.5, (ctrl[1] + ordered[j][1]) * 0.5)
                for s in range(6):
                    t = s / 6.0
                    mt = 1.0 - t
                    poly.append((mt * mt * p0[0] + 2 * mt * t * ctrl[0] + t * t * p2[0], mt * mt * p0[1] + 2 * mt * t * ctrl[1] + t * t * p2[1]))
                p0 = p2
                ctrl = (ordered[j][0], ordered[j][1])
                j = (j + 1) % n
            p2 = (ordered[j][0], ordered[j][1])
            for s in range(6):
                t = s / 6.0
                mt = 1.0 - t
                poly.append((mt * mt * p0[0] + 2 * mt * t * ctrl[0] + t * t * p2[0], mt * mt * p0[1] + 2 * mt * t * ctrl[1] + t * t * p2[1]))
            i = j if j > i else n
    return poly


def glyph_horizontal_profile(poly: list[tuple[float, float]]) -> tuple[list[float | None], list[float | None], float, float]:
    """Compute leftmost and rightmost x intersections for each y in SAMPLE_YS."""
    if not poly:
        return [None] * len(SAMPLE_YS), [None] * len(SAMPLE_YS), 0.0, 0.0
    x_min = min(p[0] for p in poly)
    x_max = max(p[0] for p in poly)
    n = len(poly)
    lefts: list[float | None] = []
    rights: list[float | None] = []

    for y in SAMPLE_YS:
        hits: list[float] = []
        for i in range(n):
            x0, y0 = poly[i]
            x1, y1 = poly[(i + 1) % n]
            if (y0 <= y < y1) or (y1 <= y < y0):
                t = (y - y0) / (y1 - y0)
                hits.append(x0 + t * (x1 - x0))
        if hits:
            # Normalize relative to glyph bounding box left=0
            lefts.append(min(hits) - x_min)
            rights.append(x_max - max(hits))
        else:
            lefts.append(None)
            rights.append(None)
    return lefts, rights, x_min, x_max


def compute_sidebearing(recess_profile: list[float | None], is_s_surface: bool = False) -> int:
    """
    Compute optical sidebearing (in UPM at wght=700) from edge recess profile.
    Keeps the tight condensed Hoss Round XNarrow rhythm (~11-15 UPM on flat
    verticals, ~7-10 UPM on curved/open sides) with gentle extra room for S.
    """
    valid = [r for r in recess_profile if r is not None]
    if not valid:
        return 12
    # Weight rows closer to edge heavily
    surface_density = sum(1.0 / (1.0 + (r / 42.0) ** 1.6) for r in valid) / len(SAMPLE_YS)
    sb = 7.0 + 7.5 * surface_density
    if is_s_surface:
        # S has large facing convex lobes top, mid, bottom that visually crowd neighbors
        sb += 3.5
    return int(round(sb))


def perceived_pair_closeness(
    right_recess_L: list[float | None],
    left_recess_R: list[float | None],
    base_gap: float,
) -> tuple[float, float]:
    """
    Evaluate perceived optical closeness and minimum physical clearance
    between two adjacent glyphs separated by `base_gap` UPM.
    Higher closeness score => glyphs feel tighter together.
    """
    total_closeness = 0.0
    min_gap = 1e9
    n = len(SAMPLE_YS)

    for i in range(n):
        rL = right_recess_L[i]
        # Vertical smoothing across +-1 row (20 UPM) simulates 2D diagonal interaction
        rR_candidates = []
        for dj in (-1, 0, 1):
            j = i + dj
            if 0 <= j < n and left_recess_R[j] is not None:
                # slight penalty on diagonal neighbors
                rR_candidates.append(left_recess_R[j] + (8.0 if dj != 0 else 0.0))
        if rL is not None and rR_candidates:
            rR = min(rR_candidates)
            gap = base_gap + rL + rR
            min_gap = min(min_gap, gap)
            total_closeness += 1.0 / (max(gap + 18.0, 1.0) ** 2.35)

        # Also check symmetric neighbor from L to R
        lL_candidates = []
        for dj in (-1, 0, 1):
            j = i + dj
            if 0 <= j < n and right_recess_L[j] is not None:
                lL_candidates.append(right_recess_L[j] + (8.0 if dj != 0 else 0.0))
        lR = left_recess_R[i]
        if lR is not None and lL_candidates:
            gap2 = base_gap + min(lL_candidates) + lR
            min_gap = min(min_gap, gap2)

    return total_closeness, min_gap


def build_kern_table(pairs: list[tuple[int, int, int]]) -> bytes:
    """Build legacy TrueType `kern` table (version 0, format 0)."""
    pairs_sorted = sorted(pairs)
    n = len(pairs_sorted)
    max_p2 = 1
    entry_sel = 0
    while max_p2 * 2 <= n:
        max_p2 *= 2
        entry_sel += 1
    sr = max_p2 * 6
    rs = n * 6 - sr

    sub_hdr = struct.pack(">HHHHHH", 0, 6 + 8 + n * 6, 1, n, sr, entry_sel)
    # Wait: format 0 subtable header is length, coverage, nPairs, searchRange, entrySelector, rangeShift (each H)
    subtable_len = 6 + 8 + n * 6
    subtable = bytearray()
    subtable.extend(struct.pack(">HHH", 0, subtable_len, 1))  # version=0, length, coverage=1 (horizontal)
    subtable.extend(struct.pack(">HHHH", n, sr, entry_sel, rs))
    for l_gid, r_gid, val in pairs_sorted:
        subtable.extend(struct.pack(">HHh", l_gid, r_gid, val))

    return struct.pack(">HH", 0, 1) + bytes(subtable)


def build_gpos_table(pairs: list[tuple[int, int, int]]) -> bytes:
    """
    Build OpenType `GPOS` table with ScriptList (DFLT, latn),
    FeatureList (`kern`), LookupList (LookupType 2 PairPosFormat1).
    """
    # Group pairs by firstGlyph sorted ascending
    by_first: dict[int, list[tuple[int, int]]] = {}
    for l_gid, r_gid, val in pairs:
        by_first.setdefault(l_gid, []).append((r_gid, val))
    first_glyphs = sorted(by_first.keys())

    # 1. Build Coverage table (format 1)
    coverage = bytearray()
    coverage.extend(struct.pack(">HH", 1, len(first_glyphs)))
    for gid in first_glyphs:
        coverage.extend(struct.pack(">H", gid))

    # 2. Build PairSet tables
    pair_sets: list[bytes] = []
    for gid in first_glyphs:
        seconds = sorted(by_first[gid], key=lambda item: item[0])
        ps = bytearray()
        ps.extend(struct.pack(">H", len(seconds)))
        for r_gid, val in seconds:
            ps.extend(struct.pack(">Hh", r_gid, val))
        pair_sets.append(bytes(ps))

    # 3. PairPosFormat1 subtable
    # Header: format(H=1), coverageOffset(H), valueFormat1(H=4 XAdvance), valueFormat2(H=0), pairSetCount(H), pairSetOffsets[pairSetCount]
    pair_set_count = len(first_glyphs)
    sub_hdr_len = 10 + pair_set_count * 2
    cov_off = sub_hdr_len
    ps_off = cov_off + len(coverage)
    ps_offsets: list[int] = []
    ps_blob = bytearray()
    for ps in pair_sets:
        ps_offsets.append(ps_off + len(ps_blob))
        ps_blob.extend(ps)

    subtable = bytearray()
    subtable.extend(struct.pack(">HHHHH", 1, cov_off, 4, 0, pair_set_count))
    for o in ps_offsets:
        subtable.extend(struct.pack(">H", o))
    subtable.extend(coverage)
    subtable.extend(ps_blob)

    # 4. Lookup table & LookupList
    # Lookup: lookupType(H=2), lookupFlag(H=0), subTableCount(H=1), subtableOffsets[1](H=8)
    lookup = struct.pack(">HHHH", 2, 0, 1, 8) + bytes(subtable)
    lookup_list = struct.pack(">HH", 1, 4) + lookup

    # 5. FeatureList (`kern` referencing lookup 0)
    # FeatureList: featureCount(1), tag('kern'), featureOffset(8) + FeatureTable(featureParams=0, lookupCount=1, lookupListIndex=0)
    feature_list = struct.pack(">H", 1) + b"kern" + struct.pack(">HHHH", 8, 0, 1, 0)

    # 6. ScriptList (`DFLT` and `latn` referencing feature 0)
    # ScriptList at 0: scriptCount(2), [DFLT, off1], [latn, off2]
    # Header size = 2 + 2*6 = 14
    # ScriptTable (shared or 2 copies): defaultLangSysOffset=4, langSysCount=0, LangSys(lookupOrder=0, reqFeature=0xFFFF, featureCount=1, featureIndex=0) -> 4 + 8 = 12 bytes
    script_table = struct.pack(">HHHHHH", 4, 0, 0, 0xFFFF, 1, 0)
    script_list = (
        struct.pack(">H", 2)
        + b"DFLT"
        + struct.pack(">H", 14)
        + b"latn"
        + struct.pack(">H", 14 + len(script_table))
        + script_table
        + script_table
    )

    # 7. GPOS Header (version 1.0): 10 bytes
    gpos_hdr_len = 10
    sl_off = gpos_hdr_len
    fl_off = sl_off + len(script_list)
    ll_off = fl_off + len(feature_list)
    gpos = struct.pack(">IHHH", 0x00010000, sl_off, fl_off, ll_off)
    return gpos + script_list + feature_list + lookup_list


def update_name_table(name_bytes: bytes) -> bytes:
    """Rename font family to 'Sito Colander' so it never collides with system fonts."""
    fmt, count, str_off = struct.unpack(">HHH", name_bytes[:6])
    records = []
    strings = bytearray()
    replacements = {
        1: "Sito Colander",
        3: "SITO:SitoColanderVF:2026",
        4: "Sito Colander",
        6: "SitoColanderVF",
        16: "Sito Colander",
    }
    for i in range(count):
        rec_off = 6 + i * 12
        p_id, e_id, l_id, n_id, length, offset = struct.unpack(">6H", name_bytes[rec_off : rec_off + 12])
        raw_str = name_bytes[str_off + offset : str_off + offset + length]
        if n_id in replacements:
            val = replacements[n_id]
            new_raw = val.encode("utf-16-be") if p_id in (0, 3) else val.encode("mac_roman", "replace")
        else:
            new_raw = raw_str
        new_off = len(strings)
        strings.extend(new_raw)
        records.append((p_id, e_id, l_id, n_id, len(new_raw), new_off))

    out = bytearray(struct.pack(">HHH", fmt, len(records), 6 + len(records) * 12))
    for rec in records:
        out.extend(struct.pack(">6H", *rec))
    out.extend(strings)
    return bytes(out)


def main() -> None:
    if not SOURCE_TTF.exists():
        print(f"Source TTF not found: {SOURCE_TTF}", file=sys.stderr)
        sys.exit(1)

    raw = SOURCE_TTF.read_bytes()
    tables = parse_ttf_tables(raw)

    num_glyphs = struct.unpack(">H", tables["maxp"][4:6])[0]
    index_to_loc_fmt = struct.unpack(">h", tables["head"][50:52])[0]
    loca_raw = tables["loca"]
    glyf_raw = tables["glyf"]
    hmtx_raw = tables["hmtx"]
    gvar_raw = tables["gvar"]

    # Read glyph offsets
    if index_to_loc_fmt == 0:
        loca_offs = [x * 2 for x in struct.unpack(f">{num_glyphs + 1}H", loca_raw)]
    else:
        loca_offs = list(struct.unpack(f">{num_glyphs + 1}I", loca_raw))

    glyphs = [decode_simple_glyph(glyf_raw[loca_offs[i] : loca_offs[i + 1]]) for i in range(num_glyphs)]
    hmtx_entries = [
        list(struct.unpack(">Hh", hmtx_raw[i * 4 : i * 4 + 4])) for i in range(num_glyphs)
    ]

    cmap = parse_cmap_ascii(tables["cmap"])
    rev_cmap: dict[int, str] = {}
    for cp, gid in cmap.items():
        if 65 <= cp <= 90 or 48 <= cp <= 57 or cp in map(ord, " !?&+-./:"):
            rev_cmap[gid] = chr(cp)

    # Parse gvar and extract wght outer dx bounds + rebuild gvar with fixed phantom points
    maj, minv, axis_count, shared_cnt, shared_off, g_cnt, gvar_flags, arr_off = struct.unpack(
        ">HHHHIHHI", gvar_raw[:20]
    )
    if gvar_flags & 1:
        gvar_offs = list(struct.unpack(f">{g_cnt + 1}I", gvar_raw[20 : 20 + (g_cnt + 1) * 4]))
    else:
        gvar_offs = [x * 2 for x in struct.unpack(f">{g_cnt + 1}H", gvar_raw[20 : 20 + (g_cnt + 1) * 2])]

    # Analyze outer contour profiles for every glyph
    profiles: dict[int, tuple[list[float | None], list[float | None], float, float]] = {}
    for gid in range(num_glyphs):
        g = glyphs[gid]
        if not g:
            continue
        poly = trace_outer_contour(g["xs"], g["ys"], g["flags"], g["ends"])
        profiles[gid] = glyph_horizontal_profile(poly)

    # 1. Calibrate sidebearings (hmtx + glyph x-shift)
    s_gid = cmap[ord("S")]
    new_lsb: dict[int, int] = {}
    new_rsb: dict[int, int] = {}
    for gid in range(num_glyphs):
        if gid not in profiles:
            continue
        left_prof, right_prof, x_min, x_max = profiles[gid]
        ch = rev_cmap.get(gid, "")
        is_s = gid == s_gid or ch in ("8", "3", "5")
        lsb = compute_sidebearing(left_prof, is_s_surface=(gid == s_gid))
        rsb = compute_sidebearing(right_prof, is_s_surface=(gid == s_gid))
        if ch in (".", ",", ":", "!"):
            lsb = max(lsb, 16)
            rsb = max(rsb, 16)
        new_lsb[gid] = lsb
        new_rsb[gid] = rsb

        # Shift glyph x coordinates so xMin == new_lsb
        g = glyphs[gid]
        dx_shift = lsb - int(round(x_min))
        if dx_shift != 0:
            g["xs"] = [x + dx_shift for x in g["xs"]]
        width = int(round(x_max - x_min))
        hmtx_entries[gid] = [lsb + width + rsb, lsb]

    # Give space a slightly wider, crisp word space matching new bearings
    space_gid = cmap.get(ord(" "), 1)
    hmtx_entries[space_gid] = [165, 0]

    # 2. Rebuild gvar fixing phantom point deltas along wght axis
    new_gvar_entries: list[bytes] = []
    for gid in range(num_glyphs):
        o1, o2 = gvar_offs[gid], gvar_offs[gid + 1]
        if o1 == o2 or glyphs[gid] is None:
            new_gvar_entries.append(b"")
            continue

        g = glyphs[gid]
        outer_end = g["ends"][0] + 1
        n_pts = g["ends"][-1] + 1 + 4
        base = arr_off + o1
        tvc, data_off = struct.unpack(">HH", gvar_raw[base : base + 4])
        count = tvc & 0x0FFF
        dpos = base + data_off
        pos = base + 4
        shared_pts: list[int] = []
        if tvc & 0x8000:
            shared_pts, dpos = unpack_points(gvar_raw, dpos, n_pts)

        # Decode every tuple variation, update phantom points for wght peaks
        tuples_out: list[tuple[int, bytes, list[int], list[int], list[int]]] = []
        for _ in range(count):
            vsz, tidx = struct.unpack(">HH", gvar_raw[pos : pos + 4])
            pos += 4
            peak_bytes = b""
            peak_vals: list[float] = []
            if tidx & 0x8000:
                peak_bytes = gvar_raw[pos : pos + axis_count * 2]
                peak_vals = [x / 16384.0 for x in struct.unpack(f">{axis_count}h", peak_bytes)]
                pos += axis_count * 2
            inter_bytes = b""
            if tidx & 0x4000:
                inter_bytes = gvar_raw[pos : pos + axis_count * 4]
                pos += axis_count * 4

            tstart = dpos
            if tidx & 0x2000:
                pts, dpos = unpack_points(gvar_raw, dpos, n_pts)
            else:
                pts = list(shared_pts)
            dx, dpos = unpack_deltas(gvar_raw, dpos, len(pts))
            dy, dpos = unpack_deltas(gvar_raw, dpos, len(pts))
            dpos = tstart + vsz

            # Check if this tuple is pure wght axis (+1.0 or -1.0)
            if len(peak_vals) == 4 and abs(peak_vals[1]) < 1e-4 and abs(peak_vals[2]) < 1e-4 and abs(peak_vals[3]) < 1e-4:
                pdict = {p: (x, y) for p, x, y in zip(pts, dx, dy)}
                outer_dxs = [pdict.get(i, (0, 0))[0] for i in range(outer_end)]
                min_dx = min(outer_dxs)
                max_dx = max(outer_dxs)
                # Extra optical margin at bold weight (+10 total at wght=1200, -4 at wght=300)
                pad_delta = 3 if peak_vals[0] > 0 else -1
                pp0_dx = min_dx - pad_delta
                pp1_dx = max_dx + pad_delta
                pdict[n_pts - 4] = (pp0_dx, 0)
                pdict[n_pts - 3] = (pp1_dx, 0)
                pts = sorted(pdict.keys())
                dx = [pdict[p][0] for p in pts]
                dy = [pdict[p][1] for p in pts]

            tuples_out.append((tidx | 0x2000, peak_bytes + inter_bytes, pts, dx, dy))

        # Re-encode gvar glyph entry cleanly with private point lists per tuple
        hdr_out = bytearray()
        data_out = bytearray()
        hdr_out.extend(struct.pack(">HH", len(tuples_out), 4 + sum(4 + len(t[1]) for t in tuples_out)))
        for tidx, extra_hdr, pts, dx, dy in tuples_out:
            tdata = pack_points(pts, n_pts) + pack_deltas(dx) + pack_deltas(dy)
            hdr_out.extend(struct.pack(">HH", len(tdata), tidx))
            hdr_out.extend(extra_hdr)
            data_out.extend(tdata)
        entry = bytes(hdr_out) + bytes(data_out)
        if len(entry) % 2 == 1:
            entry += b"\x00"
        new_gvar_entries.append(entry)

    # Assemble new gvar table
    new_gvar_offs = [0]
    gvar_arr = bytearray()
    for ent in new_gvar_entries:
        gvar_arr.extend(ent)
        new_gvar_offs.append(len(gvar_arr))
    new_gvar = (
        struct.pack(">HHHHIHHI", maj, minv, axis_count, 0, 20 + (num_glyphs + 1) * 4, num_glyphs, 1, 20 + (num_glyphs + 1) * 4)
        + struct.pack(f">{num_glyphs + 1}I", *new_gvar_offs)
        + bytes(gvar_arr)
    )

    # 3. Compute 2D Optical Pair Kerning across all visible glyphs
    h_gid = cmap[ord("H")]
    ref_base_gap = float(new_rsb[h_gid] + new_lsb[h_gid])
    ref_closeness, _ = perceived_pair_closeness(profiles[h_gid][1], profiles[h_gid][0], ref_base_gap)

    visible_gids = sorted(gid for gid in rev_cmap if gid != space_gid and gid in profiles)
    kern_pairs: list[tuple[int, int, int]] = []

    for l_gid in visible_gids:
        _, right_L, _, _ = profiles[l_gid]
        l_ch = rev_cmap[l_gid]
        for r_gid in visible_gids:
            left_R, _, _, _ = profiles[r_gid]
            r_ch = rev_cmap[r_gid]
            base_gap = float(new_rsb[l_gid] + new_lsb[r_gid])

            # Solve kern k in [-42, +32] minimizing |closeness(base_gap + k) - ref_closeness|
            # while enforcing min_gap >= MIN_PHYSICAL_GAP
            best_k = 0
            best_err = 1e18
            for k in range(-28, 22, 2):
                eff_gap = base_gap + k
                c, min_g = perceived_pair_closeness(right_L, left_R, eff_gap)
                if min_g < MIN_PHYSICAL_GAP:
                    continue
                err = abs(c - ref_closeness)
                if err < best_err:
                    best_err = err
                    best_k = k

            # Dampen extreme negative kerning so overhanging pairs still keep clean weight clearance
            if best_k < 0:
                best_k = int(round(best_k * 0.52))

            # Gentle extra breathing compensation when S faces tall straight/full-height glyphs
            if (l_ch == "S" and r_ch in "BDEFHIKLMNPRU01235689") or (
                r_ch == "S" and l_ch in "BDEFHIMNORU01235689"
            ):
                best_k = max(best_k, 4)

            if abs(best_k) >= 4:
                kern_pairs.append((l_gid, r_gid, best_k))

    # Print diagnostic summary for SITO and sample words
    kern_map = {(l, r): k for l, r, k in kern_pairs}
    for word in ["SITO", "PREJDI SITOM", "BIOLOGY", "TEST"]:
        parts = []
        for a, b in zip(word, word[1:]):
            if a == " " or b == " ":
                continue
            ga, gb = cmap[ord(a)], cmap[ord(b)]
            k = kern_map.get((ga, gb), 0)
            gap = new_rsb[ga] + new_lsb[gb] + k
            parts.append(f"{a}-{b}: rsb={new_rsb[ga]}+lsb={new_lsb[gb]}+kern={k:+d} => {gap}")
        print(f"Word '{word}': " + " | ".join(parts))
    print(f"Generated {len(kern_pairs)} optical kerning pairs across {len(visible_gids)} glyphs.")

    # 4. Re-encode glyf & loca (long format 1)
    new_glyf = bytearray()
    new_loca_offs = [0]
    max_x_max = -32768
    min_x_min = 32767
    min_lsb_val = 32767
    min_rsb_val = 32767
    max_adv = 0

    for gid in range(num_glyphs):
        g = glyphs[gid]
        adv, lsb = hmtx_entries[gid]
        max_adv = max(max_adv, adv)
        if g is None:
            new_loca_offs.append(len(new_glyf))
            continue
        raw_g = encode_simple_glyph(g)
        new_glyf.extend(raw_g)
        new_loca_offs.append(len(new_glyf))
        x_min, _, x_max, _ = min(g["xs"]), min(g["ys"]), max(g["xs"]), max(g["ys"])
        min_x_min = min(min_x_min, x_min)
        max_x_max = max(max_x_max, x_max)
        min_lsb_val = min(min_lsb_val, lsb)
        min_rsb_val = min(min_rsb_val, adv - x_max)

    # Update head (xMin, xMax, indexToLocFormat=1)
    head = bytearray(tables["head"])
    head[36:38] = struct.pack(">h", min_x_min)
    head[40:42] = struct.pack(">h", max_x_max)
    head[50:52] = struct.pack(">h", 1)

    # Update hhea (advanceWidthMax, minLeftSideBearing, minRightSideBearing, xMaxExtent)
    hhea = bytearray(tables["hhea"])
    hhea[10:18] = struct.pack(">Hhhh", max_adv, min_lsb_val, min_rsb_val, max_x_max)
    hhea[34:36] = struct.pack(">H", num_glyphs)

    new_hmtx = b"".join(struct.pack(">Hh", adv, lsb) for adv, lsb in hmtx_entries)
    new_loca = struct.pack(f">{len(new_loca_offs)}I", *new_loca_offs)

    tables["head"] = bytes(head)
    tables["hhea"] = bytes(hhea)
    tables["hmtx"] = new_hmtx
    tables["loca"] = new_loca
    tables["glyf"] = bytes(new_glyf)
    tables["gvar"] = new_gvar
    tables["name"] = update_name_table(tables["name"])
    tables["GPOS"] = build_gpos_table(kern_pairs)
    tables["kern"] = build_kern_table(kern_pairs)

    OUT_TTF.parent.mkdir(parents=True, exist_ok=True)
    OUT_TTF.write_bytes(build_ttf(tables))
    print(f"Wrote {OUT_TTF} ({OUT_TTF.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
