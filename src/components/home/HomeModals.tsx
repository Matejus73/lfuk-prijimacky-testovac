import { memo } from 'react';
import type { AppMode, SchoolDefinition } from '../../types.ts';
import { ArrowUpRightIcon, CloseIcon, CopyIcon } from '../common/Icons.tsx';
import { CONTACT_EMAIL } from './homeData.ts';

export type DownloadPlatform = 'apple' | 'android';

interface HomeModalsProps {
  activeSchool: SchoolDefinition;
  accessModalOpen: boolean;
  downloadModalPlatform: DownloadPlatform | null;
  emailCopied: boolean;
  onCloseAccessModal: () => void;
  onCloseDownloadModal: () => void;
  onCopyEmail: () => void;
  onStartMode: (mode: AppMode) => void;
}

export const HomeModals = memo(function HomeModals({
  activeSchool,
  accessModalOpen,
  downloadModalPlatform,
  emailCopied,
  onCloseAccessModal,
  onCloseDownloadModal,
  onCopyEmail,
  onStartMode,
}: HomeModalsProps) {
  return (
    <>
      {accessModalOpen && (
        <div
          className="home-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="home-access-modal-title"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              onCloseAccessModal();
            }
          }}
        >
          <div className="home-modal-card">
            <div className="home-modal-head">
              <span className="home-tag home-tag-accent">SITO All-in-One · 19,90 €</span>
              <button
                type="button"
                onClick={onCloseAccessModal}
                className="home-modal-close cursor-pointer"
                aria-label="Zavrieť"
              >
                <CloseIcon className="h-5 w-5" strokeWidth={2.5} />
              </button>
            </div>

            <h2 id="home-access-modal-title" className="home-modal-title">
              Práve spúšťame sezónu 2026/2027.
            </h2>
            <p className="home-lead">
              <strong>{activeSchool.name}</strong> máš teraz zadarmo priamo v prehliadači.
            </p>
            <p className="home-modal-note">
              Platbu pre Plné SITO (19,90 €) zapíname priebežne. Ak chceš skorý prístup, napíš na{' '}
              <strong>{CONTACT_EMAIL}</strong>.
            </p>

            <div className="home-modal-actions">
              <button
                type="button"
                onClick={() => {
                  onCloseAccessModal();
                  onStartMode('practice');
                }}
                className="home-hero-cta home-modal-cta cursor-pointer"
              >
                <span>Spustiť testovač zadarmo</span>
                <ArrowUpRightIcon className="home-hero-cta-icon h-5 w-5 shrink-0" strokeWidth={2.35} />
              </button>
              <button
                type="button"
                onClick={onCopyEmail}
                className="home-btn home-btn-secondary cursor-pointer"
              >
                <CopyIcon className="h-4 w-4 shrink-0" />
                <span>{emailCopied ? 'Email skopírovaný' : CONTACT_EMAIL}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {downloadModalPlatform !== null && (
        <div
          className="home-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="home-download-modal-title"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              onCloseDownloadModal();
            }
          }}
        >
          <div className="home-modal-card">
            <div className="home-modal-head">
              <span className="home-tag home-tag-accent">
                {downloadModalPlatform === 'apple' ? 'Apple · iOS & iPadOS' : 'Android · Mobil & Tablet'}
              </span>
              <button
                type="button"
                onClick={onCloseDownloadModal}
                className="home-modal-close cursor-pointer"
                aria-label="Zavrieť"
              >
                <CloseIcon className="h-5 w-5" strokeWidth={2.5} />
              </button>
            </div>

            <h2 id="home-download-modal-title" className="home-modal-title">
              {downloadModalPlatform === 'apple'
                ? 'App Store verziu dolaďujeme.'
                : 'Google Play verziu dolaďujeme.'}
            </h2>
            <p className="home-lead">
              Zatiaľ si vieš SITO pridať na plochu ako plnohodnotnú appku bez sťahovania.
            </p>
            <p className="home-modal-note">
              {downloadModalPlatform === 'apple' ? (
                <>
                  <strong>Safari:</strong> ťukni na <strong>Zdieľať</strong> →{' '}
                  <strong>Pridať na plochu</strong>.
                </>
              ) : (
                <>
                  <strong>Chrome:</strong> menu <strong>⋮</strong> →{' '}
                  <strong>Pridať na plochu / Nainštalovať appku</strong>.
                </>
              )}
            </p>

            <div className="home-modal-actions">
              <button
                type="button"
                onClick={() => {
                  onCloseDownloadModal();
                  onStartMode('practice');
                }}
                className="home-hero-cta home-modal-cta cursor-pointer"
              >
                <span>Spustiť SITO teraz</span>
                <ArrowUpRightIcon className="home-hero-cta-icon h-5 w-5 shrink-0" strokeWidth={2.35} />
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
});
