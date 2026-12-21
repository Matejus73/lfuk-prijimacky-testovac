export interface ThumbAngleLimits {
  topMaxAngle: number;
  bottomMaxAngle: number;
}

export interface ThumbFollowState {
  prevRawDeg: number | null;
  cursorDeg: number;
  targetAngle: number;
}

export const DEFAULT_THUMB_MAX_ANGLE_DEG = 12;
export const IPAD_THUMB_ANCHOR_RIG_X = 385 / 1520;
export const IPAD_THUMB_ANCHOR_RIG_Y = 366 / 840;
export const THUMB_FOLLOW_SMOOTHING = 10;

const THUMB_REST_AXIS_X = 100;
const THUMB_REST_AXIS_Y = -207;
const THUMB_REST_AXIS_LEN = Math.hypot(THUMB_REST_AXIS_X, THUMB_REST_AXIS_Y);
const THUMB_DEADZONE_PX = 10;
const THUMB_TANH_SCALE_DEG = 36;

function normalizeZero(value: number): number {
  return value === 0 ? 0 : value;
}

function resolveAngleForMagnitude(
  absDeg: number,
  limit: number,
  backFade: number,
): number {
  if (limit <= 0 || backFade <= 0) return 0;

  const scale = Math.max(THUMB_TANH_SCALE_DEG, limit * 0.55);
  const norm = Math.tanh(180 / scale);
  const tanhAngle = limit * (Math.tanh(Math.min(absDeg, 180) / scale) / norm);
  const directAngle = Math.min(absDeg, limit);
  const directBlend = Math.min(1, Math.max(0, (limit - 90) / 90));
  const curved = tanhAngle + (directAngle - tanhAngle) * directBlend;

  return curved * backFade;
}

function getCursorPolarInfo(
  dx: number,
  dy: number,
): { rawDeg: number; cosAngle: number } | null {
  const dist = Math.hypot(dx, dy);
  if (!Number.isFinite(dist) || dist < THUMB_DEADZONE_PX) return null;

  const dot = THUMB_REST_AXIS_X * dx + THUMB_REST_AXIS_Y * dy;
  const cross = THUMB_REST_AXIS_X * dy - THUMB_REST_AXIS_Y * dx;
  const cosAngle = dot / (THUMB_REST_AXIS_LEN * dist);
  const rawDeg = (Math.atan2(cross, dot) * 180) / Math.PI;

  return { rawDeg, cosAngle };
}

function computeBackFade(
  cosAngle: number,
  topMax: number,
  bottomMax: number,
): number {
  const rawBackFade = Math.min(1, Math.max(0, (cosAngle + 0.9) / 0.7));
  const maxAny = Math.max(topMax, bottomMax);
  const wrapBypass = Math.min(1, Math.max(0, (maxAny - 120) / 60));
  return rawBackFade + (1 - rawBackFade) * wrapBypass;
}

export function createThumbFollowState(): ThumbFollowState {
  return {
    prevRawDeg: null,
    cursorDeg: 0,
    targetAngle: 0,
  };
}

export function computeThumbTargetAngle(
  dx: number,
  dy: number,
  limits?: Partial<ThumbAngleLimits>,
): number | null {
  const polar = getCursorPolarInfo(dx, dy);
  if (!polar) return null;

  const topMax = Math.max(0, limits?.topMaxAngle ?? DEFAULT_THUMB_MAX_ANGLE_DEG);
  const bottomMax = Math.max(0, limits?.bottomMaxAngle ?? DEFAULT_THUMB_MAX_ANGLE_DEG);
  const backFade = computeBackFade(polar.cosAngle, topMax, bottomMax);

  if (polar.rawDeg < 0) {
    return normalizeZero(-resolveAngleForMagnitude(-polar.rawDeg, topMax, backFade));
  }

  return normalizeZero(resolveAngleForMagnitude(polar.rawDeg, bottomMax, backFade));
}

export function stepThumbFollowState(
  state: ThumbFollowState,
  dx: number,
  dy: number,
  limits?: Partial<ThumbAngleLimits>,
): number | null {
  const polar = getCursorPolarInfo(dx, dy);
  if (!polar) return null;

  const topMax = Math.max(0, limits?.topMaxAngle ?? DEFAULT_THUMB_MAX_ANGLE_DEG);
  const bottomMax = Math.max(0, limits?.bottomMaxAngle ?? DEFAULT_THUMB_MAX_ANGLE_DEG);
  const { rawDeg, cosAngle } = polar;

  let nextCursorDeg = rawDeg;
  if (state.prevRawDeg !== null && (topMax > 180 || bottomMax > 180)) {
    const delta = ((rawDeg - state.prevRawDeg + 540) % 360) - 180;
    const candidate = state.cursorDeg + delta;

    if (candidate > 180) {
      nextCursorDeg = bottomMax > 180 ? Math.min(bottomMax, candidate) : rawDeg;
    } else if (candidate < -180) {
      nextCursorDeg = topMax > 180 ? Math.max(-topMax, candidate) : rawDeg;
    } else {
      nextCursorDeg = candidate;
    }
  }

  state.prevRawDeg = rawDeg;
  state.cursorDeg = nextCursorDeg;

  const backFade = computeBackFade(cosAngle, topMax, bottomMax);
  const nextTarget =
    nextCursorDeg < 0
      ? normalizeZero(-resolveAngleForMagnitude(-nextCursorDeg, topMax, backFade))
      : normalizeZero(resolveAngleForMagnitude(nextCursorDeg, bottomMax, backFade));

  state.targetAngle = nextTarget;
  return nextTarget;
}

export function clampThumbAngleToLimits(
  angle: number,
  limits: Partial<ThumbAngleLimits>,
): number {
  const topMax = Math.max(0, limits.topMaxAngle ?? DEFAULT_THUMB_MAX_ANGLE_DEG);
  const bottomMax = Math.max(0, limits.bottomMaxAngle ?? DEFAULT_THUMB_MAX_ANGLE_DEG);
  return normalizeZero(Math.min(bottomMax, Math.max(-topMax, angle)));
}
