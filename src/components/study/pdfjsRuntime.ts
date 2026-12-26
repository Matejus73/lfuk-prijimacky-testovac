import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist';
import type { StudyCropBox } from '../../types.ts';
import { getLocalStudyPdfUrl } from '../../utils/studyMaterialsUtils.ts';

type PdfJsModule = typeof import('pdfjs-dist');

const MAX_CACHED_PDF_DOCS = 5;

interface CachedPdfEntry {
  promise: Promise<PDFDocumentProxy>;
  destroy: () => void;
}

let pdfjsPromise: Promise<PdfJsModule> | null = null;
const pdfDocCache = new Map<string, CachedPdfEntry>();
const activePdfRenders = new Map<string, number>();

const getPdfJs = async (): Promise<PdfJsModule> => {
  if (!pdfjsPromise) {
    pdfjsPromise = import('pdfjs-dist').then((mod) => {
      if (typeof window !== 'undefined' && !mod.GlobalWorkerOptions.workerSrc) {
        mod.GlobalWorkerOptions.workerSrc = new URL(
          'pdfjs-dist/build/pdf.worker.min.mjs',
          import.meta.url,
        ).toString();
      }
      return mod;
    });
  }
  return pdfjsPromise;
};

const evictIdlePdfDocs = (keepMaterialId?: string): void => {
  if (pdfDocCache.size <= MAX_CACHED_PDF_DOCS) return;
  for (const [id, entry] of pdfDocCache.entries()) {
    if (pdfDocCache.size <= MAX_CACHED_PDF_DOCS) break;
    if (id === keepMaterialId) continue;
    if ((activePdfRenders.get(id) ?? 0) > 0) continue;
    pdfDocCache.delete(id);
    entry.destroy();
  }
};

export const loadPdfDocument = async (materialId: string): Promise<PDFDocumentProxy> => {
  const existing = pdfDocCache.get(materialId);
  if (existing) {
    pdfDocCache.delete(materialId);
    pdfDocCache.set(materialId, existing);
    return existing.promise;
  }

  let destroyFn: (() => void) | null = null;
  let evictedBeforeInit = false;

  const promise = getPdfJs()
    .then(async (pdfjs) => {
      const url = getLocalStudyPdfUrl(materialId);
      const loadingTask = pdfjs.getDocument({
        url,
        disableAutoFetch: true,
        disableStream: false,
      });
      destroyFn = () => {
        void loadingTask.destroy().catch(() => {
          // Ignore cleanup errors for evicted/failed documents
        });
      };
      if (evictedBeforeInit) {
        destroyFn();
        throw new Error(`PDF document ${materialId} evicted before initialization`);
      }
      return loadingTask.promise;
    })
    .catch((err) => {
      const current = pdfDocCache.get(materialId);
      if (current?.promise === promise) {
        pdfDocCache.delete(materialId);
      }
      throw err;
    });

  pdfDocCache.set(materialId, {
    promise,
    destroy: () => {
      evictedBeforeInit = true;
      destroyFn?.();
    },
  });
  evictIdlePdfDocs(materialId);
  return promise;
};

export interface RenderPdfRegionOptions {
  materialId: string;
  pageNumber: number;
  canvas: HTMLCanvasElement;
  cropBox?: Omit<StudyCropBox, 'page'>;
  passageOutlineBox?: Omit<StudyCropBox, 'page'>;
  highlightBoxes?: ReadonlyArray<Omit<StudyCropBox, 'page'>>;
  targetWidthPx: number;
  maxScale?: number;
  signal?: AbortSignal;
}

export const renderPdfRegionToCanvas = async ({
  materialId,
  pageNumber,
  canvas,
  cropBox,
  passageOutlineBox,
  highlightBoxes,
  targetWidthPx,
  maxScale = 2.4,
  signal,
}: RenderPdfRegionOptions): Promise<{ width: number; height: number } | null> => {
  activePdfRenders.set(materialId, (activePdfRenders.get(materialId) ?? 0) + 1);
  try {
    const doc = await loadPdfDocument(materialId);
    if (signal?.aborted) return null;

    const safePage = Math.min(Math.max(1, Math.floor(pageNumber)), doc.numPages);
    const page = await doc.getPage(safePage);
    if (signal?.aborted) return null;

    const baseViewport = page.getViewport({ scale: 1 });
    const region = cropBox ?? { x: 0, y: 0, w: 1, h: 1 };
    const rx = Math.max(0, Math.min(1, region.x));
    const ry = Math.max(0, Math.min(1, region.y));
    const rw = Math.max(0.02, Math.min(1 - rx, region.w));
    const rh = Math.max(0.02, Math.min(1 - ry, region.h));

    const dpr = typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1;
    const regionWidthPt = baseViewport.width * rw;
    const cssWidth = Math.max(120, Math.round(targetWidthPx));
    const renderScale = Math.min(maxScale, (cssWidth / regionWidthPt) * dpr);
    const viewport = page.getViewport({ scale: renderScale });

    const cropX = rx * viewport.width;
    const cropY = ry * viewport.height;
    const cropW = Math.max(1, Math.round(rw * viewport.width));
    const cropH = Math.max(1, Math.round(rh * viewport.height));

    canvas.width = cropW;
    canvas.height = cropH;
    canvas.style.width = `${cssWidth}px`;
    canvas.style.height = `${Math.max(1, Math.round((cssWidth * cropH) / cropW))}px`;

    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.save();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, cropW, cropH);

    let renderTask: RenderTask | null = null;
    const handleAbort = () => {
      try {
        renderTask?.cancel();
      } catch {
        // Ignore cancellation race
      }
    };
    signal?.addEventListener('abort', handleAbort, { once: true });

    try {
      renderTask = page.render({
        canvas,
        canvasContext: ctx,
        viewport,
        transform: [1, 0, 0, 1, -cropX, -cropY],
      });
      await renderTask.promise;
    } catch (err) {
      ctx.restore();
      signal?.removeEventListener('abort', handleAbort);
      if (
        signal?.aborted ||
        (err && typeof err === 'object' && 'name' in err && err.name === 'RenderingCancelledException')
      ) {
        return null;
      }
      throw err;
    } finally {
      signal?.removeEventListener('abort', handleAbort);
    }

    // Draw optional soft rounded orange outline around the linked passage on full-page views
    if (passageOutlineBox) {
      const px = passageOutlineBox.x * viewport.width - cropX;
      const py = passageOutlineBox.y * viewport.height - cropY;
      const pw = passageOutlineBox.w * viewport.width;
      const ph = passageOutlineBox.h * viewport.height;
      const r = Math.min(8 * dpr, pw * 0.25, ph * 0.25);
      ctx.beginPath();
      if (typeof ctx.roundRect === 'function') {
        ctx.roundRect(px, py, pw, ph, r);
      } else {
        ctx.rect(px, py, pw, ph);
      }
      ctx.fillStyle = 'rgba(249, 115, 22, 0.12)';
      ctx.strokeStyle = 'rgba(234, 88, 12, 0.56)';
      ctx.lineWidth = Math.max(1.25, dpr * 1.2);
      ctx.fill();
      ctx.stroke();
    }

    // Draw soft rounded orange-amber pill highlights around searched/glossary words
    if (highlightBoxes && highlightBoxes.length > 0) {
      ctx.fillStyle = 'rgba(251, 146, 60, 0.34)';
      for (const hb of highlightBoxes) {
        const padX = Math.max(2 * dpr, hb.h * viewport.height * 0.22);
        const padY = Math.max(1 * dpr, hb.h * viewport.height * 0.08);
        const hx = hb.x * viewport.width - cropX - padX;
        const hy = hb.y * viewport.height - cropY - padY;
        const hw = hb.w * viewport.width + padX * 2;
        const hh = hb.h * viewport.height + padY * 2;
        const r = hh * 0.5;
        ctx.beginPath();
        if (typeof ctx.roundRect === 'function') {
          ctx.roundRect(hx, hy, hw, hh, r);
        } else {
          ctx.rect(hx, hy, hw, hh);
        }
        ctx.fill();
      }
    }

    ctx.restore();
    return { width: cropW, height: cropH };
  } finally {
    const remaining = (activePdfRenders.get(materialId) ?? 1) - 1;
    if (remaining <= 0) {
      activePdfRenders.delete(materialId);
      evictIdlePdfDocs();
    } else {
      activePdfRenders.set(materialId, remaining);
    }
  }
};
