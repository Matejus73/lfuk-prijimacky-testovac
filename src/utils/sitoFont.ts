/**
 * Lightweight TrueType Variable Font parser & layout engine for
 * `src/assets/fonts/sito-colander-variable.ttf` (optically spaced Hoss Round XNarrow).
 *
 * Evaluates `glyf` + `gvar` (wght axis, HOLE=0 solid), `hmtx`, `cmap`, and `GPOS`
 * pair kerning directly so any text string anywhere on the site renders with
 * consistent optical spacing and enters the WebGL2 / Canvas2D SDF morph pipeline.
 */

export const SITO_FONT_DEFAULT_WEIGHT = 1000;
export const SITO_FONT_MIN_WEIGHT = 300;
export const SITO_FONT_MAX_WEIGHT = 1200;
export const SITO_FONT_CAP_HEIGHT = 728;

export interface SitoFontPoint {
  x: number;
  y: number;
  onCurve: boolean;
}

export type SitoDiacriticKind = 'acute' | 'caron' | 'circumflex' | 'diaeresis' | 'ring';

export interface SitoPlacedGlyph {
  gid: number;
  char: string;
  baseChar: string;
  x: number;
  advance: number;
  contours: SitoFontPoint[][];
  diacritic: SitoDiacriticKind | null;
}

export interface SitoTextLayout {
  text: string;
  weight: number;
  unitsPerEm: number;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  width: number;
  height: number;
  capHeight: number;
  aspectRatio: number;
  glyphs: SitoPlacedGlyph[];
}

interface RawAxis {
  tag: string;
  minValue: number;
  defaultValue: number;
  maxValue: number;
}

interface RawGlyph {
  nContours: number;
  ends: number[];
  xs: number[];
  ys: number[];
  onCurve: boolean[];
}

interface RawGvarTuple {
  peak: number[];
  interStart: number[] | null;
  interEnd: number[] | null;
  points: number[];
  dx: number[];
  dy: number[];
}

export interface SitoParsedFont {
  unitsPerEm: number;
  numGlyphs: number;
  axes: RawAxis[];
  cmap: Map<number, number>;
  hmtxAdv: Int32Array;
  hmtxLsb: Int32Array;
  kerning: Map<number, number>; // key = (leftGid << 16) | rightGid
  glyphs: (RawGlyph | null)[];
  gvarTuples: RawGvarTuple[][];
}

const fontLoadCache = new Map<string, Promise<SitoParsedFont>>();

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function readTag(view: DataView, offset: number): string {
  return String.fromCharCode(
    view.getUint8(offset),
    view.getUint8(offset + 1),
    view.getUint8(offset + 2),
    view.getUint8(offset + 3),
  );
}

function parseTableDirectory(view: DataView): Map<string, { offset: number; length: number }> {
  const numTables = view.getUint16(4, false);
  const tables = new Map<string, { offset: number; length: number }>();
  for (let i = 0; i < numTables; i += 1) {
    const off = 12 + i * 16;
    const tag = readTag(view, off);
    const tblOff = view.getUint32(off + 8, false);
    const tblLen = view.getUint32(off + 12, false);
    tables.set(tag, { offset: tblOff, length: tblLen });
  }
  return tables;
}

function parseCmap(view: DataView, offset: number): Map<number, number> {
  const cmap = new Map<number, number>();
  const numSub = view.getUint16(offset + 2, false);
  for (let i = 0; i < numSub; i += 1) {
    const subOff = offset + view.getUint32(offset + 4 + i * 8 + 4, false);
    const fmt = view.getUint16(subOff, false);
    if (fmt === 4) {
      const segCount = view.getUint16(subOff + 6, false) >>> 1;
      const endsOff = subOff + 14;
      const startsOff = endsOff + segCount * 2 + 2;
      const deltasOff = startsOff + segCount * 2;
      const rangesOff = deltasOff + segCount * 2;
      for (let s = 0; s < segCount; s += 1) {
        const start = view.getUint16(startsOff + s * 2, false);
        const end = view.getUint16(endsOff + s * 2, false);
        if (start === 0xffff) continue;
        const delta = view.getInt16(deltasOff + s * 2, false);
        const rangeOffset = view.getUint16(rangesOff + s * 2, false);
        for (let cp = start; cp <= end; cp += 1) {
          let gid = 0;
          if (rangeOffset === 0) {
            gid = (cp + delta) & 0xffff;
          } else {
            const addr = rangesOff + s * 2 + rangeOffset + (cp - start) * 2;
            const rawGid = view.getUint16(addr, false);
            gid = rawGid !== 0 ? (rawGid + delta) & 0xffff : 0;
          }
          cmap.set(cp, gid);
        }
      }
      break;
    }
  }
  return cmap;
}

function parseSimpleGlyph(view: DataView, start: number, end: number): RawGlyph | null {
  if (end <= start) return null;
  const nContours = view.getInt16(start, false);
  if (nContours <= 0) return null;

  const ends: number[] = new Array(nContours);
  for (let c = 0; c < nContours; c += 1) {
    ends[c] = view.getUint16(start + 10 + c * 2, false);
  }
  const nPts = ends[nContours - 1] + 1;
  const instLen = view.getUint16(start + 10 + nContours * 2, false);
  let p = start + 12 + nContours * 2 + instLen;

  const flags = new Uint8Array(nPts);
  let fi = 0;
  while (fi < nPts) {
    const fl = view.getUint8(p);
    p += 1;
    flags[fi] = fl;
    fi += 1;
    if (fl & 8) {
      const rep = view.getUint8(p);
      p += 1;
      for (let r = 0; r < rep && fi < nPts; r += 1) {
        flags[fi] = fl;
        fi += 1;
      }
    }
  }

  const xs = new Array<number>(nPts);
  let cx = 0;
  for (let i = 0; i < nPts; i += 1) {
    const fl = flags[i];
    let dx = 0;
    if (fl & 2) {
      dx = view.getUint8(p);
      p += 1;
      if (!(fl & 16)) dx = -dx;
    } else if (!(fl & 16)) {
      dx = view.getInt16(p, false);
      p += 2;
    }
    cx += dx;
    xs[i] = cx;
  }

  const ys = new Array<number>(nPts);
  let cy = 0;
  for (let i = 0; i < nPts; i += 1) {
    const fl = flags[i];
    let dy = 0;
    if (fl & 4) {
      dy = view.getUint8(p);
      p += 1;
      if (!(fl & 32)) dy = -dy;
    } else if (!(fl & 32)) {
      dy = view.getInt16(p, false);
      p += 2;
    }
    cy += dy;
    ys[i] = cy;
  }

  const onCurve = new Array<boolean>(nPts);
  for (let i = 0; i < nPts; i += 1) {
    onCurve[i] = (flags[i] & 1) !== 0;
  }

  return { nContours, ends, xs, ys, onCurve };
}

function unpackGvarPoints(view: DataView, pos: number, totalPts: number): { points: number[]; nextPos: number } {
  const b = view.getUint8(pos);
  pos += 1;
  if (b === 0) {
    const all = new Array<number>(totalPts);
    for (let i = 0; i < totalPts; i += 1) all[i] = i;
    return { points: all, nextPos: pos };
  }
  let count: number;
  if (b & 0x80) {
    count = ((b & 0x7f) << 8) | view.getUint8(pos);
    pos += 1;
  } else {
    count = b & 0x7f;
  }

  const points: number[] = [];
  let cur = 0;
  while (points.length < count) {
    const hdr = view.getUint8(pos);
    pos += 1;
    const isWord = (hdr & 0x80) !== 0;
    const run = (hdr & 0x7f) + 1;
    for (let r = 0; r < run; r += 1) {
      const d = isWord ? view.getUint16(pos, false) : view.getUint8(pos);
      pos += isWord ? 2 : 1;
      cur += d;
      points.push(cur);
    }
  }
  return { points, nextPos: pos };
}

function unpackGvarDeltas(view: DataView, pos: number, count: number): { deltas: number[]; nextPos: number } {
  const deltas = new Array<number>(count);
  let i = 0;
  while (i < count) {
    const hdr = view.getUint8(pos);
    pos += 1;
    const run = (hdr & 0x3f) + 1;
    if (hdr & 0x80) {
      for (let r = 0; r < run && i < count; r += 1) {
        deltas[i] = 0;
        i += 1;
      }
    } else if (hdr & 0x40) {
      for (let r = 0; r < run && i < count; r += 1) {
        deltas[i] = view.getInt16(pos, false);
        pos += 2;
        i += 1;
      }
    } else {
      for (let r = 0; r < run && i < count; r += 1) {
        deltas[i] = view.getInt8(pos);
        pos += 1;
        i += 1;
      }
    }
  }
  return { deltas, nextPos: pos };
}

function parseGvar(
  view: DataView,
  gvarOff: number,
  glyphs: (RawGlyph | null)[],
): RawGvarTuple[][] {
  const axisCount = view.getUint16(gvarOff + 4, false);
  const sharedTupleCount = view.getUint16(gvarOff + 6, false);
  const sharedTuplesOff = gvarOff + view.getUint32(gvarOff + 8, false);
  const glyphCount = view.getUint16(gvarOff + 12, false);
  const flags = view.getUint16(gvarOff + 14, false);
  const arrayOff = gvarOff + view.getUint32(gvarOff + 16, false);

  const sharedTuples: number[][] = [];
  for (let i = 0; i < sharedTupleCount; i += 1) {
    const tuple = new Array<number>(axisCount);
    for (let a = 0; a < axisCount; a += 1) {
      tuple[a] = view.getInt16(sharedTuplesOff + (i * axisCount + a) * 2, false) / 16384;
    }
    sharedTuples.push(tuple);
  }

  const offs = new Array<number>(glyphCount + 1);
  for (let i = 0; i <= glyphCount; i += 1) {
    offs[i] =
      flags & 1
        ? view.getUint32(gvarOff + 20 + i * 4, false)
        : view.getUint16(gvarOff + 20 + i * 2, false) * 2;
  }

  const result: RawGvarTuple[][] = new Array(glyphCount);
  for (let gid = 0; gid < glyphCount; gid += 1) {
    const glyph = glyphs[gid];
    if (!glyph || offs[gid + 1] <= offs[gid]) {
      result[gid] = [];
      continue;
    }
    const nPts = glyph.xs.length + 4;
    const base = arrayOff + offs[gid];
    const tvc = view.getUint16(base, false);
    const count = tvc & 0x0fff;
    let dpos = base + view.getUint16(base + 2, false);
    let pos = base + 4;

    let sharedPts: number[] = [];
    if (tvc & 0x8000) {
      const unpacked = unpackGvarPoints(view, dpos, nPts);
      sharedPts = unpacked.points;
      dpos = unpacked.nextPos;
    }

    const tuples: RawGvarTuple[] = [];
    for (let t = 0; t < count; t += 1) {
      const varDataSize = view.getUint16(pos, false);
      const tupleIndex = view.getUint16(pos + 2, false);
      pos += 4;

      let peak: number[];
      if (tupleIndex & 0x8000) {
        peak = new Array<number>(axisCount);
        for (let a = 0; a < axisCount; a += 1) {
          peak[a] = view.getInt16(pos, false) / 16384;
          pos += 2;
        }
      } else {
        peak = sharedTuples[tupleIndex & 0x0fff] ?? new Array(axisCount).fill(0);
      }

      let interStart: number[] | null = null;
      let interEnd: number[] | null = null;
      if (tupleIndex & 0x4000) {
        interStart = new Array<number>(axisCount);
        interEnd = new Array<number>(axisCount);
        for (let a = 0; a < axisCount; a += 1) {
          interStart[a] = view.getInt16(pos, false) / 16384;
          pos += 2;
        }
        for (let a = 0; a < axisCount; a += 1) {
          interEnd[a] = view.getInt16(pos, false) / 16384;
          pos += 2;
        }
      }

      const tStart = dpos;
      let points = sharedPts;
      if (tupleIndex & 0x2000) {
        const unpacked = unpackGvarPoints(view, dpos, nPts);
        points = unpacked.points;
        dpos = unpacked.nextPos;
      }
      const dxRes = unpackGvarDeltas(view, dpos, points.length);
      dpos = dxRes.nextPos;
      const dyRes = unpackGvarDeltas(view, dpos, points.length);
      dpos = tStart + varDataSize;

      tuples.push({
        peak,
        interStart,
        interEnd,
        points,
        dx: dxRes.deltas,
        dy: dyRes.deltas,
      });
    }
    result[gid] = tuples;
  }

  return result;
}

function parseGposKerning(view: DataView, gposOff: number): Map<number, number> {
  const kerning = new Map<number, number>();
  const llOff = gposOff + view.getUint16(gposOff + 8, false);
  const lookupCount = view.getUint16(llOff, false);
  for (let l = 0; l < lookupCount; l += 1) {
    const lookupOff = llOff + view.getUint16(llOff + 2 + l * 2, false);
    const lookupType = view.getUint16(lookupOff, false);
    if (lookupType !== 2) continue;
    const subCount = view.getUint16(lookupOff + 4, false);
    for (let s = 0; s < subCount; s += 1) {
      const subOff = lookupOff + view.getUint16(lookupOff + 6 + s * 2, false);
      const posFormat = view.getUint16(subOff, false);
      if (posFormat !== 1) continue;
      const covOff = subOff + view.getUint16(subOff + 2, false);
      const vf1 = view.getUint16(subOff + 4, false);
      const vf2 = view.getUint16(subOff + 6, false);
      if (vf1 !== 4 || vf2 !== 0) continue;
      const covFormat = view.getUint16(covOff, false);
      if (covFormat !== 1) continue;
      const covCount = view.getUint16(covOff + 2, false);
      const pairSetCount = view.getUint16(subOff + 8, false);
      const count = Math.min(covCount, pairSetCount);
      for (let i = 0; i < count; i += 1) {
        const firstGid = view.getUint16(covOff + 4 + i * 2, false);
        const psOff = subOff + view.getUint16(subOff + 10 + i * 2, false);
        const pairCount = view.getUint16(psOff, false);
        for (let p = 0; p < pairCount; p += 1) {
          const secondGid = view.getUint16(psOff + 2 + p * 4, false);
          const xAdv = view.getInt16(psOff + 4 + p * 4, false);
          kerning.set((firstGid << 16) | secondGid, xAdv);
        }
      }
    }
  }
  return kerning;
}

export function parseSitoFontBuffer(buffer: ArrayBuffer): SitoParsedFont {
  const view = new DataView(buffer);
  const tables = parseTableDirectory(view);

  const head = tables.get('head')!;
  const maxp = tables.get('maxp')!;
  const fvar = tables.get('fvar')!;
  const cmapTbl = tables.get('cmap')!;
  const hmtx = tables.get('hmtx')!;
  const loca = tables.get('loca')!;
  const glyf = tables.get('glyf')!;
  const gvar = tables.get('gvar');
  const gpos = tables.get('GPOS');

  const unitsPerEm = view.getUint16(head.offset + 18, false);
  const indexToLocFormat = view.getInt16(head.offset + 50, false);
  const numGlyphs = view.getUint16(maxp.offset + 4, false);

  const axesOff = fvar.offset + view.getUint16(fvar.offset + 4, false);
  const axisCount = view.getUint16(fvar.offset + 8, false);
  const axisSize = view.getUint16(fvar.offset + 10, false);
  const axes: RawAxis[] = [];
  for (let i = 0; i < axisCount; i += 1) {
    const aOff = axesOff + i * axisSize;
    axes.push({
      tag: readTag(view, aOff),
      minValue: view.getInt32(aOff + 4, false) / 65536,
      defaultValue: view.getInt32(aOff + 8, false) / 65536,
      maxValue: view.getInt32(aOff + 12, false) / 65536,
    });
  }

  const cmap = parseCmap(view, cmapTbl.offset);

  const hmtxAdv = new Int32Array(numGlyphs);
  const hmtxLsb = new Int32Array(numGlyphs);
  for (let gid = 0; gid < numGlyphs; gid += 1) {
    hmtxAdv[gid] = view.getUint16(hmtx.offset + gid * 4, false);
    hmtxLsb[gid] = view.getInt16(hmtx.offset + gid * 4 + 2, false);
  }

  const locaOffs = new Array<number>(numGlyphs + 1);
  for (let i = 0; i <= numGlyphs; i += 1) {
    locaOffs[i] =
      indexToLocFormat === 0
        ? view.getUint16(loca.offset + i * 2, false) * 2
        : view.getUint32(loca.offset + i * 4, false);
  }

  const glyphs: (RawGlyph | null)[] = new Array(numGlyphs);
  for (let gid = 0; gid < numGlyphs; gid += 1) {
    glyphs[gid] = parseSimpleGlyph(view, glyf.offset + locaOffs[gid], glyf.offset + locaOffs[gid + 1]);
  }

  const gvarTuples = gvar ? parseGvar(view, gvar.offset, glyphs) : new Array(numGlyphs).fill([]);
  const kerning = gpos ? parseGposKerning(view, gpos.offset) : new Map<number, number>();

  return {
    unitsPerEm,
    numGlyphs,
    axes,
    cmap,
    hmtxAdv,
    hmtxLsb,
    kerning,
    glyphs,
    gvarTuples,
  };
}

export async function loadSitoFont(url: string): Promise<SitoParsedFont> {
  const cached = fontLoadCache.get(url);
  if (cached) return cached;

  const promise = (async () => {
    const res = await fetch(url);
    if (!res.ok) {
      throw new Error(`Failed to load Sito font (${res.status}): ${url}`);
    }
    const buf = await res.arrayBuffer();
    return parseSitoFontBuffer(buf);
  })();

  fontLoadCache.set(url, promise);
  return promise;
}

function normalizeAxisCoords(font: SitoParsedFont, weight: number, hole = 0): number[] {
  return font.axes.map((axis) => {
    let val = axis.defaultValue;
    if (axis.tag === 'wght') {
      val = clamp(weight, axis.minValue, axis.maxValue);
    } else if (axis.tag === 'HOLE') {
      val = clamp(hole, axis.minValue, axis.maxValue);
    } else if (axis.tag === 'HRND') {
      val = 100;
    } else if (axis.tag === 'RAND') {
      val = 0;
    }
    if (val >= axis.defaultValue) {
      const denom = axis.maxValue - axis.defaultValue;
      return denom > 0 ? clamp((val - axis.defaultValue) / denom, 0, 1) : 0;
    }
    const denom = axis.defaultValue - axis.minValue;
    return denom > 0 ? clamp((val - axis.defaultValue) / denom, -1, 0) : 0;
  });
}

function computeTupleScalar(tuple: RawGvarTuple, coords: number[]): number {
  let scalar = 1;
  for (let a = 0; a < coords.length; a += 1) {
    const peak = tuple.peak[a] ?? 0;
    const v = coords[a] ?? 0;
    if (peak === 0) continue;
    if (v === 0 || (peak > 0 && v < 0) || (peak < 0 && v > 0)) {
      return 0;
    }
    if (tuple.interStart && tuple.interEnd) {
      const s = tuple.interStart[a] ?? 0;
      const e = tuple.interEnd[a] ?? 0;
      if (v < s || v > e) return 0;
      if (v < peak) {
        scalar *= peak !== s ? (v - s) / (peak - s) : 1;
      } else if (v > peak) {
        scalar *= e !== peak ? (e - v) / (e - peak) : 1;
      }
    } else if (Math.abs(v) < Math.abs(peak)) {
      scalar *= v / peak;
    }
  }
  return scalar;
}

function evaluateSolidGlyph(
  font: SitoParsedFont,
  gid: number,
  coords: number[],
): { contours: SitoFontPoint[][]; advance: number } {
  const baseAdv = font.hmtxAdv[gid] ?? 0;
  const raw = font.glyphs[gid];
  if (!raw) {
    return { contours: [], advance: baseAdv };
  }

  const nPts = raw.xs.length;
  const xs = Float64Array.from(raw.xs);
  const ys = Float64Array.from(raw.ys);
  let pp0Dx = 0;
  let pp1Dx = 0;

  const tuples = font.gvarTuples[gid] ?? [];
  for (const tuple of tuples) {
    const scalar = computeTupleScalar(tuple, coords);
    if (Math.abs(scalar) < 1e-6) continue;
    for (let i = 0; i < tuple.points.length; i += 1) {
      const pIdx = tuple.points[i];
      const dx = tuple.dx[i] * scalar;
      const dy = tuple.dy[i] * scalar;
      if (pIdx < nPts) {
        xs[pIdx] += dx;
        ys[pIdx] += dy;
      } else if (pIdx === nPts) {
        pp0Dx += dx;
      } else if (pIdx === nPts + 1) {
        pp1Dx += dx;
      }
    }
  }

  // Shift points horizontally by -pp0Dx so origin stays aligned with left phantom
  if (Math.abs(pp0Dx) > 1e-6) {
    for (let i = 0; i < nPts; i += 1) {
      xs[i] -= pp0Dx;
    }
  }

  // Filter out collapsed colander holes (when HOLE=0 shrinks colander circles to <= 4 UPM)
  const contours: SitoFontPoint[][] = [];
  let start = 0;
  for (const end of raw.ends) {
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (let i = start; i <= end; i += 1) {
      const x = xs[i];
      const y = ys[i];
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    if (Math.max(maxX - minX, maxY - minY) > 6) {
      const pts: SitoFontPoint[] = [];
      for (let i = start; i <= end; i += 1) {
        pts.push({ x: xs[i], y: ys[i], onCurve: raw.onCurve[i] });
      }
      contours.push(pts);
    }
    start = end + 1;
  }

  return {
    contours,
    advance: baseAdv + (pp1Dx - pp0Dx),
  };
}

function resolveGlyphAndDiacritic(
  font: SitoParsedFont,
  char: string,
): { gid: number; baseChar: string; diacritic: SitoDiacriticKind | null } {
  const upper = char.toUpperCase();
  const cp = upper.codePointAt(0) ?? 32;
  const direct = font.cmap.get(cp);
  if (direct !== undefined) {
    return { gid: direct, baseChar: String.fromCodePoint(cp), diacritic: null };
  }

  // Decompose Slovak / Latin-ext characters (e.g. Á -> A + acute, Č -> C + caron)
  const decomposed = upper.normalize('NFD');
  let baseCp = 32;
  let diacritic: SitoDiacriticKind | null = null;
  for (const part of decomposed) {
    const code = part.codePointAt(0) ?? 0;
    if (code === 0x0301) diacritic = 'acute';
    else if (code === 0x030c) diacritic = 'caron';
    else if (code === 0x0302) diacritic = 'circumflex';
    else if (code === 0x0308) diacritic = 'diaeresis';
    else if (code === 0x030a) diacritic = 'ring';
    else if (baseCp === 32 && font.cmap.has(code)) {
      baseCp = code;
    }
  }
  return {
    gid: font.cmap.get(baseCp) ?? 0,
    baseChar: String.fromCodePoint(baseCp),
    diacritic,
  };
}

export function measureAndLayoutSitoText(
  font: SitoParsedFont,
  text: string,
  options?: { weight?: number; letterSpacing?: number },
): SitoTextLayout {
  const safeText = text.length > 0 ? text : 'SITO';
  const weight = clamp(options?.weight ?? SITO_FONT_DEFAULT_WEIGHT, SITO_FONT_MIN_WEIGHT, SITO_FONT_MAX_WEIGHT);
  const extraTracking = (options?.letterSpacing ?? 0) * font.unitsPerEm;
  const coords = normalizeAxisCoords(font, weight, 0);

  const evalCache = new Map<number, { contours: SitoFontPoint[][]; advance: number }>();
  const getEvaluated = (gid: number) => {
    let entry = evalCache.get(gid);
    if (!entry) {
      entry = evaluateSolidGlyph(font, gid, coords);
      evalCache.set(gid, entry);
    }
    return entry;
  };

  let cursorX = 0;
  let prevGid: number | null = null;
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = 0;
  let maxY = SITO_FONT_CAP_HEIGHT;

  const placed: SitoPlacedGlyph[] = [];
  const chars = Array.from(safeText);
  for (let idx = 0; idx < chars.length; idx += 1) {
    const ch = chars[idx];
    const { gid, baseChar, diacritic } = resolveGlyphAndDiacritic(font, ch);
    if (prevGid !== null) {
      const kern = font.kerning.get((prevGid << 16) | gid) ?? 0;
      cursorX += kern + extraTracking;
    }

    const { contours, advance } = getEvaluated(gid);
    for (const contour of contours) {
      for (const pt of contour) {
        const gx = cursorX + pt.x;
        if (gx < minX) minX = gx;
        if (gx > maxX) maxX = gx;
        if (pt.y < minY) minY = pt.y;
        if (pt.y > maxY) maxY = pt.y;
      }
    }
    if (diacritic) {
      maxY = Math.max(maxY, SITO_FONT_CAP_HEIGHT + 135);
    }

    placed.push({
      gid,
      char: ch,
      baseChar,
      x: cursorX,
      advance,
      contours,
      diacritic,
    });
    cursorX += advance;
    prevGid = gid;
  }

  if (!Number.isFinite(minX) || maxX <= minX) {
    minX = 0;
    maxX = Math.max(cursorX, 200);
  }

  const width = maxX - minX;
  const height = maxY - minY;
  return {
    text: safeText,
    weight,
    unitsPerEm: font.unitsPerEm,
    minX,
    maxX,
    minY,
    maxY,
    width,
    height,
    capHeight: SITO_FONT_CAP_HEIGHT,
    aspectRatio: width / Math.max(height, 1),
    glyphs: placed,
  };
}

function appendContourToPath(
  ctx: CanvasRenderingContext2D,
  pts: SitoFontPoint[],
  offsetX: number,
  maxY: number,
  scaleX: number,
  scaleY: number,
  padX: number,
  padY: number,
  minX: number,
): void {
  const n = pts.length;
  if (n < 3) return;
  const tx = (x: number) => padX + (offsetX + x - minX) * scaleX;
  const ty = (y: number) => padY + (maxY - y) * scaleY;

  const firstOn = pts.findIndex((p) => p.onCurve);
  if (firstOn === -1) {
    const startX = (pts[n - 1].x + pts[0].x) * 0.5;
    const startY = (pts[n - 1].y + pts[0].y) * 0.5;
    ctx.moveTo(tx(startX), ty(startY));
    for (let i = 0; i < n; i += 1) {
      const curr = pts[i];
      const next = pts[(i + 1) % n];
      const mx = (curr.x + next.x) * 0.5;
      const my = (curr.y + next.y) * 0.5;
      ctx.quadraticCurveTo(tx(curr.x), ty(curr.y), tx(mx), ty(my));
    }
    ctx.closePath();
    return;
  }

  ctx.moveTo(tx(pts[firstOn].x), ty(pts[firstOn].y));
  let i = 1;
  while (i <= n) {
    const curr = pts[(firstOn + i) % n];
    if (curr.onCurve) {
      ctx.lineTo(tx(curr.x), ty(curr.y));
      i += 1;
    } else {
      const next = pts[(firstOn + i + 1) % n];
      if (next.onCurve) {
        ctx.quadraticCurveTo(tx(curr.x), ty(curr.y), tx(next.x), ty(next.y));
        i += 2;
      } else {
        const mx = (curr.x + next.x) * 0.5;
        const my = (curr.y + next.y) * 0.5;
        ctx.quadraticCurveTo(tx(curr.x), ty(curr.y), tx(mx), ty(my));
        i += 1;
      }
    }
  }
  ctx.closePath();
}

function drawDiacritic(
  ctx: CanvasRenderingContext2D,
  kind: SitoDiacriticKind,
  centerX: number,
  baseTopY: number,
  maxY: number,
  scaleX: number,
  scaleY: number,
  padX: number,
  padY: number,
  minX: number,
): void {
  const tx = (x: number) => padX + (x - minX) * scaleX;
  const ty = (y: number) => padY + (maxY - y) * scaleY;
  const y0 = baseTopY + 48;

  ctx.save();
  ctx.strokeStyle = ctx.fillStyle;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(2, 54 * scaleY);

  if (kind === 'acute') {
    ctx.beginPath();
    ctx.moveTo(tx(centerX - 36), ty(y0));
    ctx.lineTo(tx(centerX + 54), ty(y0 + 72));
    ctx.stroke();
  } else if (kind === 'caron') {
    ctx.beginPath();
    ctx.moveTo(tx(centerX - 66), ty(y0 + 72));
    ctx.lineTo(tx(centerX), ty(y0));
    ctx.lineTo(tx(centerX + 66), ty(y0 + 72));
    ctx.stroke();
  } else if (kind === 'circumflex') {
    ctx.beginPath();
    ctx.moveTo(tx(centerX - 66), ty(y0));
    ctx.lineTo(tx(centerX), ty(y0 + 72));
    ctx.lineTo(tx(centerX + 66), ty(y0));
    ctx.stroke();
  } else if (kind === 'diaeresis') {
    const r = Math.max(1.5, 32 * scaleY);
    for (const dx of [-48, 48]) {
      ctx.beginPath();
      ctx.arc(tx(centerX + dx), ty(y0 + 38), r, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (kind === 'ring') {
    ctx.lineWidth = Math.max(1.5, 30 * scaleY);
    ctx.beginPath();
    ctx.arc(tx(centerX), ty(y0 + 44), Math.max(2, 40 * scaleY), 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawSitoTextLayout(
  ctx: CanvasRenderingContext2D,
  layout: SitoTextLayout,
  gridWidth: number,
  gridHeight: number,
  padX: number,
  padY: number,
  options?: { fillOCounters?: boolean },
): void {
  const drawW = Math.max(1, gridWidth - padX * 2);
  const drawH = Math.max(1, gridHeight - padY * 2);
  const scale = Math.min(drawW / Math.max(layout.width, 1), drawH / Math.max(layout.height, 1));
  const usedW = layout.width * scale;
  const usedH = layout.height * scale;
  const offX = padX + (drawW - usedW) * 0.5;
  const offY = padY + (drawH - usedH) * 0.5;

  ctx.beginPath();
  const fillOCounters = Boolean(options?.fillOCounters);
  for (const glyph of layout.glyphs) {
    const contours =
      fillOCounters && glyph.baseChar === 'O' && glyph.contours.length > 1
        ? glyph.contours.slice(0, 1)
        : glyph.contours;
    for (const contour of contours) {
      appendContourToPath(ctx, contour, glyph.x, layout.maxY, scale, scale, offX, offY, layout.minX);
    }
  }
  ctx.fill('nonzero');

  for (const glyph of layout.glyphs) {
    if (!glyph.diacritic || glyph.contours.length === 0) continue;
    let gMinX = Infinity;
    let gMaxX = -Infinity;
    let gMaxY = SITO_FONT_CAP_HEIGHT;
    for (const pt of glyph.contours[0]) {
      if (pt.x < gMinX) gMinX = pt.x;
      if (pt.x > gMaxX) gMaxX = pt.x;
      if (pt.y > gMaxY) gMaxY = pt.y;
    }
    const center = glyph.x + (gMinX + gMaxX) * 0.5;
    drawDiacritic(ctx, glyph.diacritic, center, gMaxY, layout.maxY, scale, scale, offX, offY, layout.minX);
  }
}
