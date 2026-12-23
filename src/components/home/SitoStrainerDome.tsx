import { memo, useEffect, useRef, useSyncExternalStore } from 'react';
import sitoStrainerDomeUrl from '../../assets/collage/sito-strainer-dome.webp';
import {
  getAppliedPhotoEffects,
  subscribeDebugSettingsApplied,
} from '../../utils/debugSettingsCore.ts';
import { applyPhotoPixelEffects } from '../../utils/photoEffects.ts';

const SIEVE_BOWL_HEIGHT = 0.85;

const OUT_W = 977;
const OUT_H = 715;
const THETA = 0.462897;
const U_MIN = 118;
const DOME_W = 656;
const DOME_H = 228;
const DV_MIN = -4.0;
const UV_H = 368;
const V_TOP_REF = 211.69;
const U_A = 176.14;
const U_B = 713.22;
const V0_STEP = 20;
const V0_SAMPLES = [
  -150.29, -115.15, -95.4, -82.91, -71.46, -62.61, -54.55, -47.72, -42.28, -37.07, -33.78, -30.69,
  -28.35, -27.03, -25.75, -25.8, -26.45, -27.18, -29.53, -32.23, -35.03, -39.69, -44.74, -49.81,
  -56.75, -64.62, -72.5, -81.73, -92.09, -102.54, -114.45, -125.4, -130.68, -132.09,
];

function sampleV0(iu: number): number {
  const scaled = iu / V0_STEP;
  const idx = Math.min(V0_SAMPLES.length - 2, Math.max(0, Math.floor(scaled)));
  const frac = scaled - idx;
  return V0_SAMPLES[idx] + (V0_SAMPLES[idx + 1] - V0_SAMPLES[idx]) * frac;
}

interface SitoStrainerDomeProps {
  className?: string;
}

export const SitoStrainerDome = memo(function SitoStrainerDome({ className }: SitoStrainerDomeProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const photoEffects = useSyncExternalStore(
    subscribeDebugSettingsApplied,
    getAppliedPhotoEffects,
    getAppliedPhotoEffects,
  );
  const imgRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    const outCanvas = canvasRef.current;
    if (!outCanvas) return;
    const outCtx = outCanvas.getContext('2d');
    if (!outCtx) return;

    let disposed = false;
    let hasDrawnOnce = false;

    const draw = () => {
      const domeImg = imgRef.current;
      if (disposed || !domeImg || !domeImg.complete || domeImg.naturalWidth === 0) return;
      hasDrawnOnce = true;

      const uvCanvas = document.createElement('canvas');
      uvCanvas.width = DOME_W;
      uvCanvas.height = UV_H;
      const uvCtx = uvCanvas.getContext('2d');
      if (!uvCtx) return;

      const bowlHeight = SIEVE_BOWL_HEIGHT;
      uvCtx.clearRect(0, 0, DOME_W, UV_H);
      uvCtx.imageSmoothingEnabled = true;
      uvCtx.imageSmoothingQuality = 'high';

      for (let iu = 0; iu < DOME_W; iu += 1) {
        const uVal = U_MIN + iu;
        const t = Math.min(1, Math.max(0, (uVal - U_A) / (U_B - U_A)));
        const wCos = 0.5 * (1 - Math.cos(Math.PI * t));
        const sEff = Math.max(0.2, 1 - (1 - bowlHeight) * (0.78 + 0.38 * wCos));
        const dstH = DOME_H * sEff;
        const v0 = sampleV0(iu);
        const vBot = v0 + DV_MIN * Math.min(1, sEff);
        const yBot = V_TOP_REF - vBot;
        const yTop = yBot - dstH;
        uvCtx.drawImage(domeImg, iu, 0, 1, DOME_H, iu, yTop, 1, dstH);
      }

      if (
        photoEffects.targets.logoSifter &&
        (photoEffects.grayscale > 0.005 ||
          photoEffects.celShade > 0.005 ||
          photoEffects.comic > 0.005 ||
          photoEffects.print > 0.005)
      ) {
        const srcImgData = uvCtx.getImageData(0, 0, DOME_W, UV_H);
        const dstImgData = uvCtx.createImageData(DOME_W, UV_H);
        const rect = outCanvas.getBoundingClientRect();
        const dotScale = rect.width > 16 ? OUT_W / rect.width : 3;
        applyPhotoPixelEffects(srcImgData.data, dstImgData.data, DOME_W, UV_H, {
          grayscale: photoEffects.grayscale,
          celShade: photoEffects.celShade,
          comic: photoEffects.comic,
          print: photoEffects.print,
          printSize: photoEffects.printSize,
          dotScale,
        });
        uvCtx.putImageData(dstImgData, 0, 0);
      }

      const cosT = Math.cos(THETA);
      const sinT = Math.sin(THETA);
      outCtx.setTransform(1, 0, 0, 1, 0, 0);
      outCtx.clearRect(0, 0, OUT_W, OUT_H);
      outCtx.save();
      outCtx.setTransform(
        cosT,
        sinT,
        -sinT,
        cosT,
        U_MIN * cosT + V_TOP_REF * sinT,
        U_MIN * sinT - V_TOP_REF * cosT,
      );
      outCtx.imageSmoothingEnabled = true;
      outCtx.imageSmoothingQuality = 'high';
      outCtx.drawImage(uvCanvas, 0, 0);
      outCtx.restore();

      uvCanvas.width = 0;
      uvCanvas.height = 0;
    };

    let domeImg = imgRef.current;
    if (!domeImg) {
      domeImg = new Image();
      domeImg.decoding = 'async';
      imgRef.current = domeImg;
      domeImg.onload = () => {
        if (!hasDrawnOnce) draw();
      };
      domeImg.src = sitoStrainerDomeUrl;
      if (domeImg.complete && domeImg.naturalWidth > 0) {
        draw();
      }
    } else if (domeImg.complete && domeImg.naturalWidth > 0) {
      draw();
    } else {
      domeImg.onload = () => {
        if (!hasDrawnOnce) draw();
      };
    }

    return () => {
      disposed = true;
      if (imgRef.current) {
        imgRef.current.onload = null;
      }
    };
  }, [photoEffects]);

  return (
    <canvas
      ref={canvasRef}
      width={OUT_W}
      height={OUT_H}
      className={className}
      aria-hidden="true"
    />
  );
});
