import { memo } from 'react';
import '../../styles/pages.css';
import type { AppMode, SchoolDefinition, SchoolId } from '../../types.ts';
import { CheckIcon, PlayIcon, SchoolIcon, TestIcon } from '../common/Icons.tsx';

interface SchoolsViewProps {
  schools: SchoolDefinition[];
  selectedSchoolId: SchoolId;
  activeSchoolTotalQuestions: number;
  activeSchoolAnsweredQuestions: number;
  onSelectSchool: (schoolId: SchoolId) => void;
  onLaunchMode: (mode: AppMode) => void;
}

export const SchoolsView = memo(function SchoolsView({
  schools,
  selectedSchoolId,
  activeSchoolTotalQuestions,
  activeSchoolAnsweredQuestions,
  onSelectSchool,
  onLaunchMode,
}: SchoolsViewProps) {
  const availableCount = schools.filter((school) => school.status === 'available').length;
  const comingSoonCount = schools.length - availableCount;

  return (
    <div className="schools-view view-fade-enter">
      <div className="schools-container">
        <header className="schools-header">
          <div className="schools-header-text">
            <div className="schools-eyebrow">
              <SchoolIcon className="h-4 w-4 shrink-0" />
              <span>Medical Faculties</span>
            </div>
            <h1 className="schools-title">Schools</h1>
            <p className="schools-subtitle">
              Select the school you want to train for. Practice banks, revision decks, and exam scoring follow your active school.
            </p>
          </div>
          <div className="schools-summary-pills">
            <span className="home-badge home-badge-highlight">
              {availableCount} Available
            </span>
            {comingSoonCount > 0 && (
              <span className="home-badge">
                {comingSoonCount} Coming soon
              </span>
            )}
          </div>
        </header>

        <div className="schools-grid" role="list">
          {schools.map((school) => {
            const isAvailable = school.status === 'available';
            const isSelected = school.id === selectedSchoolId && isAvailable;

            return (
              <article
                key={school.id}
                role="listitem"
                aria-disabled={!isAvailable}
                className={`school-card ${
                  isSelected ? 'school-card-selected' : ''
                } ${!isAvailable ? 'school-card-disabled' : ''}`.trim()}
              >
                <div className="school-card-top">
                  <span className="home-badge">
                    {school.country} · {school.city}
                  </span>
                  {isSelected ? (
                    <span className="home-badge home-badge-highlight">
                      <CheckIcon className="h-3 w-3 shrink-0" />
                      <span>Training</span>
                    </span>
                  ) : isAvailable ? (
                    <span className="home-badge">Available</span>
                  ) : (
                    <span className="home-badge school-badge-soon">Coming soon</span>
                  )}
                </div>

                <div className="school-card-body">
                  <h2 className="school-card-name">{school.name}</h2>
                  <p className="school-card-fullname">{school.fullName}</p>
                  <p className="school-card-desc">{school.description}</p>
                </div>

                <div className="school-card-meta">
                  <div className="school-subject-tags">
                    {school.subjects.map((subject) => (
                      <span key={subject} className="school-subject-tag">
                        {subject}
                      </span>
                    ))}
                  </div>
                  <div className="school-exam-line">{school.examSummary}</div>
                </div>

                {isAvailable && isSelected && (
                  <div className="school-card-progress">
                    <span>
                      {activeSchoolAnsweredQuestions.toLocaleString()} /{' '}
                      {activeSchoolTotalQuestions.toLocaleString()} answered
                    </span>
                  </div>
                )}

                <div className="school-card-actions">
                  {isAvailable ? (
                    isSelected ? (
                      <>
                        <button
                          type="button"
                          onClick={() => onLaunchMode('practice')}
                          className="home-btn home-btn-primary school-card-btn cursor-pointer"
                        >
                          <PlayIcon className="h-3.5 w-3.5 shrink-0" />
                          <span>Practice</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onLaunchMode('test')}
                          className="home-btn home-btn-secondary school-card-btn cursor-pointer"
                        >
                          <TestIcon className="h-3.5 w-3.5 shrink-0" />
                          <span>Open Test</span>
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onSelectSchool(school.id)}
                        className="home-btn home-btn-primary school-card-btn cursor-pointer"
                      >
                        <span>Train for {school.shortName}</span>
                      </button>
                    )
                  ) : (
                    <button
                      type="button"
                      disabled
                      className="home-btn home-btn-disabled school-card-btn"
                    >
                      <span>Question bank in preparation</span>
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </div>
  );
});
