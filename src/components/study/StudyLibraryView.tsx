import { memo, useMemo, useState } from 'react';
import { STUDY_MATERIALS } from '../../data/studyMaterials.ts';
import type { StudyMaterialCategory, Subject } from '../../types.ts';
import {
  STUDY_CATEGORY_BADGE_LABELS,
  STUDY_CATEGORY_LABELS,
  filterStudyMaterials,
  formatStudyFileSize,
  getDriveStudyUrl,
} from '../../utils/studyMaterialsUtils.ts';
import {
  ArrowUpRightIcon,
  ChevronDownIcon,
  LearnIcon,
  SearchIcon,
} from '../common/Icons.tsx';
import type { PdfReaderRequest } from './PdfViewerDialog.tsx';

interface StudyLibraryViewProps {
  availableIds: Set<string> | null;
  onOpenReader: (request: PdfReaderRequest) => void;
}

const SUBJECT_TABS: Array<{ value: Subject | 'all'; label: string }> = [
  { value: 'all', label: 'All subjects' },
  { value: 'Biology', label: 'Biology' },
  { value: 'Chemistry', label: 'Chemistry' },
];

const CATEGORY_TABS: Array<{ value: StudyMaterialCategory | 'all'; label: string }> = [
  { value: 'all', label: 'All types' },
  { value: 'textbook', label: STUDY_CATEGORY_LABELS.textbook },
  { value: 'supplement', label: STUDY_CATEGORY_LABELS.supplement },
  { value: 'notes', label: STUDY_CATEGORY_LABELS.notes },
  { value: 'textbook-legacy', label: STUDY_CATEGORY_LABELS['textbook-legacy'] },
  { value: 'map', label: STUDY_CATEGORY_LABELS.map },
  { value: 'exercises', label: STUDY_CATEGORY_LABELS.exercises },
  { value: 'questions', label: STUDY_CATEGORY_LABELS.questions },
];

export const StudyLibraryView = memo(function StudyLibraryView({
  availableIds,
  onOpenReader,
}: StudyLibraryViewProps) {
  const [subjectFilter, setSubjectFilter] = useState<Subject | 'all'>('all');
  const [categoryFilter, setCategoryFilter] = useState<StudyMaterialCategory | 'all'>('textbook');
  const [searchQuery, setSearchQuery] = useState('');

  const effectiveMaterials = useMemo(
    () =>
      filterStudyMaterials(STUDY_MATERIALS, {
        subject: subjectFilter,
        category: categoryFilter,
        query: searchQuery,
      }),
    [categoryFilter, searchQuery, subjectFilter],
  );

  const textbookCount = useMemo(
    () =>
      STUDY_MATERIALS.filter(
        (m) => m.category === 'textbook' || m.category === 'supplement' || m.category === 'textbook-legacy',
      ).length,
    [],
  );
  const rpCount = STUDY_MATERIALS.length - textbookCount;
  const localCount = availableIds ? availableIds.size : 0;

  return (
    <div className="library-view view-fade-enter">
      <div className="library-container">
        <header className="library-header">
          <div className="library-header-text">
            <div className="library-eyebrow">
              <LearnIcon className="h-4 w-4 shrink-0" />
              <span>Bio + Chem Maturita Library</span>
            </div>
            <h1 className="library-title">Study Materials</h1>
            <p className="library-subtitle">
              Browse the full Slovak gymnázium textbooks, maturita summaries, RP notes, and exercises. Every question in Practice, Revision, and Test Review links directly to the exact book pages and sections.
            </p>
          </div>
          <div className="library-summary-pills">
            <span className="library-summary-badge library-summary-badge-highlight">
              {textbookCount} Books
            </span>
            <span className="library-summary-badge">{rpCount} RP Sheets</span>
            <span className="library-summary-badge">
              {localCount} / {STUDY_MATERIALS.length} Local
            </span>
          </div>
        </header>

        <section className="library-toolbar" aria-label="Filter study materials">
          <div className="library-toolbar-row">
            <div className="library-tablist" role="group" aria-label="Subject filter">
              {SUBJECT_TABS.map((tab) => (
                <button
                  key={tab.value}
                  type="button"
                  aria-pressed={subjectFilter === tab.value}
                  onClick={() => setSubjectFilter(tab.value)}
                  className="library-tab"
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="library-search-wrap">
              <SearchIcon className="library-search-icon h-4 w-4" />
              <input
                type="search"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Search books, chapters, topics..."
                aria-label="Search study materials"
                className="library-search-input"
              />
            </div>
          </div>

          <div className="library-tablist" role="group" aria-label="Material type filter">
            {CATEGORY_TABS.map((tab) => (
              <button
                key={tab.value}
                type="button"
                aria-pressed={categoryFilter === tab.value}
                onClick={() => setCategoryFilter(tab.value)}
                className="library-tab"
              >
                {tab.label}
              </button>
            ))}
          </div>
        </section>

        {effectiveMaterials.length === 0 ? (
          <div className="library-empty">
            No study materials match your current filter. Try switching to “All types” or clearing the search.
          </div>
        ) : (
          <div className="library-grid" role="list">
            {effectiveMaterials.map((item) => {
              const isLocal = availableIds !== null && availableIds.has(item.id);
              return (
                <article key={item.id} role="listitem" className="library-card">
                  <div className="library-card-top">
                    <div className="library-card-badges">
                      <span
                        className={`library-badge ${
                          item.subject === 'Biology'
                            ? 'library-badge-bio'
                            : 'library-badge-chem'
                        }`.trim()}
                      >
                        {item.subject}
                      </span>
                      <span className="library-badge">
                        {STUDY_CATEGORY_BADGE_LABELS[item.category]}
                      </span>
                    </div>
                    {isLocal && (
                      <span className="library-badge library-badge-local">Local PDF</span>
                    )}
                  </div>

                  <div>
                    <h2 className="library-card-title" lang="sk">
                      {item.title}
                    </h2>
                    <p className="library-card-meta">
                      {item.groupLabel} · {item.pages} {item.isSpread ? 'spreads' : 'pages'} ·{' '}
                      {formatStudyFileSize(item.sizeBytes)}
                    </p>
                  </div>

                  {item.toc.length > 0 && (
                    <details className="library-toc-details">
                      <summary className="library-toc-summary">
                        <span className="library-toc-chevron" aria-hidden="true">
                          <ChevronDownIcon className="h-3.5 w-3.5" />
                        </span>
                        <span>Contents ({item.toc.length} chapters)</span>
                      </summary>
                      <div className="library-toc-list">
                        {item.toc.map((entry, idx) => (
                          <button
                            key={`${entry.section}-${entry.pdfPageStart}-${idx}`}
                            type="button"
                            onClick={() =>
                              onOpenReader({
                                materialId: item.id,
                                pdfPageStart: entry.pdfPageStart,
                                pdfPageEnd: entry.pdfPageEnd,
                              })
                            }
                            className="library-toc-row"
                          >
                            <span lang="sk">
                              {entry.section ? `${entry.section} ` : ''}
                              {entry.title}
                            </span>
                            <span className="study-reader-toc-page">
                              {entry.printedPageStart !== undefined
                                ? `p. ${entry.printedPageStart}`
                                : `PDF ${entry.pdfPageStart}`}
                            </span>
                          </button>
                        ))}
                      </div>
                    </details>
                  )}

                  <div className="library-card-actions">
                    <button
                      type="button"
                      onClick={() =>
                        onOpenReader({
                          materialId: item.id,
                          pdfPageStart: 1,
                        })
                      }
                      className="library-open-btn"
                    >
                      <LearnIcon className="h-4 w-4 shrink-0" />
                      <span>Open book</span>
                    </button>
                    <a
                      href={getDriveStudyUrl(item.driveId)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="library-drive-btn"
                      aria-label={`Open ${item.title} in Google Drive`}
                    >
                      <span>Drive</span>
                      <ArrowUpRightIcon className="h-3.5 w-3.5" />
                    </a>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
});
