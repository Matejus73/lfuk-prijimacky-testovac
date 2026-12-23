import { memo, useEffect, useId, useRef } from 'react';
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

function useModalDialogSync(
  dialogRef: { current: HTMLDialogElement | null },
  isOpen: boolean,
) {
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (isOpen) {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [dialogRef, isOpen]);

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
  }, [dialogRef]);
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
  const accessDialogRef = useRef<HTMLDialogElement>(null);
  const downloadDialogRef = useRef<HTMLDialogElement>(null);
  const accessTitleId = useId();
  const downloadTitleId = useId();

  useModalDialogSync(accessDialogRef, accessModalOpen);
  useModalDialogSync(downloadDialogRef, downloadModalPlatform !== null);

  return (
    <>
      <dialog
        ref={accessDialogRef}
        {...({ closedby: 'any' } as Record<string, string>)}
        aria-labelledby={accessTitleId}
        onClose={() => {
          if (accessModalOpen) onCloseAccessModal();
        }}
        className="home-modal-dialog"
      >
        {accessModalOpen && (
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

            <h2 id={accessTitleId} className="home-modal-title">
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
                <span aria-live="polite">
                  {emailCopied ? 'Email skopírovaný' : CONTACT_EMAIL}
                </span>
              </button>
            </div>
          </div>
        )}
      </dialog>

      <dialog
        ref={downloadDialogRef}
        {...({ closedby: 'any' } as Record<string, string>)}
        aria-labelledby={downloadTitleId}
        onClose={() => {
          if (downloadModalPlatform !== null) onCloseDownloadModal();
        }}
        className="home-modal-dialog"
      >
        {downloadModalPlatform !== null && (
          <div className="home-modal-card">
            <div className="home-modal-head">
              <span className="home-tag home-tag-accent">
                {downloadModalPlatform === 'apple'
                  ? 'Apple · iOS & iPadOS'
                  : 'Android · Mobil & Tablet'}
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

            <h2 id={downloadTitleId} className="home-modal-title">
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
        )}
      </dialog>
    </>
  );
});
