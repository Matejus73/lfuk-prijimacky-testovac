import { memo, useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { getStudyMaterialById } from '../../data/studyMaterials.ts';
import type { StudyMaterial, StudyMaterialLink } from '../../types.ts';
import {
  formatStudyPageRange,
  getDriveStudyUrl,
  getLocalStudyPdfUrl,
} from '../../utils/studyMaterialsUtils.ts';
import { ArrowUpRightIcon, CloseIcon, LearnIcon } from '../common/Icons.tsx';

export interface PdfReaderRequest {
  materialId: string;
  pdfPageStart: number;
  pdfPageEnd?: number;
  questionLabel?: string;
  links?: StudyMaterialLink[];
  activeLinkIndex?: number;
}

interface PdfViewerDialogProps {
  request: PdfReaderRequest | null;
  availableIds: Set<string> | null;
  onClose: () => void;
  onSelectRequest: (next: PdfReaderRequest) => void;
}

export const PdfViewerDialog = memo(function PdfViewerDialog({
  request,
  availableIds,
  onClose,
  onSelectRequest,
}: PdfViewerDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const requestKey = request
    ? `${request.materialId}:${request.pdfPageStart}:${request.activeLinkIndex ?? 0}`
    : '';
  const [pageState, setPageState] = useState<{ key: string; page: number; input: string }>({
    key: '',
    page: 1,
    input: '1',
  });

  const material: StudyMaterial | undefined = request
    ? getStudyMaterialById(request.materialId)
    : undefined;

  const defaultPage =
    request && material
      ? Math.min(Math.max(1, request.pdfPageStart), Math.max(1, material.pages))
      : 1;
  const currentPage = pageState.key === requestKey ? pageState.page : defaultPage;
  const pageInput = pageState.key === requestKey ? pageState.input : String(defaultPage);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (request && material) {
      if (!dialog.open) {
        dialog.showModal();
        closeBtnRef.current?.focus();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [material, request]);

  // Progressive light-dismiss fallback when closedby="any" is unavailable (e.g. Safari)
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || 'closedBy' in HTMLDialogElement.prototype) return;

    const isOutside = (event: PointerEvent) => {
      const rect = dialog.getBoundingClientRect();
      return (
        event.clientX < rect.left ||
        event.clientX > rect.right ||
        event.clientY < rect.top ||
        event.clientY > rect.bottom
      );
    };

    let pressedOutside = false;
    const onPointerDown = (event: PointerEvent) => {
      pressedOutside = isOutside(event);
    };
    const onPointerUp = (event: PointerEvent) => {
      if (pressedOutside && isOutside(event) && dialog.open) {
        dialog.close();
      }
      pressedOutside = false;
    };

    dialog.addEventListener('pointerdown', onPointerDown);
    dialog.addEventListener('pointerup', onPointerUp);
    return () => {
      dialog.removeEventListener('pointerdown', onPointerDown);
      dialog.removeEventListener('pointerup', onPointerUp);
    };
  }, []);

  const handleCloseEvent = () => {
    const dialog = dialogRef.current;
    if (dialog) {
      dialog.returnValue = '';
    }
    setPageState({ key: '', page: 1, input: '1' });
    if (request) {
      onClose();
    }
  };

  const commitPageInput = () => {
    if (!material) return;
    const parsed = Number.parseInt(pageInput, 10);
    if (!Number.isFinite(parsed)) {
      setPageState({ key: requestKey, page: currentPage, input: String(currentPage) });
      return;
    }
    const clamped = Math.min(Math.max(1, parsed), Math.max(1, material.pages));
    setPageState({ key: requestKey, page: clamped, input: String(clamped) });
  };

  const handleJumpPage = (event: FormEvent) => {
    event.preventDefault();
    commitPageInput();
  };

  const isLocalAvailable =
    material !== undefined &&
    availableIds !== null &&
    availableIds.has(material.id);

  const links = request?.links ?? [];
  const activeLinkIndex = request?.activeLinkIndex ?? 0;
  const activeLink = links[activeLinkIndex];
  const hasSidebar = links.length > 0 || (material?.toc.length ?? 0) > 0;
  const pdfUrl = material ? getLocalStudyPdfUrl(material.id, currentPage) : '';
  const driveUrl = material ? getDriveStudyUrl(material.driveId) : '';

  const subtitleText = activeLink
    ? `${activeLink.section} · ${
        formatStudyPageRange(
          activeLink.pdfPageStart,
          activeLink.pdfPageEnd,
          activeLink.printedPageStart,
          activeLink.printedPageEnd,
          activeLink.spreadSide,
        ).primary
      }`
    : material
      ? `${material.subject} · ${material.groupLabel} · ${material.pages} PDF pages`
      : '';

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: 'any' } as Record<string, string>)}
      aria-labelledby={titleId}
      onClose={handleCloseEvent}
      className="study-reader-dialog"
    >
      {material && request && (
        <>
          <header className="study-reader-header">
            <div className="study-reader-heading-group">
              <h1 id={titleId} className="study-reader-title">
                {request.questionLabel ? `${request.questionLabel} · ` : ''}
                {material.title}
              </h1>
              <p className="study-reader-subtitle" lang="sk">
                {subtitleText}
              </p>
            </div>

            <div className="study-reader-controls">
              {isLocalAvailable && (
                <form onSubmit={handleJumpPage} className="study-reader-page-form">
                  <label htmlFor={`${titleId}-page`}>PDF p.</label>
                  <input
                    id={`${titleId}-page`}
                    type="number"
                    min={1}
                    max={Math.max(1, material.pages)}
                    value={pageInput}
                    onChange={(event) =>
                      setPageState({
                        key: requestKey,
                        page: currentPage,
                        input: event.target.value,
                      })
                    }
                    onBlur={commitPageInput}
                    className="study-reader-page-input"
                  />
                  <span>/ {material.pages}</span>
                  <button type="submit" className="study-reader-action-link">
                    Go
                  </button>
                </form>
              )}

              {isLocalAvailable && (
                <a
                  href={pdfUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="study-reader-action-link"
                >
                  <span>New tab</span>
                  <ArrowUpRightIcon className="h-3.5 w-3.5" />
                </a>
              )}

              <a
                href={driveUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="study-reader-action-link"
              >
                <span>Drive</span>
                <ArrowUpRightIcon className="h-3.5 w-3.5" />
              </a>

              <form method="dialog">
                <button
                  ref={closeBtnRef}
                  type="submit"
                  aria-label="Close study reader"
                  className="study-reader-close-btn"
                >
                  <CloseIcon className="h-4 w-4" strokeWidth={2.5} />
                </button>
              </form>
            </div>
          </header>

          <div
            className={`study-reader-body ${
              hasSidebar ? '' : 'study-reader-body-no-side'
            }`.trim()}
          >
            {hasSidebar && (
              <aside className="study-reader-sidebar" aria-label="Study references and contents">
                {links.length > 0 ? (
                  <>
                    <h2 className="study-reader-side-heading">
                      Linked passages ({links.length})
                    </h2>
                    {links.map((link, idx) => {
                      const linkMat = getStudyMaterialById(link.materialId);
                      if (!linkMat) return null;
                      const range = formatStudyPageRange(
                        link.pdfPageStart,
                        link.pdfPageEnd,
                        link.printedPageStart,
                        link.printedPageEnd,
                        link.spreadSide,
                      );
                      const isActive = idx === activeLinkIndex;
                      return (
                        <button
                          key={`${link.materialId}-${link.pdfPageStart}-${idx}`}
                          type="button"
                          onClick={() => {
                            setPageState({
                              key: `${link.materialId}:${link.pdfPageStart}:${idx}`,
                              page: link.pdfPageStart,
                              input: String(link.pdfPageStart),
                            });
                            onSelectRequest({
                              ...request,
                              materialId: link.materialId,
                              pdfPageStart: link.pdfPageStart,
                              pdfPageEnd: link.pdfPageEnd,
                              activeLinkIndex: idx,
                            });
                          }}
                          className={`study-reader-ref-card ${
                            isActive ? 'study-reader-ref-card-active' : ''
                          }`.trim()}
                        >
                          <div className="study-link-title-row">
                            <span
                              className={`study-link-role ${
                                link.role === 'primary' ? 'study-link-role-primary' : ''
                              }`.trim()}
                            >
                              {link.role}
                            </span>
                            <span className="study-link-book">{linkMat.shortTitle}</span>
                          </div>
                          <div className="study-link-pages">
                            {range.primary}
                            {range.secondary ? ` · ${range.secondary}` : ''}
                          </div>
                          <div className="study-link-section-name" lang="sk">
                            {link.section}
                          </div>
                          <div className="study-link-anchors w-full" lang="sk">
                            <span className="study-link-anchor-label">Start</span>
                            <span className="study-link-anchor-text">“{link.startAnchor}”</span>
                            <span className="study-link-anchor-label">End</span>
                            <span className="study-link-anchor-text">“{link.endAnchor}”</span>
                          </div>
                          {link.note && (
                            <p className="study-link-note">{link.note}</p>
                          )}
                        </button>
                      );
                    })}
                  </>
                ) : (
                  <>
                    <h2 className="study-reader-side-heading">Table of contents</h2>
                    {(() => {
                      let bestIdx = -1;
                      let bestSpan = Number.POSITIVE_INFINITY;
                      for (let i = 0; i < material.toc.length; i += 1) {
                        const e = material.toc[i];
                        const end = e.pdfPageEnd ?? e.pdfPageStart;
                        if (currentPage >= e.pdfPageStart && currentPage <= end) {
                          const span = end - e.pdfPageStart;
                          if (span <= bestSpan) {
                            bestSpan = span;
                            bestIdx = i;
                          }
                        }
                      }
                      return material.toc.map((entry, idx) => {
                        const isCurrentChapter = idx === bestIdx;
                        return (
                          <button
                            key={`${entry.section}-${entry.pdfPageStart}-${idx}`}
                            type="button"
                            onClick={() => {
                              setPageState({
                                key: requestKey,
                                page: entry.pdfPageStart,
                                input: String(entry.pdfPageStart),
                              });
                            }}
                            className={`study-reader-toc-btn ${
                              isCurrentChapter ? 'study-reader-toc-btn-active' : ''
                            }`.trim()}
                          >
                            <span className="study-reader-toc-title" lang="sk">
                              {entry.section ? `${entry.section} ` : ''}
                              {entry.title}
                            </span>
                            <span className="study-reader-toc-page">
                              {entry.printedPageStart !== undefined
                                ? `p. ${entry.printedPageStart}`
                                : `PDF ${entry.pdfPageStart}`}
                            </span>
                          </button>
                        );
                      });
                    })()}
                  </>
                )}
              </aside>
            )}

            <div className="study-reader-frame-wrap">
              {isLocalAvailable ? (
                <iframe
                  key={`${material.id}:${currentPage}`}
                  src={pdfUrl}
                  title={`${material.title} (page ${currentPage})`}
                  className="study-reader-iframe"
                />
              ) : (
                <div className="study-reader-unavailable">
                  <LearnIcon className="h-8 w-8 text-blue-600" />
                  <h2>Local PDF not available on this host</h2>
                  <p>
                    The downloaded textbooks stay outside git in <code>study-materials/</code>.
                    You can still open <strong>{material.title}</strong> directly on Google Drive
                    and jump to{' '}
                    <strong>
                      {activeLink
                        ? formatStudyPageRange(
                            activeLink.pdfPageStart,
                            activeLink.pdfPageEnd,
                            activeLink.printedPageStart,
                            activeLink.printedPageEnd,
                            activeLink.spreadSide,
                          ).primary
                        : `PDF p. ${currentPage}`}
                    </strong>
                    .
                  </p>
                  <a
                    href={driveUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="library-open-btn"
                  >
                    <span>Open in Google Drive</span>
                    <ArrowUpRightIcon className="h-4 w-4" />
                  </a>
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </dialog>
  );
});
