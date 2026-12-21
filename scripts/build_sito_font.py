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
import subprocess
import sys
from pathlib import Path

SOURCE_TTF = Path("/home/matejsucak/Downloads/hoss-round-xnarrow-variable.ttf")
OUT_TTF = Path(__file__).resolve().parent.parent / "src" / "assets" / "fonts" / "sito-colander-variable.ttf"

# Target reference optical gap between two straight vertical stems (like H + H) at wght=700
TARGET_STEM_PAIR_GAP = 27.0
MIN_PHYSICAL_GAP = 22.0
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
    Compute optical sidebearing (in UPM at wght=700) from edge recess profile,
    capping deep inner recesses so open-sided glyphs (L, T, K, Y, E) still keep
    clean balanced outer margins.
    """
    valid = [min(r, 48.0) for r in recess_profile if r is not None]
    if not valid:
        return 12
    surface_density = sum(1.0 / (1.0 + (r / 32.0) ** 1.5) for r in valid) / len(SAMPLE_YS)
    sb = 9.5 + 4.5 * surface_density
    if is_s_surface:
        sb += 2.0
    return int(round(sb))


def perceived_pair_closeness(
    right_recess_L: list[float | None],
    left_recess_R: list[float | None],
    base_gap: float,
) -> tuple[float, float]:
    """
    Evaluate perceived optical closeness and true signed 2D Euclidean clearance
    between two adjacent glyphs separated by `base_gap` UPM.
    Deep inner recesses are capped optically when integrating closeness, while
    minimum clearance checks exact signed physical distance across +-80 UPM.
    """
    total_closeness = 0.0
    min_gap = 1e9
    n = len(SAMPLE_YS)

    for i in range(n):
        rL = right_recess_L[i]
        lR = left_recess_R[i]

        if rL is not None:
            for dj in range(-4, 5):
                j = i + dj
                if 0 <= j < n and left_recess_R[j] is not None:
                    horiz = base_gap + rL + left_recess_R[j]
                    vert = abs(dj) * 20.0
                    dist = math.hypot(horiz, vert) if horiz >= 0.0 else -math.hypot(horiz, vert)
                    if dist < min_gap:
                        min_gap = dist

            rL_opt = min(rL, 45.0)
            rR_best = 1e9
            for dj in (-1, 0, 1):
                j = i + dj
                if 0 <= j < n and left_recess_R[j] is not None:
                    rR_best = min(rR_best, min(left_recess_R[j], 45.0) + (6.0 if dj != 0 else 0.0))
            if rR_best < 1e8:
                gap = base_gap + rL_opt + rR_best
                y_norm = (SAMPLE_YS[i] - 360.0) / 340.0
                band_weight = 1.15 - 0.35 * (y_norm * y_norm)
                total_closeness += band_weight / (max(gap + 18.0, 1.0) ** 2.35)

        if lR is not None:
            for dj in range(-4, 5):
                j = i + dj
                if 0 <= j < n and right_recess_L[j] is not None:
                    horiz = base_gap + right_recess_L[j] + lR
                    vert = abs(dj) * 20.0
                    dist = math.hypot(horiz, vert) if horiz >= 0.0 else -math.hypot(horiz, vert)
                    if dist < min_gap:
                        min_gap = dist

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


SKIP_ROUNDING_CHARS = set("SITO!.-:0 ")
STROKE_PRESERVE_CHARS = set("SITO!.: ")
BOWL_CONCAVE_CORNERS: dict[str, set[int]] = {
    "G": {1, 2, 3, 4},
    "J": {14, 15},
    "3": {16, 17, 20, 21},
    "5": {3, 4, 17, 18},
    "6": {2, 3},
    "9": {2, 3},
}

# Target stroke widths across (w300, w700, w1200), using S/I/T/O logo letters as the guide
# Keep every horizontal, vertical, and diagonal stroke thick and visually balanced.
STEM_V = (66.0, 132.0, 186.0)
BAR_H = (64.0, 124.0, 168.0)
# Standalone diagonals (A, V, X, Y, 7, /) match full stem/bar visual weight
DIAG_PRIM = (65.0, 128.0, 174.0)
# Single inner diagonals (K, Z, R, 4) match heavy bar weight without choking corners
DIAG_FULL = (62.0, 122.0, 158.0)
# Multi-stroke condensed glyphs (M, N, W) stay thick and balanced while keeping counters open
DIAG_DENSE = (58.0, 114.0, 132.0)


def _diag_h_span(dx: float, dy: float, d: float) -> float:
    return d * math.hypot(dx, dy) / max(1e-6, abs(dy))


def _solve_diag_h_span(dx_fn, dy: float, d: float) -> float:
    wh = d
    for _ in range(6):
        wh = _diag_h_span(dx_fn(wh), dy, d)
    return wh


def _remap_contour_box(
    pts: list[tuple[float, float]],
    st: int,
    en: int,
    new_x0: float,
    new_x1: float,
    new_y0: float,
    new_y1: float,
) -> None:
    xs = [pts[i][0] for i in range(st, en + 1)]
    ys = [pts[i][1] for i in range(st, en + 1)]
    ox0, ox1 = min(xs), max(xs)
    oy0, oy1 = min(ys), max(ys)
    ow = max(1e-6, ox1 - ox0)
    oh = max(1e-6, oy1 - oy0)
    nw = new_x1 - new_x0
    nh = new_y1 - new_y0
    for i in range(st, en + 1):
        px, py = pts[i]
        nx = new_x0 + ((px - ox0) / ow) * nw
        ny = new_y0 + ((py - oy0) / oh) * nh
        pts[i] = (nx, ny)


def _place_90_arc(
    pts: list[tuple[float, float]],
    idxs: tuple[int, int, int, int, int],
    vx: float,
    vy: float,
    d1x: float,
    d1y: float,
    l1: float,
    d2x: float,
    d2y: float,
    l2: float,
) -> None:
    i0, i1, i2, i3, i4 = idxs
    h1 = 0.57 * l1
    h2 = 0.57 * l2
    p0 = (vx + d1x * l1, vy + d1y * l1)
    c1 = (vx + d1x * (l1 - h1), vy + d1y * (l1 - h1))
    c2 = (vx + d2x * (l2 - h2), vy + d2y * (l2 - h2))
    mid = ((c1[0] + c2[0]) * 0.5, (c1[1] + c2[1]) * 0.5)
    p2 = (vx + d2x * l2, vy + d2y * l2)
    pts[i0], pts[i1], pts[i2], pts[i3], pts[i4] = p0, c1, mid, c2, p2


def _mid(a: tuple[float, float], b: tuple[float, float]) -> tuple[float, float]:
    return ((a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5)


def normalize_glyph_strokes_across_masters(
    ch: str,
    m300: list[tuple[float, float]],
    m700: list[tuple[float, float]],
    m1200: list[tuple[float, float]],
) -> None:
    """
    Normalize vertical stem widths (STEM_V), horizontal bar widths (BAR_H), and
    thin perpendicular diagonal widths (DIAG_D) across all three wght masters
    while preserving exact point count/order and keeping S, I, T, O unchanged.
    """
    if ch in STROKE_PRESERVE_CHARS:
        return

    for mi, pts in enumerate((m300, m700, m1200)):
        V = STEM_V[mi]
        H = BAR_H[mi]
        Dp = DIAG_PRIM[mi]
        Df = DIAG_FULL[mi]
        Dd = DIAG_DENSE[mi]

        if ch == "H":
            xL, xR = pts[0][0], pts[6][0]
            xLi, xRi = xL + V, xR - V
            yb, yt = 360.0 - H * 0.5, 360.0 + H * 0.5
            pts[2], pts[3], pts[10], pts[11] = (xLi, 720.0), (xLi, yt), (xLi, yb), (xLi, 0.0)
            pts[4], pts[5], pts[8], pts[9] = (xRi, yt), (xRi, 720.0), (xRi, 0.0), (xRi, yb)
        elif ch == "L":
            xL = pts[0][0]
            pts[2] = (xL + V, 720.0)
            pts[3] = (xL + V, H)
            pts[4] = (pts[4][0], H)
        elif ch == "F":
            xL = pts[0][0]
            ym = 353.0
            pts[3] = (pts[3][0], 720.0 - H)
            pts[4] = (xL + V, 720.0 - H)
            pts[5] = (xL + V, ym + H * 0.5)
            pts[6] = (pts[6][0], ym + H * 0.5)
            pts[7] = (pts[7][0], ym - H * 0.5)
            pts[8] = (xL + V, ym - H * 0.5)
            pts[9] = (xL + V, 0.0)
        elif ch == "E":
            xL = pts[0][0]
            pts[3] = (pts[3][0], 720.0 - H)
            pts[4] = (xL + V, 720.0 - H)
            pts[5] = (xL + V, 360.0 + H * 0.5)
            pts[6] = (pts[6][0], 360.0 + H * 0.5)
            pts[7] = (pts[7][0], 360.0 - H * 0.5)
            pts[8] = (xL + V, 360.0 - H * 0.5)
            pts[9] = (xL + V, H)
            pts[10] = (pts[10][0], H)
        elif ch == "1":
            xR = pts[5][0]
            xi = xR - V
            pts[0], pts[1], pts[4] = (xi, 0.0), (xi, 720.0 - H), (xi, 720.0)
            pts[2] = (pts[2][0], 720.0 - H)
        elif ch == "-":
            _remap_contour_box(pts, 0, 19, pts[14][0], pts[4][0], 360.0 - H * 0.5, 360.0 + H * 0.5)
        elif ch == "+":
            xc = (pts[0][0] + pts[11][0]) * 0.5
            xl, xr = xc - V * 0.5, xc + V * 0.5
            yb, yt = 360.0 - H * 0.5, 360.0 + H * 0.5
            for idx in (0, 1, 4, 5):
                pts[idx] = (xl, pts[idx][1])
            for idx in (6, 7, 10, 11):
                pts[idx] = (xr, pts[idx][1])
            for idx in (1, 2, 9, 10):
                pts[idx] = (pts[idx][0], yb)
            for idx in (3, 4, 7, 8):
                pts[idx] = (pts[idx][0], yt)
        elif ch == "/":
            xL, xR = pts[0][0], pts[2][0]
            wh = _solve_diag_h_span(lambda w: xR - w - xL, 720.0, Dp)
            pts[1] = (xR - wh, 720.0)
            pts[3] = (xL + wh, 0.0)
        elif ch == "A":
            xL = 10.0
            xR = (410.0, 448.0, 492.0)[mi]
            xMid = (xL + xR) * 0.5
            top_half = (50.0, 102.0, 138.0)[mi]
            xTopL = xMid - top_half
            dx = xTopL - xL
            wh = _diag_h_span(dx, 720.0, Dp)
            y_apex = 720.0 - (wh - top_half) * 720.0 / dx
            y_bb = (145.0, 140.0, 134.0)[mi]
            y_bt = y_bb + H
            x_in_b = xL + wh + (y_bb / 720.0) * dx
            x_in_t = xL + wh + (y_bt / 720.0) * dx
            pts[0] = (xL, 0.0)
            pts[1] = (xTopL, 720.0)
            pts[2] = (xMid + top_half, 720.0)
            pts[3] = (xR, 0.0)
            pts[4] = (xR - wh, 0.0)
            pts[5] = (xL + xR - x_in_b, y_bb)
            pts[6] = (x_in_b, y_bb)
            pts[7] = (xL + wh, 0.0)
            pts[8] = (x_in_t, y_bt)
            pts[9] = (xL + xR - x_in_t, y_bt)
            pts[10] = (xMid, y_apex)
        elif ch == "V":
            xL = 10.0
            xR = (410.0, 446.0, 488.0)[mi]
            xMid = (xL + xR) * 0.5
            bw = (50.0, 102.0, 138.0)[mi]
            dx = (xMid - bw) - xL
            wh = _diag_h_span(dx, 720.0, Dp)
            y_in = (wh - bw) * 720.0 / dx
            pts[0] = (xL, 720.0)
            pts[1] = (xL + wh, 720.0)
            pts[2] = (xMid, y_in)
            pts[3] = (xR - wh, 720.0)
            pts[4] = (xR, 720.0)
            pts[5] = (xMid + bw, 0.0)
            pts[6] = (xMid - bw, 0.0)
        elif ch == "W":
            xL = 11.0
            xR = (506.0, 548.0, 616.0)[mi]
            xMid = (xL + xR) * 0.5
            bw_bot = (26.0, 34.0, 40.0)[mi]
            bw_top = (16.0, 22.0, 26.0)[mi]
            x_fl = xL + 0.48 * (xMid - xL)
            x12, x11 = x_fl - bw_bot, x_fl + bw_bot
            dx1 = x12 - xL
            wh1 = _diag_h_span(dx1, 720.0, Dd)
            x1 = xL + wh1
            dx2 = xMid - x11
            y10 = 420.0
            wh2 = Dd
            for _ in range(8):
                wh2 = _diag_h_span(dx2, y10, Dd)
                y10 = 720.0 * dx2 / max(1e-6, dx2 + wh2 - bw_top)
            a = (xMid - bw_top) - x1
            b = (x12 + wh1) - (x11 - wh2)
            y2 = 720.0 * b / max(1e-6, a + b)
            x2 = (x12 + wh1) + (y2 / 720.0) * (xL - x12)
            x3, x4 = xMid - bw_top, xMid + bw_top
            x9, x8 = 2.0 * xMid - x11, 2.0 * xMid - x12
            x6, x5 = 2.0 * xMid - x1, 2.0 * xMid - x2
            pts[0], pts[1], pts[2] = (xL, 720.0), (x1, 720.0), (x2, y2)
            pts[3], pts[4], pts[5] = (x3, 720.0), (x4, 720.0), (x5, y2)
            pts[6], pts[7], pts[8] = (x6, 720.0), (xR, 720.0), (x8, 0.0)
            pts[9], pts[10], pts[11], pts[12] = (x9, 0.0), (xMid, y10), (x11, 0.0), (x12, 0.0)
        elif ch == "X":
            xL = 10.0
            xR = (405.0, 444.0, 508.0)[mi]
            xMid = (xL + xR) * 0.5
            wh = _solve_diag_h_span(lambda w: xR - xL - w, 720.0, Dp)
            dx = xR - xL - wh
            t = (xR - xL - 2.0 * wh) / (2.0 * dx)
            yv = 720.0 * (1.0 - t)
            pts[0], pts[1] = (xL, 720.0), (xL + wh, 720.0)
            pts[2] = (xMid, yv)
            pts[3], pts[4] = (xR - wh, 720.0), (xR, 720.0)
            pts[5] = (xR - 0.5 * dx, 360.0)
            pts[6], pts[7] = (xR, 0.0), (xR - wh, 0.0)
            pts[8] = (xMid, 720.0 - yv)
            pts[9], pts[10] = (xL + wh, 0.0), (xL, 0.0)
            pts[11] = (xL + 0.5 * dx, 360.0)
        elif ch == "Y":
            xL = 9.0
            xR = (404.0, 440.0, 488.0)[mi]
            xMid = (xL + xR) * 0.5
            y_fork = 302.0
            dx = (xMid - V * 0.5) - xL
            wh = _diag_h_span(dx, 720.0 - y_fork, Dp)
            y2 = y_fork + (wh - V * 0.5) * (720.0 - y_fork) / dx
            pts[0], pts[1] = (xL, 720.0), (xL + wh, 720.0)
            pts[2] = (xMid, y2)
            pts[3], pts[4] = (xR - wh, 720.0), (xR, 720.0)
            pts[5], pts[6] = (xMid + V * 0.5, y_fork), (xMid + V * 0.5, 0.0)
            pts[7], pts[8] = (xMid - V * 0.5, 0.0), (xMid - V * 0.5, y_fork)
        elif ch == "Z":
            xL = 11.0
            xR = (376.0, 392.0, 424.0)[mi]
            dy = 720.0 - 2.0 * H
            wh = _solve_diag_h_span(lambda w: xR - xL - w, dy, Df)
            pts[1] = (xR, 720.0)
            pts[2] = (xR, 720.0 - H)
            pts[3] = (xL + wh, H)
            pts[4] = (xR, H)
            pts[5] = (xR, 0.0)
            pts[7] = (xL, H)
            pts[8] = (xR - wh, 720.0 - H)
            pts[9] = (xL, 720.0 - H)
        elif ch == "K":
            xL = 14.0
            xV = xL + V
            xR = (409.0, 442.0, 488.0)[mi]
            y6 = 338.0
            wh_up = Df
            for _ in range(6):
                wh_up = _diag_h_span(xR - (xV + 0.50 * wh_up), 720.0 - y6, Df)
            x_notch = xV + 0.50 * wh_up
            wh_lo = _diag_h_span(xR - x_notch, y6, Df)
            y3 = y6 + (xV - (x_notch - wh_up)) * (720.0 - y6) / (xR - x_notch)
            y9 = y6 - (xV - (x_notch - wh_lo)) * y6 / (xR - x_notch)
            pts[2], pts[3] = (xV, 720.0), (xV, y3)
            pts[4], pts[5] = (xR - wh_up, 720.0), (xR, 720.0)
            pts[6] = (x_notch, y6)
            pts[7], pts[8] = (xR, 0.0), (xR - wh_lo, 0.0)
            pts[9], pts[10] = (xV, y9), (xV, 0.0)
        elif ch == "M":
            xL = 14.0
            xR = (490.0, 536.0, 608.0)[mi]
            Vm = (66.0, 128.0, 168.0)[mi]
            xLi, xRi = xL + Vm, xR - Vm
            xMid = (xLi + xRi) * 0.5
            yv = (250.0, 275.0, 315.0)[mi]
            yb = (55.0, 45.0, 40.0)[mi]
            dx = xMid - xLi
            dy = 720.0 - yv
            v_arm = Dd * math.hypot(dx, dy) / max(1e-6, dx)
            y_arm = 720.0 - v_arm
            x10 = xLi + (y_arm - yb) * dx / dy
            x9 = 2.0 * xMid - x10
            pts[2], pts[3], pts[4] = (xLi, 720.0), (xMid, yv), (xRi, 720.0)
            pts[5], pts[6], pts[7] = (xR, 720.0), (xR, 0.0), (xRi, 0.0)
            pts[8], pts[9], pts[10] = (xRi, y_arm), (x9, yb), (x10, yb)
            pts[11], pts[12] = (xLi, y_arm), (xLi, 0.0)
        elif ch == "N":
            xL = 14.0
            xR = (409.0, 434.0, 486.0)[mi]
            Vn = (66.0, 128.0, 162.0)[mi]
            Dn_N = (58.0, 110.0, 120.0)[mi]
            xLi, xRi = xL + Vn, xR - Vn
            dx = xRi - xLi
            v_diag = Dn_N
            for _ in range(24):
                nxt = Dn_N * math.hypot(dx, 720.0 - v_diag) / max(1e-6, dx)
                v_diag = 0.5 * (v_diag + nxt)
            pts[2], pts[3], pts[4] = (xLi, 720.0), (xRi, v_diag), (xRi, 720.0)
            pts[5], pts[6], pts[7] = (xR, 720.0), (xR, 0.0), (xRi, 0.0)
            pts[8], pts[9] = (xLi, 720.0 - v_diag), (xLi, 0.0)
        elif ch == "4":
            xL = 9.0
            xR = (389.0, 404.0, 434.0)[mi]
            xi = xR - V
            yb = 185.0
            yt = yb + H
            x2 = xi - 18.0
            dx = x2 - xL
            dy = 720.0 - yt
            wh = _diag_h_span(dx, dy, Df)
            x11 = xL + wh
            y13 = yt + (xi - x11) * dy / dx
            pts[1], pts[2] = (xL, yt), (x2, 720.0)
            pts[3] = (xR, 720.0)
            pts[4], pts[5] = (xR, yt), (xR + 18.0, yt)
            pts[6], pts[7], pts[8] = (xR + 18.0, yb), (xR, yb), (xR, 0.0)
            pts[9], pts[10] = (xi, 0.0), (xi, yb)
            pts[11], pts[12], pts[13] = (x11, yt), (xi, yt), (xi, y13)
        elif ch == "7":
            xL, xR = pts[0][0], pts[1][0]
            yb = 720.0 - H
            x4 = 112.0
            wh = _solve_diag_h_span(lambda w: xR - w - x4, yb, Dp)
            pts[2], pts[3], pts[4], pts[5], pts[6] = (xR, yb), (x4 + wh, 0.0), (x4, 0.0), (xR - wh, yb), (xL, yb)
        elif ch == "B":
            xL, xR = pts[0][0], pts[6][0]
            ym = 367.0
            _remap_contour_box(pts, 15, 34, xL + V, xR - V, ym + H * 0.5, 720.0 - H)
            _remap_contour_box(pts, 35, 54, xL + V, xR - V, H, ym - H * 0.5)
        elif ch == "D":
            xL, xR = pts[0][0], pts[6][0]
            _remap_contour_box(pts, 12, 31, xL + V, xR - V, H, 720.0 - H)
        elif ch == "0":
            xL, xR = pts[14][0], pts[4][0]
            _remap_contour_box(pts, 20, 39, xL + V, xR - V, H, 728.0 - H)
        elif ch == "Q":
            xL, xR = pts[19][0], pts[4][0]
            _remap_contour_box(pts, 25, 44, xL + V, xR - V, H, 728.0 - H)
        elif ch == "P":
            xL, xR = pts[0][0], pts[6][0]
            y_bo = (259.0, 259.0, 245.0)[mi]
            old_y12 = pts[12][1]
            dy_bo = y_bo - old_y12
            if abs(dy_bo) > 0.5:
                pts[11] = (pts[11][0], y_bo)
                pts[12] = (pts[12][0], y_bo)
                pts[10] = (pts[10][0], y_bo)
                pts[9] = (pts[9][0], pts[9][1] + dy_bo * 0.5)
            _remap_contour_box(pts, 14, 33, xL + V, xR - V, y_bo + H, 720.0 - H)
        elif ch == "R":
            xL = 14.0
            # Match P's exact top & right bowl width (399, 407, 417) across masters
            xR_p = (399.0, 407.0, 417.0)[mi]
            old_xR = pts[6][0]
            if abs(xR_p - old_xR) > 0.1:
                scale_r = (xR_p - xL) / max(1.0, old_xR - xL)
                for idx in range(2, 11):
                    pts[idx] = (xL + (pts[idx][0] - xL) * scale_r, pts[idx][1])
            xR = xR_p
            yj = 274.0
            _remap_contour_box(pts, 17, 36, xL + V, xR - V, yj + H, 720.0 - H)
            Dr = (65.0, 128.0, 164.0)[mi]
            x12 = (402.0, 420.0, 456.0)[mi]
            x11 = (224.0, 294.0, 376.0)[mi]
            wh = _diag_h_span(x12 - x11, yj, Dr)
            pts[14] = (x11 - wh, yj)
            pts[11] = (x11, yj)
            pts[13] = (x12 - wh, 0.0)
            pts[12] = (x12, 0.0)
            pts[10] = (max(pts[10][0], x11 + 6.0), yj)
            pts[9] = _mid(pts[8], pts[10])
        elif ch == "8":
            xL, xR = pts[17][0], pts[4][0]
            ym = 367.0
            _remap_contour_box(pts, 26, 45, xL + V, xR - V, ym + H * 0.5, 728.0 - H)
            _remap_contour_box(pts, 46, 65, xL + V, xR - V, H, ym - H * 0.5)
        elif ch == "6":
            xL, xR = pts[18][0], pts[8][0]
            ym_t = (410.0, 418.0, 442.0)[mi]
            pts[1] = (pts[1][0], 728.0 - H)
            pts[2] = (xL + V, 728.0 - H)
            pts[3] = (xL + V, ym_t)
            pts[4] = (pts[4][0], ym_t)
            pts[5] = (pts[5][0], ym_t)
            pts[6] = _mid(pts[5], pts[7])
            _remap_contour_box(pts, 24, 43, xL + V, xR - V, H, ym_t - H)
        elif ch == "9":
            xL, xR = pts[8][0], pts[18][0]
            ym_b = (310.0, 302.0, 278.0)[mi]
            pts[1] = (pts[1][0], H)
            pts[2] = (xR - V, H)
            pts[3] = (xR - V, ym_b)
            pts[4] = (pts[4][0], ym_b)
            pts[5] = (pts[5][0], ym_b)
            pts[6] = _mid(pts[5], pts[7])
            _remap_contour_box(pts, 24, 43, xL + V, xR - V, ym_b + H, 728.0 - H)
        elif ch == "&":
            xL = 14.0
            shift_s = (15.0, 53.0, 120.0)[mi]
            shift_tail = (12.0, 36.0, 62.0)[mi]
            old_spine = pts[4][0]
            x_spine = old_spine + shift_s
            for idx in range(13):
                px, py = pts[idx]
                if idx in (0, 1, 2):
                    scale = (x_spine - 140.0) / max(1.0, old_spine - 140.0)
                    pts[idx] = (140.0 + (px - 140.0) * scale, py)
                elif idx in (3, 4, 5, 6):
                    pts[idx] = (px + shift_s, py)
                elif idx in (7, 8, 9, 10, 11, 12):
                    pts[idx] = (px + shift_tail, py)
            pts[13] = ((140.0 + x_spine) * 0.5, 0.0)
            ym = 367.0
            _remap_contour_box(pts, 27, 46, xL + V, x_spine - V, ym + H * 0.5, 728.0 - H)
            _remap_contour_box(pts, 47, 66, xL + V, x_spine - V, H, ym - H * 0.5)
        elif ch == "C":
            xL = 13.0
            x_add = (0.0, 0.0, 12.0)[mi]
            if x_add > 0.0:
                for idx in list(range(0, 6)) + list(range(16, 30)) + list(range(38, 44)):
                    pts[idx] = (pts[idx][0] + x_add, pts[idx][1])
            x_open = pts[0][0]
            x_in = xL + V
            yt, yb = 728.0 - H, H
            rx = min(28.0, 0.44 * max(8.0, x_open - x_in))
            ry = min(36.0, 0.25 * (yt - yb))
            _place_90_arc(pts, (1, 2, 3, 4, 5), x_open, yt, 0, -1, ry, -1, 0, rx)
            _place_90_arc(pts, (6, 7, 8, 9, 10), x_in, yt, 1, 0, rx, 0, -1, ry)
            _place_90_arc(pts, (11, 12, 13, 14, 15), x_in, yb, 0, 1, ry, 1, 0, rx)
            _place_90_arc(pts, (16, 17, 18, 19, 20), x_open, yb, -1, 0, rx, 0, 1, ry)
            pts[0] = (x_open, pts[0][1])
            pts[21] = (x_open, pts[21][1])
        elif ch == "G":
            xL, xR = pts[18][0], pts[8][0]
            xLi, xRi = xL + V, xR - V
            ys_t = (331.0, 342.0, 362.0)[mi]
            ys_b = ys_t - H
            pts[0] = (xRi, pts[0][1])
            pts[1] = (xRi, 728.0 - H)
            pts[2] = (xLi, 728.0 - H)
            pts[3] = (xLi, H)
            pts[4] = (xRi, H)
            pts[5] = (xRi, ys_b)
            pts[6] = (pts[6][0], ys_b)
            pts[7] = (pts[7][0], ys_t)
            pts[8] = (xR, ys_t)
        elif ch == "J":
            xL = 9.0
            x_add = (0.0, 0.0, 18.0)[mi]
            if x_add > 0.0:
                for idx in range(0, 6):
                    pts[idx] = (pts[idx][0] + x_add, pts[idx][1])
                pts[6] = (pts[6][0] + x_add * 0.5, pts[6][1])
            xR = pts[1][0]
            pts[13] = (xL + V, pts[13][1])
            pts[14] = (xL + V, H)
            pts[15] = (xR - V, H)
            pts[0] = (xR - V, 720.0)
        elif ch == "U":
            xL, xR = pts[0][0], pts[13][0]
            xLi, xRi = xL + V, xR - V
            rx = min(28.0, 0.44 * max(8.0, xRi - xLi))
            ry = min(36.0, 0.45 * (720.0 - H))
            pts[1] = (xLi, 720.0)
            pts[12] = (xRi, 720.0)
            _place_90_arc(pts, (2, 3, 4, 5, 6), xLi, H, 0, 1, ry, 1, 0, rx)
            _place_90_arc(pts, (7, 8, 9, 10, 11), xRi, H, -1, 0, rx, 0, 1, ry)
        elif ch == "2":
            xL, xR = pts[0][0], pts[17][0]
            xLi, xRi = xL + V, xR - V
            yt = 728.0 - H
            pts[3] = (xRi, yt)
            pts[4] = (xLi, yt)
            pts[5] = (xLi, yt - 58.0)
            pts[6] = (xL, yt - 58.0)
            y1 = (74.0, 148.0, 200.0)[mi]
            y2 = pts[2][1]
            pts[1] = (xL, y1)
            pts[2] = (xRi, y2)
            # Keep bottom-left neck of 2 clean and open (never pinched left of xL)
            pts[18] = ((68.0, 134.0, 184.0)[mi], H)
            pts[19] = (xR, H)
        elif ch == "3":
            xL, xR = pts[0][0], pts[5][0]
            xRi = xR - V
            pts[15] = (xL, H)
            pts[16] = (xRi, H)
            pts[17] = (xRi, 360.0 - H * 0.5)
            pts[18] = (pts[18][0], 360.0 - H * 0.5)
            pts[19] = (pts[19][0], 360.0 + H * 0.5)
            pts[20] = (xRi, 360.0 + H * 0.5)
            pts[21] = (xRi, 728.0 - H)
            pts[22] = (xL, 728.0 - H)
        elif ch == "5":
            xL, xR = pts[0][0], pts[8][0]
            xLi, xRi = xL + V, xR - V
            ym_t = (403.0, 414.0, 440.0)[mi]
            pts[2] = (xR, 720.0 - H)
            pts[3] = (xLi, 720.0 - H)
            pts[4] = (xLi, ym_t)
            pts[5] = (max(pts[5][0], xLi + 20.0), ym_t)
            pts[6] = (max(pts[6][0], pts[5][0] + 20.0), ym_t)
            pts[7] = _mid(pts[6], pts[8])
            pts[16] = (xL, H)
            pts[17] = (xRi, H)
            pts[18] = (xRi, ym_t - H)
            pts[19] = (xL, ym_t - H)
        elif ch == "?":
            xL, xR = pts[0][0], pts[10][0]
            xMid = (xL + xR) * 0.5
            pts[16] = (xR - V, 728.0 - H)
            pts[17] = (min(xL + V, xR - V - 22.0), 728.0 - H)
            pts[18] = (pts[17][0], pts[18][1])
            pts[15] = (xR - V, pts[15][1])
            pts[12] = (xMid + V * 0.5, pts[12][1])
            pts[13] = (xMid - V * 0.5, pts[13][1])
            pts[14] = (xMid - V * 0.5, pts[14][1])


def extract_gvar_master_offsets(gvar_raw: bytes, gid: int, n_pts: int, axis_count: int, gvar_offs: list[int], arr_off: int, xs: list[int], ys: list[int]):
    """Extract w300, w700, w1200 coordinates and raw tuple entries for a glyph."""
    o1, o2 = gvar_offs[gid], gvar_offs[gid + 1]
    w700 = [(float(x), float(y)) for x, y in zip(xs, ys)]
    w300 = list(w700)
    w1200 = list(w700)
    if o1 == o2:
        return w300, w700, w1200

    base = arr_off + o1
    tvc, data_off = struct.unpack(">HH", gvar_raw[base : base + 4])
    count = tvc & 0x0FFF
    dpos = base + data_off
    pos = base + 4
    shared_pts: list[int] = []
    if tvc & 0x8000:
        shared_pts, dpos = unpack_points(gvar_raw, dpos, n_pts)

    for _ in range(count):
        vsz, tidx = struct.unpack(">HH", gvar_raw[pos : pos + 4])
        pos += 4
        peak_vals: list[float] = []
        if tidx & 0x8000:
            peak_vals = [x / 16384.0 for x in struct.unpack(f">{axis_count}h", gvar_raw[pos : pos + axis_count * 2])]
            pos += axis_count * 2
        if tidx & 0x4000:
            pos += axis_count * 4
        tstart = dpos
        if tidx & 0x2000:
            pts, dpos = unpack_points(gvar_raw, dpos, n_pts)
        else:
            pts = list(shared_pts)
        dx, dpos = unpack_deltas(gvar_raw, dpos, len(pts))
        dy, dpos = unpack_deltas(gvar_raw, dpos, len(pts))
        dpos = tstart + vsz

        if len(peak_vals) == 4 and abs(peak_vals[1]) < 1e-4 and abs(peak_vals[2]) < 1e-4 and abs(peak_vals[3]) < 1e-4:
            target = w300 if peak_vals[0] < 0 else w1200
            for p, ddx, ddy in zip(pts, dx, dy):
                if p < len(target):
                    bx, by = target[p]
                    target[p] = (bx + ddx, by + ddy)

    return w300, w700, w1200


def round_corner_bezier_points(
    p_prev: tuple[float, float],
    v: tuple[float, float],
    p_next: tuple[float, float],
    setback: float,
) -> list[tuple[float, float, int]]:
    """
    Replace sharp corner `v` with a symmetric 2-quadratic-Bezier circular arc:
    P0 (on) -> C1 (off) -> M (on) -> C2 (off) -> P2 (on).
    """
    ux1, uy1 = p_prev[0] - v[0], p_prev[1] - v[1]
    ux2, uy2 = p_next[0] - v[0], p_next[1] - v[1]
    l1 = math.hypot(ux1, uy1)
    l2 = math.hypot(ux2, uy2)
    if l1 < 1e-6 or l2 < 1e-6 or setback <= 0.5:
        return [(v[0], v[1], 1)]
    ux1 /= l1
    uy1 /= l1
    ux2 /= l2
    uy2 /= l2

    dot = max(-0.9999, min(0.9999, -(ux1 * ux2 + uy1 * uy2)))
    alpha_turn = math.acos(dot)  # exterior turn angle in (0, pi)
    if alpha_turn <= 0.05:
        return [(v[0], v[1], 1)]

    tan_half = math.tan(alpha_turn * 0.5)
    tan_quarter = math.tan(alpha_turn * 0.25)
    handle = setback * (tan_quarter / tan_half) if abs(tan_half) > 1e-6 else setback * 0.5

    p0x = v[0] + ux1 * setback
    p0y = v[1] + uy1 * setback
    c1x = v[0] + ux1 * (setback - handle)
    c1y = v[1] + uy1 * (setback - handle)
    c2x = v[0] + ux2 * (setback - handle)
    c2y = v[1] + uy2 * (setback - handle)
    mx = (c1x + c2x) * 0.5
    my = (c1y + c2y) * 0.5
    p2x = v[0] + ux2 * setback
    p2y = v[1] + uy2 * setback

    return [
        (p0x, p0y, 1),
        (c1x, c1y, 0),
        (mx, my, 1),
        (c2x, c2y, 0),
        (p2x, p2y, 1),
    ]


def round_glyph_across_masters(
    ch: str,
    g,
    w300: list[tuple[float, float]],
    w700: list[tuple[float, float]],
    w1200: list[tuple[float, float]],
) -> tuple[dict[str, object], list[tuple[float, float]], list[tuple[float, float]], list[tuple[float, float]], int] | None:
    """
    Round corners of large letter contours for non-logo glyphs consistently across
    all 3 wght masters so point counts, point order, and COLR/gvar dot offsets remain valid.
    Returns (new_g, new_w300, new_w700, new_w1200, old_big_pts_count) or None if unchanged.
    """
    if not ch or ch in STROKE_PRESERVE_CHARS:
        return None

    starts = [0] + [e + 1 for e in g["ends"][:-1]]
    big_contours: list[tuple[int, int, int]] = []
    for ci, (st, en) in enumerate(zip(starts, g["ends"])):
        xs = [w700[i][0] for i in range(st, en + 1)]
        ys = [w700[i][1] for i in range(st, en + 1)]
        if max(xs) - min(xs) > 30 or max(ys) - min(ys) > 30:
            big_contours.append((ci, st, en))

    if not big_contours:
        return None
    old_big_pts_count = max(en for _, _, en in big_contours) + 1

    # Clone coordinate lists and unify horizontal/vertical/diagonal stroke widths first
    m300 = list(w300)
    m700 = list(w700)
    m1200 = list(w1200)
    normalize_glyph_strokes_across_masters(ch, m300, m700, m1200)

    # Extend tiny 8-UPM vertical tangent stubs on '2' and '?' before curve arch start so left tip rounds cleanly
    if ch == "2":
        for pts in (m300, m700, m1200):
            y6 = pts[6][1]
            y7 = pts[7][1]
            y8 = pts[8][1]
            min_stub = min(28.0, 0.45 * max(0.0, y8 - y6))
            if y7 - y6 < min_stub:
                pts[7] = (pts[7][0], round(y6 + min_stub))
    elif ch == "?":
        for pts in (m300, m700, m1200):
            y0 = pts[0][1]
            y1 = pts[1][1]
            y2 = pts[2][1]
            min_stub = min(28.0, 0.45 * max(0.0, y2 - y0))
            if y1 - y0 < min_stub:
                pts[1] = (pts[1][0], round(y0 + min_stub))

    # Select rounded corner indices per big contour from w700 geometry
    selected_by_contour: dict[int, dict[int, float]] = {}
    radius_profiles = {
        "outer": (33.0, 64.0, 102.0),
        "counter": (18.0, 26.0, 14.0),
        "bowl": (30.0, 36.0, 24.0),
    }

    for ci, st, en in big_contours:
        if ch in SKIP_ROUNDING_CHARS:
            selected_by_contour[ci] = {}
            continue
        n = en - st + 1
        fl = [bool(g["flags"][st + k] & 1) for k in range(n)]
        pts700 = [m700[st + k] for k in range(n)]
        area = sum(pts700[k][0] * pts700[(k + 1) % n][1] - pts700[(k + 1) % n][0] * pts700[k][1] for k in range(n)) * 0.5
        cw = area < 0

        sel: dict[int, str] = {}
        bowl_set = BOWL_CONCAVE_CORNERS.get(ch, set()) if ci == 0 else set()
        for k in range(n):
            if not (fl[(k - 1) % n] and fl[k] and fl[(k + 1) % n]):
                continue
            p0, p1, p2 = pts700[(k - 1) % n], pts700[k], pts700[(k + 1) % n]
            v1x, v1y = p1[0] - p0[0], p1[1] - p0[1]
            v2x, v2y = p2[0] - p1[0], p2[1] - p1[1]
            l1, l2 = math.hypot(v1x, v1y), math.hypot(v2x, v2y)
            if l1 < 1e-4 or l2 < 1e-4:
                continue
            ang = math.degrees(math.acos(max(-1.0, min(1.0, (v1x * v2x + v1y * v2y) / (l1 * l2)))))
            if ang <= 10.0:
                continue
            cross = v1x * v2y - v1y * v2x
            conv = (cross < 0) if cw else (cross > 0)
            if ci >= 1:
                if conv:
                    sel[k] = "counter"
            elif conv:
                sel[k] = "outer"
            elif k in bowl_set:
                sel[k] = "bowl"

        if sel:
            selected_by_contour[ci] = sel

    if not selected_by_contour:
        return None

    def build_master_contour(master_pts: list[tuple[float, float]], st: int, en: int, ci: int, master_idx: int) -> list[tuple[float, float, int]]:
        n = en - st + 1
        pts = [master_pts[st + k] for k in range(n)]
        fl = [1 if (g["flags"][st + k] & 1) else 0 for k in range(n)]
        sel = selected_by_contour.get(ci)
        if not sel:
            return [(pts[k][0], pts[k][1], fl[k]) for k in range(n)]

        # Compute edge-safe equal-radius setback for each selected corner
        edge_lens = [
            math.hypot(pts[(k + 1) % n][0] - pts[k][0], pts[(k + 1) % n][1] - pts[k][1])
            for k in range(n)
        ]
        radii: dict[int, float] = {}
        tan_halves: dict[int, float] = {}
        for k, kind in sel.items():
            p0, p1, p2 = pts[(k - 1) % n], pts[k], pts[(k + 1) % n]
            u1x, u1y = p0[0] - p1[0], p0[1] - p1[1]
            u2x, u2y = p2[0] - p1[0], p2[1] - p1[1]
            l1, l2 = math.hypot(u1x, u1y), math.hypot(u2x, u2y)
            if l1 < 1e-4 or l2 < 1e-4:
                radii[k] = 0.0
                tan_halves[k] = 0.0
                continue
            dot = max(-0.9999, min(0.9999, -(u1x * u2x + u1y * u2y) / (l1 * l2)))
            alpha_turn = math.acos(dot)
            radii[k] = radius_profiles[kind][master_idx]
            tan_halves[k] = math.tan(alpha_turn * 0.5)

        for k in sel:
            kp = (k - 1) % n
            kn = (k + 1) % n
            th = tan_halves[k]
            if th <= 1e-6:
                radii[k] = 0.0
                continue
            if th > 1.8:
                # Cap setback on very sharp acute tips (e.g. A/V apex) so the counter stays clean and open
                radii[k] = min(radii[k], (radii[k] * 1.8) / th)
            if kp not in sel:
                radii[k] = min(radii[k], (0.90 * edge_lens[kp]) / th)
            if kn not in sel:
                radii[k] = min(radii[k], (0.90 * edge_lens[k]) / th)

        # Symmetrically clamp edges shared by two selected corners so acute/obtuse pairs keep matching radii
        for _ in range(2):
            for k in sel:
                kn = (k + 1) % n
                if kn in sel:
                    denom = tan_halves[k] + tan_halves[kn]
                    if denom > 1e-6 and radii[k] * tan_halves[k] + radii[kn] * tan_halves[kn] > 0.98 * edge_lens[k]:
                        r_cap = (0.98 * edge_lens[k]) / denom
                        radii[k] = min(radii[k], r_cap)
                        radii[kn] = min(radii[kn], r_cap)

        setbacks = {k: max(0.0, radii[k] * tan_halves[k]) for k in sel}

        out_pts: list[tuple[float, float, int]] = []
        for k in range(n):
            if k in sel and setbacks[k] > 0.5:
                out_pts.extend(
                    round_corner_bezier_points(pts[(k - 1) % n], pts[k], pts[(k + 1) % n], setbacks[k])
                )
            else:
                out_pts.append((pts[k][0], pts[k][1], fl[k]))
        return out_pts

    # Rebuild big contours identically across all 3 masters, then append untouched small dot contours
    out_300: list[tuple[float, float]] = []
    out_700: list[tuple[float, float]] = []
    out_1200: list[tuple[float, float]] = []
    out_flags: list[int] = []
    out_ends: list[int] = []

    big_contour_set = {ci for ci, _, _ in big_contours}
    for ci, (st, en) in enumerate(zip(starts, g["ends"])):
        if ci in big_contour_set:
            c300 = build_master_contour(m300, st, en, ci, 0)
            c700 = build_master_contour(m700, st, en, ci, 1)
            c1200 = build_master_contour(m1200, st, en, ci, 2)
            assert len(c300) == len(c700) == len(c1200)
            for p3, p7, p12 in zip(c300, c700, c1200):
                out_300.append((round(p3[0]), round(p3[1])))
                out_700.append((round(p7[0]), round(p7[1])))
                out_1200.append((round(p12[0]), round(p12[1])))
                out_flags.append(p7[2])
            out_ends.append(len(out_700) - 1)
        else:
            for k in range(st, en + 1):
                out_300.append((round(m300[k][0]), round(m300[k][1])))
                out_700.append((round(m700[k][0]), round(m700[k][1])))
                out_1200.append((round(m1200[k][0]), round(m1200[k][1])))
                out_flags.append(g["flags"][k] & 1)
            out_ends.append(len(out_700) - 1)

    new_g = {
        "n_contours": g["n_contours"],
        "ends": out_ends,
        "inst": g["inst"],
        "flags": out_flags,
        "xs": [int(p[0]) for p in out_700],
        "ys": [int(p[1]) for p in out_700],
        "bbox": (
            min(int(p[0]) for p in out_700),
            min(int(p[1]) for p in out_700),
            max(int(p[0]) for p in out_700),
            max(int(p[1]) for p in out_700),
        ),
    }
    return new_g, out_300, out_700, out_1200, old_big_pts_count


def main() -> None:
    if SOURCE_TTF.exists():
        raw = SOURCE_TTF.read_bytes()
    else:
        raw = subprocess.check_output(
            ["git", "show", "d4ddb87:src/assets/fonts/sito-colander-variable.ttf"]
        )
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

    # Parse gvar header and offsets
    maj, minv, axis_count, shared_cnt, shared_off, g_cnt, gvar_flags, arr_off = struct.unpack(
        ">HHHHIHHI", gvar_raw[:20]
    )
    if gvar_flags & 1:
        gvar_offs = list(struct.unpack(f">{g_cnt + 1}I", gvar_raw[20 : 20 + (g_cnt + 1) * 4]))
    else:
        gvar_offs = [x * 2 for x in struct.unpack(f">{g_cnt + 1}H", gvar_raw[20 : 20 + (g_cnt + 1) * 2])]

    # 0. Round sharp corners on non-logo glyphs across all wght masters
    rounded_wght_overrides: dict[
        int,
        tuple[list[tuple[float, float]], list[tuple[float, float]], list[tuple[float, float]], int, int],
    ] = {}
    for gid in range(1, num_glyphs):
        g = glyphs[gid]
        if not g:
            continue
        ch = rev_cmap.get(gid, "")
        old_n_pts = g["ends"][-1] + 1 + 4
        m300, m700, m1200 = extract_gvar_master_offsets(
            gvar_raw, gid, old_n_pts, axis_count, gvar_offs, arr_off, g["xs"], g["ys"]
        )
        res = round_glyph_across_masters(ch, g, m300, m700, m1200)
        if res is not None:
            new_g, new_300, new_700, new_1200, old_big_pts = res
            delta_pts = (new_g["ends"][-1] + 1) - (g["ends"][-1] + 1)
            glyphs[gid] = new_g
            rounded_wght_overrides[gid] = (new_300, new_700, new_1200, old_big_pts, delta_pts)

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

    # 2. Rebuild gvar with updated wght contour deltas and phantom point deltas
    new_gvar_entries: list[bytes] = []
    for gid in range(num_glyphs):
        o1, o2 = gvar_offs[gid], gvar_offs[gid + 1]
        if o1 == o2 or glyphs[gid] is None:
            new_gvar_entries.append(b"")
            continue

        g = glyphs[gid]
        outer_end = g["ends"][0] + 1
        n_pts = g["ends"][-1] + 1 + 4
        override = rounded_wght_overrides.get(gid)
        old_n_pts = n_pts - override[4] if override else n_pts
        base = arr_off + o1
        tvc, data_off = struct.unpack(">HH", gvar_raw[base : base + 4])
        count = tvc & 0x0FFF
        dpos = base + data_off
        pos = base + 4
        shared_pts: list[int] = []
        if tvc & 0x8000:
            shared_pts, dpos = unpack_points(gvar_raw, dpos, old_n_pts)

        # Decode every tuple variation, remap point indices & update rounded contour + phantom deltas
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
                pts, dpos = unpack_points(gvar_raw, dpos, old_n_pts)
            else:
                pts = list(shared_pts)
            dx, dpos = unpack_deltas(gvar_raw, dpos, len(pts))
            dy, dpos = unpack_deltas(gvar_raw, dpos, len(pts))
            dpos = tstart + vsz

            if override:
                new_300, new_700, new_1200, old_big_pts, delta_pts = override
                remapped: dict[int, tuple[int, int]] = {}
                for p, x, y in zip(pts, dx, dy):
                    np = p + delta_pts if p >= old_big_pts else p
                    remapped[np] = (x, y)
                pts = sorted(remapped.keys())
                dx = [remapped[p][0] for p in pts]
                dy = [remapped[p][1] for p in pts]

            # Check if this tuple is pure wght axis (+1.0 or -1.0)
            if len(peak_vals) == 4 and abs(peak_vals[1]) < 1e-4 and abs(peak_vals[2]) < 1e-4 and abs(peak_vals[3]) < 1e-4:
                pdict = {p: (x, y) for p, x, y in zip(pts, dx, dy)}
                if override:
                    new_300, new_700, new_1200, old_big_pts, delta_pts = override
                    target_pts = new_300 if peak_vals[0] < 0 else new_1200
                    new_big_pts = old_big_pts + delta_pts
                    for idx in range(new_big_pts):
                        ddx = int(round(target_pts[idx][0] - new_700[idx][0]))
                        ddy = int(round(target_pts[idx][1] - new_700[idx][1]))
                        if ddx != 0 or ddy != 0:
                            pdict[idx] = (ddx, ddy)
                        elif idx in pdict:
                            del pdict[idx]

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

    # 3. Compute 2D Optical Pair Kerning across all visible glyphs (using both w700 & w1000 clearances)
    profiles_1000: dict[int, tuple[list[float | None], list[float | None]]] = {}
    for gid in range(num_glyphs):
        g = glyphs[gid]
        if not g:
            continue
        ov = rounded_wght_overrides.get(gid)
        if ov is not None:
            _, p700, p1200, _, _ = ov
            x_min_700 = min(p[0] for p in p700)
            dx_s = (new_lsb[gid] - int(round(x_min_700))) if gid in new_lsb else 0
            xs1000 = [p700[i][0] * 0.4 + p1200[i][0] * 0.6 + dx_s for i in range(len(p700))]
            ys1000 = [p700[i][1] * 0.4 + p1200[i][1] * 0.6 for i in range(len(p700))]
            poly1000 = trace_outer_contour([int(round(x)) for x in xs1000], [int(round(y)) for y in ys1000], g["flags"], g["ends"])
            l1000, r1000, _, _ = glyph_horizontal_profile(poly1000)
            profiles_1000[gid] = (l1000, r1000)
        else:
            old_n = g["ends"][-1] + 1 + 4
            _, m700, m1200 = extract_gvar_master_offsets(
                gvar_raw, gid, old_n, axis_count, gvar_offs, arr_off, g["xs"], g["ys"]
            )
            xs1000 = [int(round(m700[i][0] * 0.4 + m1200[i][0] * 0.6)) for i in range(len(m700))]
            ys1000 = [int(round(m700[i][1] * 0.4 + m1200[i][1] * 0.6)) for i in range(len(m700))]
            poly1000 = trace_outer_contour(xs1000, ys1000, g["flags"], g["ends"])
            l1000, r1000, _, _ = glyph_horizontal_profile(poly1000)
            profiles_1000[gid] = (l1000, r1000)

    h_gid = cmap[ord("H")]
    ref_closeness, _ = perceived_pair_closeness(profiles[h_gid][1], profiles[h_gid][0], TARGET_STEM_PAIR_GAP)

    visible_gids = sorted(gid for gid in rev_cmap if gid != space_gid and gid in profiles)
    kern_pairs: list[tuple[int, int, int]] = []

    for l_gid in visible_gids:
        _, right_L, _, _ = profiles[l_gid]
        _, right_L_1000 = profiles_1000[l_gid]
        l_ch = rev_cmap[l_gid]
        for r_gid in visible_gids:
            left_R, _, _, _ = profiles[r_gid]
            left_R_1000, _ = profiles_1000[r_gid]
            r_ch = rev_cmap[r_gid]
            base_gap = float(new_rsb[l_gid] + new_lsb[r_gid])

            # Shape-aware inked clearance floors based on which two letters meet
            diag_overhang = (l_ch in "AVWYL" and r_ch in "AVWYT") or (
                l_ch in "T7" and r_ch in "AVW"
            )
            soft_overhang = (
                (l_ch in "AVWXY74LTFPK" and r_ch in "JO0CGSQ47")
                or (l_ch in "O0CGDSQ" and r_ch in "AVWXY7T")
                or (l_ch in "KFL" and r_ch in "AVWXY")
            )
            min_w700 = MIN_PHYSICAL_GAP
            if (l_ch == "S" and r_ch in "BDEFHIKLMNPRU01235689") or (
                r_ch == "S" and l_ch in "BDEFHIMNORU01235689"
            ):
                min_w700 = 24.0

            if diag_overhang:
                min_poly_gap = 0.0
            elif soft_overhang:
                min_poly_gap = 6.0
            elif l_ch in "HIMN" and r_ch in "BDEFHIKLMNPRU":
                # Straight-wall vertical pairs (e.g. N-E) need full vertical separation so stems don't crowd
                min_poly_gap = 28.0
                min_w700 = max(min_w700, 28.0)
            else:
                min_poly_gap = 14.0

            if l_ch == "T" and r_ch == "O":
                min_poly_gap = 9.0

            k_lo = int(math.ceil(min_poly_gap - base_gap))
            best_k = 0
            best_err = 1e18
            for k in range(max(-24, k_lo), 18):
                eff_gap = base_gap + k
                c, min_g = perceived_pair_closeness(right_L, left_R, eff_gap)
                if min_g < min_w700:
                    continue
                _, min_g_1000 = perceived_pair_closeness(right_L_1000, left_R_1000, eff_gap + 2.0)
                if min_g_1000 < 16.0:
                    continue
                err = abs(c - ref_closeness)
                if err < best_err:
                    best_err = err
                    best_k = k

            # Extra gentle S-I separation above I-T without inflating all S pairs unnecessarily
            if l_ch == "S" and r_ch == "I":
                best_k = max(best_k, 4)

            if abs(best_k) >= 2:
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
    max_points = 0
    max_contours = 0

    for gid in range(num_glyphs):
        g = glyphs[gid]
        adv, lsb = hmtx_entries[gid]
        max_adv = max(max_adv, adv)
        if g is None:
            new_loca_offs.append(len(new_glyf))
            continue
        max_points = max(max_points, g["ends"][-1] + 1)
        max_contours = max(max_contours, g["n_contours"])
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

    # Update maxp (maxPoints, maxContours)
    maxp = bytearray(tables["maxp"])
    if len(maxp) >= 10:
        prev_max_pts, prev_max_cnt = struct.unpack(">HH", maxp[6:10])
        maxp[6:10] = struct.pack(">HH", max(prev_max_pts, max_points), max(prev_max_cnt, max_contours))
    tables["maxp"] = bytes(maxp)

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
