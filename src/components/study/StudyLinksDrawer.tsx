import { memo, useMemo, useState } from 'react';
import { getStudyMaterialById } from '../../data/studyMaterials.ts';
import type { StudyMaterialLink } from '../../types.ts';
import { formatStudyPageRange, sortStudyLinks } from '../../utils/studyMaterialsUtils.ts';
import { ArrowUpRightIcon, ChevronDownIcon, LearnIcon } from '../common/Icons.tsx';
import type { PdfReaderRequest } from './PdfViewerDialog.tsx';

interface StudyLinksDrawerProps {
  questionId: string;
  links: readonly StudyMaterialLink[];
  onOpenReader: (request: PdfReaderRequest) => void;
  variant?: 'card' | 'review';
}

export const StudyLinksDrawer = memo(function StudyLinksDrawer({
  questionId,
  links,
  onOpenReader,
  variant = 'card',
}: StudyLinksDrawerProps) {
  const [expandedForKey, setExpandedForKey] = useState<string | null>(null);
  const isOpen = expandedForKey === questionId;
  const sortedLinks = useMemo(() => sortStudyLinks(links), [links]);

  if (sortedLinks.length === 0) return null;

  return (
    <div
      className={`study-links-section ${
        variant === 'review' ? 'study-links-section-review' : ''
      }`.trim()}
    >
      <button
        type="button"
        onClick={() => setExpandedForKey((prev) => (prev === questionId ? null : questionId))}
        aria-expanded={isOpen}
        className="study-links-trigger"
      >
        <LearnIcon className="h-3.5 w-3.5 shrink-0" />
        <span>Study links</span>
        <span className="study-links-count">{sortedLinks.length}</span>
        <span
          className={`study-links-chevron ${isOpen ? 'study-links-chevron-open' : ''}`.trim()}
          aria-hidden="true"
        >
          <ChevronDownIcon className="h-3.5 w-3.5" />
        </span>
      </button>

      <div
        className={`study-links-drawer ${isOpen ? 'study-links-drawer-open' : ''}`.trim()}
        inert={!isOpen}
        aria-hidden={!isOpen}
      >
        <div className="study-links-drawer-inner">
          <div className="study-links-list" role="list" aria-label={`Study references for ${questionId}`}>
            {sortedLinks.map((link, idx) => {
              const material = getStudyMaterialById(link.materialId);
              if (!material) return null;
              const pageRange = formatStudyPageRange(
                link.pdfPageStart,
                link.pdfPageEnd,
                link.printedPageStart,
                link.printedPageEnd,
                link.spreadSide,
              );

              return (
                <article
                  key={`${link.materialId}-${link.pdfPageStart}-${idx}`}
                  role="listitem"
                  className={`study-link-card ${
                    link.role === 'primary' ? 'study-link-card-primary' : ''
                  }`.trim()}
                >
                  <div className="study-link-card-header">
                    <div className="study-link-meta">
                      <div className="study-link-title-row">
                        <span
                          className={`study-link-role ${
                            link.role === 'primary' ? 'study-link-role-primary' : ''
                          }`.trim()}
                        >
                          {link.role}
                        </span>
                        <span className="study-link-book">{material.shortTitle}</span>
                      </div>
                      <span className="study-link-pages">
                        {pageRange.primary}
                        {pageRange.secondary ? ` · ${pageRange.secondary}` : ''}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        onOpenReader({
                          materialId: link.materialId,
                          pdfPageStart: link.pdfPageStart,
                          pdfPageEnd: link.pdfPageEnd,
                          questionLabel: questionId,
                          links: sortedLinks,
                          activeLinkIndex: idx,
                        })
                      }
                      className="study-link-open-btn"
                    >
                      <span>Open</span>
                      <ArrowUpRightIcon className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="study-link-section-name" lang="sk">
                    {link.section}
                  </div>

                  <div className="study-link-anchors" lang="sk">
                    <span className="study-link-anchor-label">Start</span>
                    <span className="study-link-anchor-text">“{link.startAnchor}”</span>
                    <span className="study-link-anchor-label">End</span>
                    <span className="study-link-anchor-text">“{link.endAnchor}”</span>
                  </div>

                  {link.note && <p className="study-link-note">{link.note}</p>}
                </article>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
});
