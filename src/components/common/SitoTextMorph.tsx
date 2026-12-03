import { memo, useEffect, useRef, useState, type CSSProperties } from 'react';
import sitoFontUrl from '../../assets/fonts/sito-colander-variable.ttf';
import {
  clampHoleAmount,
  computeColanderGridMetrics,
  computeCursorBoxDistance,
  computeCursorHoverWeight,
  evaluateColanderTextSdf,
  getOrBuildSitoTextSdf,
  resolveCssColorRgb,
  sampleSdfBilinear,
  type SitoTextSdfData,
} from '../../utils/sdfMorph.ts';
import { useSitoEffectSettings } from '../../utils/sitoEffectContext.ts';
import {
  loadSitoFont,
  measureAndLayoutSitoText,
  SITO_FONT_DEFAULT_WEIGHT,
} from '../../utils/sitoFont.ts';

export type SitoTextHoverMode = 'cursor' | 'uniform' | 'none';

export interface SitoTextMorphProps {
  text: string;
  className?: string;
  style?: CSSProperties;
  ariaLabel?: string;
  weight?: number;
  letterSpacing?: number;
  defaultHole?: number;
  hoverHole?: number;
  hoverMode?: SitoTextHoverMode;
  playIntro?: boolean;
  hovered?: boolean;
  cursorRadius?: number;
  loadSpeed?: number;
  gridSize?: number;
  smoothness?: number;
  sdfRandomness?: number;
  ruggedness?: number;
  roughness?: number;
}

const BASE_LOAD_DURATION_MS = 920;
const RUGGED_DISPLACEMENT_TEXELS = 4.2;

const VERTEX_SHADER_SRC = `#version 300 es
precision highp float;
in vec2 a_pos;
out vec2 v_uv;
void main() {
  v_uv = vec2(a_pos.x * 0.5 + 0.5, 0.5 - a_pos.y * 0.5);
  gl_Position = vec4(a_pos, 0.0, 1.0);
}`;

const FRAGMENT_SHADER_SRC = `#version 300 es
precision highp float;
in vec2 v_uv;
uniform sampler2D u_solidSdf;
uniform float u_baseHole;
uniform float u_hoverHole;
uniform float u_hoverStrength;
uniform float u_cursorMode;
uniform vec2 u_cursorUv;
uniform float u_aspect;
uniform float u_radius;
uniform float u_smoothness;
uniform float u_sdfRandomness;
uniform float u_ruggedness;
uniform float u_roughness;
uniform vec2 u_gridCells;
uniform float u_texelsPerCell;
uniform vec3 u_color;
out vec4 fragColor;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm(vec2 p) {
  float val = 0.0;
  float amp = 0.5;
  for (int i = 0; i < 4; i++) {
    val += amp * (vnoise(p) * 2.0 - 1.0);
    p = p * 2.07 + vec2(17.3, 31.7);
    amp *= 0.5;
  }
  return val;
}

float smoothMax(float a, float b, float k) {
  if (k <= 0.0001) return max(a, b);
  float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
  return mix(a, b, h) + k * h * (1.0 - h);
}

void main() {
  float spatialWeight = 1.0;
  if (u_cursorMode > 0.5) {
    vec2 delta = (v_uv - u_cursorUv) * vec2(u_aspect, 1.0);
    float dist = length(delta);
    spatialWeight = 1.0 - smoothstep(u_radius * 0.14, u_radius, dist);
  }
  float influence = clamp(u_hoverStrength * spatialWeight, 0.0, 1.0);
  float morphedHole = mix(u_baseHole, u_hoverHole, influence);
  float morphT = clamp(max(u_baseHole, morphedHole), 0.0, 1.0);

  vec2 solidSample = texture(u_solidSdf, v_uv).rg;
  float fillO = smoothstep(0.03, 0.24, morphT);
  float dSolid = mix(solidSample.r, solidSample.g, fillO);
  float d = dSolid;

  if (morphT > 0.002) {
    vec2 g = v_uv * u_gridCells;
    vec2 cellId = floor(g);
    vec2 f = fract(g) - 0.5;

    float localMorphT = morphT;
    float stickyWave = 0.5;
    float stickyBias = 0.0;

    if (u_sdfRandomness > 0.001) {
      float jx = (hash21(cellId * 1.13 + vec2(7.1, 3.7)) - 0.5) * 0.1 * u_sdfRandomness;
      float jy = (hash21(cellId * 1.71 + vec2(19.3, 11.9)) - 0.5) * 0.1 * u_sdfRandomness;
      f += vec2(jx, jy);

      float cellRand = hash21(cellId * 2.31 + vec2(5.7, 13.1));
      stickyWave = vnoise(g * 0.65 + vec2(4.3, 9.1));
      stickyBias = (cellRand * 0.55 + stickyWave * 0.45) - 0.5;
      float midEnv = 4.0 * morphT * (1.0 - morphT);
      localMorphT = clamp(morphT - stickyBias * 0.22 * u_sdfRandomness * midEnv, 0.0, 1.0);
    }

    float holeHalf = 0.58 * pow(localMorphT, 1.1);
    float cornerRatio = clamp(0.28 + u_sdfRandomness * 0.16 * max(stickyBias, 0.0), 0.24, 0.55);
    float cornerR = holeHalf * cornerRatio;
    vec2 q = abs(f) - vec2(holeHalf - cornerR);
    float outDist = length(max(q, 0.0));
    float inDist = min(max(q.x, q.y), 0.0);
    float pinholeSuppress = (1.0 - smoothstep(0.0, 0.075, morphT)) * 120.0;
    float midEnv = 4.0 * morphT * (1.0 - morphT);
    float stickyWebOffset = u_sdfRandomness > 0.001
      ? (stickyWave - 0.48) * u_texelsPerCell * 0.085 * u_sdfRandomness * midEnv
      : 0.0;
    float dHole = (outDist + inDist - cornerR) * u_texelsPerCell + pinholeSuppress + stickyWebOffset;

    float erode = smoothstep(0.83, 1.0, morphT) * 3.8;
    float smoothFactor = clamp(u_smoothness + u_sdfRandomness * 0.14 * max(stickyWave, 0.0), 0.0, 1.35);
    float smoothK = smoothFactor * u_texelsPerCell * 0.52
      * smoothstep(0.0, 0.14, morphT)
      * (1.0 - smoothstep(0.86, 1.0, morphT) * 0.65);
    d = smoothMax(dSolid + erode, -dHole, smoothK);
  }

  if (u_ruggedness > 0.001) {
    float solidFade = smoothstep(0.03, 0.22, morphT);
    float emptyFade = 1.0 - smoothstep(0.92, 1.0, morphT);
    float strainerFactor = solidFade * emptyFade * u_ruggedness;
    if (strainerFactor > 0.001) {
      vec2 np = (v_uv * vec2(u_aspect, 1.0)) / max(u_roughness, 0.1);
      float grit = 0.65 * fbm(np * 30.0) + 0.35 * fbm(np * 74.0);
      d += grit * (${RUGGED_DISPLACEMENT_TEXELS.toFixed(1)} * strainerFactor);
    }
  }

  float aa = max(0.55 * fwidth(d), 0.12);
  float alpha = 1.0 - smoothstep(-aa, aa, d);
  fragColor = vec4(u_color * alpha, alpha);
}`;

interface WebGlTextRenderer {
  kind: 'webgl2';
  gl: WebGL2RenderingContext;
  program: WebGLProgram;
  vao: WebGLVertexArrayObject;
  vbo: WebGLBuffer;
  texture: WebGLTexture;
  uploadedKey: string | null;
  uBaseHole: WebGLUniformLocation | null;
  uHoverHole: WebGLUniformLocation | null;
  uHoverStrength: WebGLUniformLocation | null;
  uCursorMode: WebGLUniformLocation | null;
  uCursorUv: WebGLUniformLocation | null;
  uAspect: WebGLUniformLocation | null;
  uRadius: WebGLUniformLocation | null;
  uSmoothness: WebGLUniformLocation | null;
  uSdfRandomness: WebGLUniformLocation | null;
  uRuggedness: WebGLUniformLocation | null;
  uRoughness: WebGLUniformLocation | null;
  uGridCells: WebGLUniformLocation | null;
  uTexelsPerCell: WebGLUniformLocation | null;
  uColor: WebGLUniformLocation | null;
}

interface Canvas2dTextRenderer {
  kind: '2d';
  ctx: CanvasRenderingContext2D;
  offscreen: HTMLCanvasElement;
  offCtx: CanvasRenderingContext2D;
  imageData: ImageData | null;
}

type SdfTextRenderer = WebGlTextRenderer | Canvas2dTextRenderer;

interface RenderState {
  sdfData: SitoTextSdfData;
  baseHole: number;
  hoverHole: number;
  hoverStrength: number;
  hoverMode: SitoTextHoverMode;
  cursorU: number;
  cursorV: number;
  cursorRadius: number;
  gridSize: number;
  smoothness: number;
  sdfRandomness: number;
  ruggedness: number;
  roughness: number;
  colorRgb: [number, number, number];
}

function compileShader(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function createWebGlRenderer(canvas: HTMLCanvasElement): WebGlTextRenderer | null {
  const gl = canvas.getContext('webgl2', {
    alpha: true,
    antialias: false,
    depth: false,
    stencil: false,
    premultipliedAlpha: true,
    preserveDrawingBuffer: true,
  });
  if (!gl) return null;

  const vs = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER_SRC);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER_SRC);
  if (!vs || !fs) {
    if (vs) gl.deleteShader(vs);
    if (fs) gl.deleteShader(fs);
    return null;
  }

  const program = gl.createProgram();
  if (!program) {
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    return null;
  }
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  gl.deleteShader(vs);
  gl.deleteShader(fs);

  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return null;
  }

  const vao = gl.createVertexArray();
  const vbo = gl.createBuffer();
  const texture = gl.createTexture();
  if (!vao || !vbo || !texture) {
    if (vao) gl.deleteVertexArray(vao);
    if (vbo) gl.deleteBuffer(vbo);
    if (texture) gl.deleteTexture(texture);
    gl.deleteProgram(program);
    return null;
  }

  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
    gl.STATIC_DRAW,
  );
  const posLoc = gl.getAttribLocation(program, 'a_pos');
  gl.enableVertexAttribArray(posLoc);
  gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);
  gl.bindVertexArray(null);

  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

  gl.useProgram(program);
  const uSolidSdf = gl.getUniformLocation(program, 'u_solidSdf');
  if (uSolidSdf) gl.uniform1i(uSolidSdf, 0);

  return {
    kind: 'webgl2',
    gl,
    program,
    vao,
    vbo,
    texture,
    uploadedKey: null,
    uBaseHole: gl.getUniformLocation(program, 'u_baseHole'),
    uHoverHole: gl.getUniformLocation(program, 'u_hoverHole'),
    uHoverStrength: gl.getUniformLocation(program, 'u_hoverStrength'),
    uCursorMode: gl.getUniformLocation(program, 'u_cursorMode'),
    uCursorUv: gl.getUniformLocation(program, 'u_cursorUv'),
    uAspect: gl.getUniformLocation(program, 'u_aspect'),
    uRadius: gl.getUniformLocation(program, 'u_radius'),
    uSmoothness: gl.getUniformLocation(program, 'u_smoothness'),
    uSdfRandomness: gl.getUniformLocation(program, 'u_sdfRandomness'),
    uRuggedness: gl.getUniformLocation(program, 'u_ruggedness'),
    uRoughness: gl.getUniformLocation(program, 'u_roughness'),
    uGridCells: gl.getUniformLocation(program, 'u_gridCells'),
    uTexelsPerCell: gl.getUniformLocation(program, 'u_texelsPerCell'),
    uColor: gl.getUniformLocation(program, 'u_color'),
  };
}

function createCanvas2dRenderer(canvas: HTMLCanvasElement): Canvas2dTextRenderer | null {
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const offscreen = document.createElement('canvas');
  const offCtx = offscreen.getContext('2d');
  if (!offCtx) return null;
  return {
    kind: '2d',
    ctx,
    offscreen,
    offCtx,
    imageData: null,
  };
}

function ensureTextSdfUploaded(renderer: WebGlTextRenderer, sdfData: SitoTextSdfData): void {
  if (renderer.uploadedKey === sdfData.key) return;
  const { gl } = renderer;
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, renderer.texture);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  const len = sdfData.solidSdf.length;
  const packed = new Float32Array(len * 2);
  for (let i = 0; i < len; i += 1) {
    packed[i * 2] = sdfData.solidSdf[i];
    packed[i * 2 + 1] = sdfData.grateSolidSdf[i];
  }
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.RG16F,
    sdfData.width,
    sdfData.height,
    0,
    gl.RG,
    gl.FLOAT,
    packed,
  );
  renderer.uploadedKey = sdfData.key;
}

function renderSdfTextState(
  renderer: SdfTextRenderer,
  canvas: HTMLCanvasElement,
  state: RenderState,
): void {
  const { sdfData } = state;
  const grid = computeColanderGridMetrics(sdfData, state.gridSize);
  const activeHover = state.hoverMode !== 'none' && state.hoverStrength > 0.001;
  const effectiveHoverHole = clampHoleAmount(state.hoverHole);

  if (renderer.kind === 'webgl2') {
    ensureTextSdfUploaded(renderer, sdfData);
    const { gl } = renderer;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(renderer.program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, renderer.texture);
    gl.uniform1f(renderer.uBaseHole, clampHoleAmount(state.baseHole));
    gl.uniform1f(renderer.uHoverHole, effectiveHoverHole);
    gl.uniform1f(renderer.uHoverStrength, state.hoverMode === 'none' ? 0 : state.hoverStrength);
    gl.uniform1f(renderer.uCursorMode, state.hoverMode === 'cursor' ? 1 : 0);
    gl.uniform2f(renderer.uCursorUv, state.cursorU, state.cursorV);
    gl.uniform1f(renderer.uAspect, sdfData.aspect);
    gl.uniform1f(renderer.uRadius, state.cursorRadius);
    gl.uniform1f(renderer.uSmoothness, state.smoothness);
    gl.uniform1f(renderer.uSdfRandomness, state.sdfRandomness);
    gl.uniform1f(renderer.uRuggedness, state.ruggedness);
    gl.uniform1f(renderer.uRoughness, state.roughness);
    gl.uniform2f(renderer.uGridCells, grid.gridCellsX, grid.gridCellsY);
    gl.uniform1f(renderer.uTexelsPerCell, grid.texelsPerCell);
    gl.uniform3f(renderer.uColor, state.colorRgb[0], state.colorRgb[1], state.colorRgb[2]);
    gl.bindVertexArray(renderer.vao);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.bindVertexArray(null);
    return;
  }

  if (renderer.offscreen.width !== sdfData.width || renderer.offscreen.height !== sdfData.height) {
    renderer.offscreen.width = sdfData.width;
    renderer.offscreen.height = sdfData.height;
    renderer.imageData = renderer.offCtx.createImageData(sdfData.width, sdfData.height);
  }
  const imageData = renderer.imageData;
  if (!imageData) return;

  const data = imageData.data;
  const r = Math.round(state.colorRgb[0] * 255);
  const g = Math.round(state.colorRgb[1] * 255);
  const b = Math.round(state.colorRgb[2] * 255);
  const aa = 0.65;

  const uniformHole =
    activeHover && state.hoverMode === 'uniform'
      ? Math.max(
          state.baseHole,
          state.baseHole + (effectiveHoverHole - state.baseHole) * state.hoverStrength,
        )
      : state.baseHole;

  for (let y = 0; y < sdfData.height; y += 1) {
    const v = (y + 0.5) / sdfData.height;
    const rowOffset = y * sdfData.width;
    for (let x = 0; x < sdfData.width; x += 1) {
      const u = (x + 0.5) / sdfData.width;
      let localHole = uniformHole;
      if (activeHover && state.hoverMode === 'cursor') {
        const spatial = computeCursorHoverWeight(
          u,
          v,
          state.cursorU,
          state.cursorV,
          sdfData.aspect,
          state.cursorRadius,
        );
        const influence = Math.max(0, Math.min(1, state.hoverStrength * spatial));
        localHole = Math.max(
          state.baseHole,
          state.baseHole + (effectiveHoverHole - state.baseHole) * influence,
        );
      }

      const dSolid = sampleSdfBilinear(sdfData.solidSdf, sdfData.width, sdfData.height, u, v);
      const dSolidGrate =
        sdfData.grateSolidSdf === sdfData.solidSdf
          ? dSolid
          : sampleSdfBilinear(sdfData.grateSolidSdf, sdfData.width, sdfData.height, u, v);
      const d = evaluateColanderTextSdf(dSolid, u, v, localHole, {
        gridCellsX: grid.gridCellsX,
        gridCellsY: grid.gridCellsY,
        texelsPerCell: grid.texelsPerCell,
        dSolidGrate,
        smoothness: state.smoothness,
        sdfRandomness: state.sdfRandomness,
        ruggedness: state.ruggedness,
        roughness: state.roughness,
        aspect: sdfData.aspect,
      });
      const t = Math.max(0, Math.min(1, (aa - d) / (2 * aa)));
      const alpha = t * t * (3 - 2 * t);
      const offset = (rowOffset + x) * 4;
      data[offset] = r;
      data[offset + 1] = g;
      data[offset + 2] = b;
      data[offset + 3] = Math.round(alpha * 255);
    }
  }

  renderer.offCtx.putImageData(imageData, 0, 0);
  renderer.ctx.clearRect(0, 0, canvas.width, canvas.height);
  renderer.ctx.drawImage(renderer.offscreen, 0, 0, canvas.width, canvas.height);
}

function easeOutLoad(t: number): number {
  return 1 - Math.pow(1 - t, 2.1);
}

function easeOutHover(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function estimateInitialAspect(text: string): number {
  const normalized = text.trim().toUpperCase();
  if (normalized === 'SITO') return 2.02;
  return Math.max(0.75, Math.min(8, normalized.length * 0.45));
}

export const SitoTextMorph = memo(function SitoTextMorph({
  text,
  className = '',
  style,
  ariaLabel,
  weight = SITO_FONT_DEFAULT_WEIGHT,
  letterSpacing,
  defaultHole = 0,
  hoverHole,
  hoverMode = 'cursor',
  playIntro = true,
  hovered,
  cursorRadius,
  loadSpeed,
  gridSize,
  smoothness,
  sdfRandomness,
  ruggedness,
  roughness,
}: SitoTextMorphProps) {
  const ctxSettings = useSitoEffectSettings();
  const effHoverHole = clampHoleAmount(hoverHole ?? ctxSettings.hoverHole);
  const effCursorRadius = cursorRadius ?? ctxSettings.cursorRadius;
  const effLoadSpeed = loadSpeed ?? ctxSettings.loadSpeed;
  const effGap = letterSpacing ?? ctxSettings.gap;
  const effGridSize = gridSize ?? ctxSettings.gridSize;
  const effSmoothness = smoothness ?? ctxSettings.smoothness;
  const effSdfRandomness = sdfRandomness ?? ctxSettings.sdfRandomness;
  const effRuggedness = ruggedness ?? ctxSettings.ruggedness;
  const effRoughness = roughness ?? ctxSettings.roughness;
  const effTargetBaseHole = clampHoleAmount(defaultHole);

  const [aspectRatio, setAspectRatio] = useState<number>(() => estimateInitialAspect(text));
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<SdfTextRenderer | null>(null);
  const sdfDataRef = useRef<SitoTextSdfData | null>(null);
  const colorRgbRef = useRef<[number, number, number]>([1, 1, 1]);

  const initialStatic = !playIntro || prefersReducedMotion();
  const baseHoleRef = useRef<number>(initialStatic ? effTargetBaseHole : 1);
  const loadAnimRef = useRef<{
    startHole: number;
    targetHole: number;
    startTime: number;
    durationMs: number;
  } | null>(null);

  const hoverStrengthRef = useRef<number>(0);
  const hoverAnimRef = useRef<{
    startStrength: number;
    targetStrength: number;
    startTime: number;
    durationMs: number;
  } | null>(null);

  const cursorUvRef = useRef<[number, number]>([0.5, 0.5]);
  const targetCursorUvRef = useRef<[number, number]>([0.5, 0.5]);
  const lastStepTimeRef = useRef<number | null>(null);

  const textRef = useRef(text);
  const hoverHoleRef = useRef(effHoverHole);
  const hoverModeRef = useRef(hoverMode);
  const cursorRadiusRef = useRef(effCursorRadius);
  const loadSpeedRef = useRef(effLoadSpeed);
  const gridSizeRef = useRef(effGridSize);
  const smoothnessRef = useRef(effSmoothness);
  const sdfRandomnessRef = useRef(effSdfRandomness);
  const ruggednessRef = useRef(effRuggedness);
  const roughnessRef = useRef(effRoughness);
  const targetBaseHoleRef = useRef(effTargetBaseHole);
  const isHoveredRef = useRef(Boolean(hovered));
  const rafIdRef = useRef<number | null>(null);
  const scheduleTickRef = useRef<() => void>(() => {});

  useEffect(() => {
    textRef.current = text;
    hoverHoleRef.current = effHoverHole;
    hoverModeRef.current = hoverMode;
    cursorRadiusRef.current = effCursorRadius;
    loadSpeedRef.current = effLoadSpeed;
    gridSizeRef.current = effGridSize;
    smoothnessRef.current = effSmoothness;
    sdfRandomnessRef.current = effSdfRandomness;
    ruggednessRef.current = effRuggedness;
    roughnessRef.current = effRoughness;
    targetBaseHoleRef.current = effTargetBaseHole;
  }, [
    effCursorRadius,
    effGridSize,
    effHoverHole,
    effLoadSpeed,
    effRoughness,
    effRuggedness,
    effSdfRandomness,
    effSmoothness,
    effTargetBaseHole,
    hoverMode,
    text,
  ]);

  const drawCurrent = () => {
    const canvas = canvasRef.current;
    const renderer = rendererRef.current;
    const sdfData = sdfDataRef.current;
    if (!canvas || !renderer || !sdfData) return;
    renderSdfTextState(renderer, canvas, {
      sdfData,
      baseHole: baseHoleRef.current,
      hoverHole: hoverHoleRef.current,
      hoverStrength: hoverStrengthRef.current,
      hoverMode: hoverModeRef.current,
      cursorU: cursorUvRef.current[0],
      cursorV: cursorUvRef.current[1],
      cursorRadius: cursorRadiusRef.current,
      gridSize: gridSizeRef.current,
      smoothness: smoothnessRef.current,
      sdfRandomness: sdfRandomnessRef.current,
      ruggedness: ruggednessRef.current,
      roughness: roughnessRef.current,
      colorRgb: colorRgbRef.current,
    });
  };

  const setHoverTarget = (nextHovered: boolean) => {
    if (hoverModeRef.current === 'none') return;
    isHoveredRef.current = nextHovered;
    const targetStrength = nextHovered ? 1 : 0;

    if (prefersReducedMotion()) {
      hoverAnimRef.current = null;
      hoverStrengthRef.current = targetStrength;
      baseHoleRef.current = targetBaseHoleRef.current;
      loadAnimRef.current = null;
      drawCurrent();
      return;
    }

    const startStrength = hoverStrengthRef.current;
    const delta = Math.abs(targetStrength - startStrength);
    if (delta < 0.001) {
      hoverAnimRef.current = null;
      return;
    }

    const baseDuration = hoverModeRef.current === 'cursor' ? (nextHovered ? 260 : 320) : 340;
    hoverAnimRef.current = {
      startStrength,
      targetStrength,
      startTime: performance.now(),
      durationMs: Math.max(110, delta * baseDuration),
    };
    scheduleTickRef.current();
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const renderer = createWebGlRenderer(canvas) ?? createCanvas2dRenderer(canvas);
    rendererRef.current = renderer;
    if (!renderer) return;

    const refreshColor = () => {
      const computed = window.getComputedStyle(canvas).color;
      colorRgbRef.current = resolveCssColorRgb(computed);
    };

    const syncCanvasSize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      const fallbackAspect = sdfDataRef.current?.aspect ?? estimateInitialAspect(textRef.current);
      const cssWidth = rect.width > 0 ? rect.width : 320;
      const cssHeight = rect.height > 0 ? rect.height : cssWidth / fallbackAspect;
      const nextWidth = Math.max(1, Math.round(cssWidth * dpr));
      const nextHeight = Math.max(1, Math.round(cssHeight * dpr));
      if (canvas.width !== nextWidth || canvas.height !== nextHeight) {
        canvas.width = nextWidth;
        canvas.height = nextHeight;
      }
    };

    refreshColor();
    syncCanvasSize();

    const step = (now: number) => {
      rafIdRef.current = null;
      const prevNow = lastStepTimeRef.current ?? now;
      const dtSec = Math.min(0.05, Math.max(0.001, (now - prevNow) / 1000));
      lastStepTimeRef.current = now;

      let needsMore = false;

      const loadAnim = loadAnimRef.current;
      if (loadAnim) {
        const rawT = Math.min(1, Math.max(0, (now - loadAnim.startTime) / loadAnim.durationMs));
        const eased = easeOutLoad(rawT);
        baseHoleRef.current =
          loadAnim.startHole + (loadAnim.targetHole - loadAnim.startHole) * eased;
        if (rawT >= 1) {
          baseHoleRef.current = loadAnim.targetHole;
          loadAnimRef.current = null;
        } else {
          needsMore = true;
        }
      }

      const hoverAnim = hoverAnimRef.current;
      if (hoverAnim) {
        const rawT = Math.min(1, Math.max(0, (now - hoverAnim.startTime) / hoverAnim.durationMs));
        const eased = easeOutHover(rawT);
        hoverStrengthRef.current =
          hoverAnim.startStrength +
          (hoverAnim.targetStrength - hoverAnim.startStrength) * eased;
        if (rawT >= 1) {
          hoverStrengthRef.current = hoverAnim.targetStrength;
          hoverAnimRef.current = null;
        } else {
          needsMore = true;
        }
      }

      if (hoverModeRef.current === 'cursor') {
        const dx = targetCursorUvRef.current[0] - cursorUvRef.current[0];
        const dy = targetCursorUvRef.current[1] - cursorUvRef.current[1];
        if (Math.hypot(dx, dy) > 0.0008) {
          const factor = 1 - Math.exp(-32 * dtSec);
          cursorUvRef.current = [
            cursorUvRef.current[0] + dx * factor,
            cursorUvRef.current[1] + dy * factor,
          ];
          needsMore = true;
        } else {
          cursorUvRef.current = [targetCursorUvRef.current[0], targetCursorUvRef.current[1]];
        }
      }

      if (sdfDataRef.current) {
        renderSdfTextState(renderer, canvas, {
          sdfData: sdfDataRef.current,
          baseHole: baseHoleRef.current,
          hoverHole: hoverHoleRef.current,
          hoverStrength: hoverStrengthRef.current,
          hoverMode: hoverModeRef.current,
          cursorU: cursorUvRef.current[0],
          cursorV: cursorUvRef.current[1],
          cursorRadius: cursorRadiusRef.current,
          gridSize: gridSizeRef.current,
          smoothness: smoothnessRef.current,
          sdfRandomness: sdfRandomnessRef.current,
          ruggedness: ruggednessRef.current,
          roughness: roughnessRef.current,
          colorRgb: colorRgbRef.current,
        });
      }

      if (needsMore) {
        rafIdRef.current = window.requestAnimationFrame(step);
      } else {
        lastStepTimeRef.current = null;
      }
    };

    scheduleTickRef.current = () => {
      if (rafIdRef.current === null) {
        rafIdRef.current = window.requestAnimationFrame(step);
      }
    };

    const reduced = prefersReducedMotion();
    if (!playIntro || reduced) {
      baseHoleRef.current = targetBaseHoleRef.current;
      loadAnimRef.current = null;
      drawCurrent();
    } else {
      baseHoleRef.current = 1;
      const speed = Math.max(0.1, loadSpeedRef.current);
      loadAnimRef.current = {
        startHole: 1,
        targetHole: targetBaseHoleRef.current,
        startTime: performance.now(),
        durationMs: Math.max(120, Math.round(BASE_LOAD_DURATION_MS / speed)),
      };
      scheduleTickRef.current();
    }

    const resizeObserver =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            syncCanvasSize();
            drawCurrent();
          })
        : null;
    resizeObserver?.observe(canvas);

    const themeObserver = new MutationObserver(() => {
      refreshColor();
      drawCurrent();
    });
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme', 'style'],
    });

    return () => {
      if (rafIdRef.current !== null) {
        window.cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
      resizeObserver?.disconnect();
      themeObserver.disconnect();
      if (renderer.kind === 'webgl2') {
        const { gl } = renderer;
        gl.deleteTexture(renderer.texture);
        gl.deleteBuffer(renderer.vbo);
        gl.deleteVertexArray(renderer.vao);
        gl.deleteProgram(renderer.program);
      }
      rendererRef.current = null;
    };
  }, [playIntro]);

  useEffect(() => {
    let cancelled = false;
    loadSitoFont(sitoFontUrl)
      .then((font) => {
        if (cancelled) return;
        const layout = measureAndLayoutSitoText(font, text, {
          weight,
          letterSpacing: effGap,
        });
        const sdfData = getOrBuildSitoTextSdf(layout, effGap);
        sdfDataRef.current = sdfData;
        setAspectRatio(sdfData.aspect);

        const canvas = canvasRef.current;
        if (canvas) {
          const rect = canvas.getBoundingClientRect();
          const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
          const cssWidth = rect.width > 0 ? rect.width : 320;
          const cssHeight = rect.height > 0 ? rect.height : cssWidth / sdfData.aspect;
          const nextWidth = Math.max(1, Math.round(cssWidth * dpr));
          const nextHeight = Math.max(1, Math.round(cssHeight * dpr));
          if (canvas.width !== nextWidth || canvas.height !== nextHeight) {
            canvas.width = nextWidth;
            canvas.height = nextHeight;
          }
        }
        drawCurrent();
      })
      .catch(() => {
        // Ignore font load errors in environments without fetchable assets
      });
    return () => {
      cancelled = true;
    };
  }, [effGap, text, weight]);

  useEffect(() => {
    if (hovered === undefined) return;
    setHoverTarget(hovered);
  }, [hovered]);

  const setHoverTargetRef = useRef(setHoverTarget);
  useEffect(() => {
    setHoverTargetRef.current = setHoverTarget;
  });

  useEffect(() => {
    if (!loadAnimRef.current) {
      baseHoleRef.current = effTargetBaseHole;
    }
    drawCurrent();
  }, [
    effCursorRadius,
    effGridSize,
    effHoverHole,
    effRoughness,
    effRuggedness,
    effSdfRandomness,
    effSmoothness,
    effTargetBaseHole,
  ]);

  const syncCursorProximity = (clientX: number, clientY: number) => {
    if (hovered !== undefined || hoverModeRef.current !== 'cursor') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const u = (clientX - rect.left) / rect.width;
    const v = (clientY - rect.top) / rect.height;
    const aspect = sdfDataRef.current?.aspect ?? rect.width / rect.height;
    const distToBox = computeCursorBoxDistance(u, v, aspect);
    const withinRadius = distToBox < cursorRadiusRef.current;

    if (withinRadius) {
      const shouldSnap = !isHoveredRef.current && hoverStrengthRef.current < 0.01;
      targetCursorUvRef.current = [u, v];
      if (shouldSnap) {
        cursorUvRef.current = [u, v];
      }
      if (!isHoveredRef.current) {
        setHoverTargetRef.current(true);
      } else {
        scheduleTickRef.current();
      }
    } else if (isHoveredRef.current || hoverStrengthRef.current > 0.001) {
      targetCursorUvRef.current = [u, v];
      if (isHoveredRef.current) {
        setHoverTargetRef.current(false);
      } else {
        scheduleTickRef.current();
      }
    }
  };

  const syncCursorProximityRef = useRef(syncCursorProximity);
  useEffect(() => {
    syncCursorProximityRef.current = syncCursorProximity;
  });

  useEffect(() => {
    if (hoverMode !== 'cursor' || hovered !== undefined) return;
    const handleWindowMouseMove = (event: MouseEvent) => {
      syncCursorProximityRef.current(event.clientX, event.clientY);
    };
    const handlePointerAway = () => {
      if (isHoveredRef.current) {
        setHoverTargetRef.current(false);
      }
    };
    window.addEventListener('mousemove', handleWindowMouseMove, { passive: true });
    document.addEventListener('mouseleave', handlePointerAway);
    window.addEventListener('blur', handlePointerAway);
    return () => {
      window.removeEventListener('mousemove', handleWindowMouseMove);
      document.removeEventListener('mouseleave', handlePointerAway);
      window.removeEventListener('blur', handlePointerAway);
    };
  }, [hoverMode, hovered]);

  const handleMouseEnter = (event: React.MouseEvent<HTMLCanvasElement>) => {
    if (hovered !== undefined || hoverModeRef.current === 'none') return;
    if (hoverModeRef.current === 'cursor') {
      syncCursorProximity(event.clientX, event.clientY);
      return;
    }
    setHoverTarget(true);
  };

  const handleMouseMove = (event: React.MouseEvent<HTMLCanvasElement>) => {
    if (hovered !== undefined || hoverModeRef.current !== 'cursor') return;
    syncCursorProximity(event.clientX, event.clientY);
  };

  const handleMouseLeave = () => {
    if (hovered !== undefined || hoverModeRef.current !== 'uniform') return;
    setHoverTarget(false);
  };

  return (
    <canvas
      ref={canvasRef}
      role="img"
      aria-label={ariaLabel ?? text}
      onMouseEnter={handleMouseEnter}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      style={{ aspectRatio: String(aspectRatio), ...style }}
      className={`sito-logo-morph ${className}`.trim()}
    />
  );
});
