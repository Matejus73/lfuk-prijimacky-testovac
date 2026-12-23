import { memo, useCallback, useEffect, useId, useRef, useState } from 'react';
import handOkCutoutUrl from '../../assets/collage/hand-ok-cutout.webp';
import sieveHeadCutoutUrl from '../../assets/collage/sieve-head-cutout.webp';
import type { AppMode, SchoolDefinition } from '../../types.ts';
import {
  ArrowRightIcon,
  ArrowUpRightIcon,
  CheckIcon,
  CloseIcon,
  StethoscopeIcon,
} from '../common/Icons.tsx';
import { SitoLogo } from '../common/SitoLogo.tsx';
import { AppIpadShowcase } from './AppIpadShowcase.tsx';
import { CollagePhoto } from './CollagePhoto.tsx';
import {
  COMPARE_FEATURES,
  CONTACT_EMAIL,
  FACULTY_DETAILS,
  type FacultyDetail,
  INSTAGRAM_HANDLE,
  INSTAGRAM_URL,
} from './homeData.ts';
import { HomeHeroSection } from './HomeHeroSection.tsx';
import { type DownloadPlatform, HomeModals } from './HomeModals.tsx';
import { PricingTickets } from './PricingTickets.tsx';
import { JlfukLogo, LfukLogo, ScioLogo, UpjsLogo } from './SchoolLogos.tsx';
import { SieveStudentsCollage } from './SieveStudentsCollage.tsx';

interface HomeViewProps {
  activeSchool: SchoolDefinition;
  onStartMode: (mode: AppMode) => void;
}

export const HomeView = memo(function HomeView({
  activeSchool,
  onStartMode,
}: HomeViewProps) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const appStoreMaskId = useId();
  const [emailCopied, setEmailCopied] = useState(false);
  const [accessModalOpen, setAccessModalOpen] = useState(false);
  const [downloadModalPlatform, setDownloadModalPlatform] = useState<DownloadPlatform | null>(null);

  useEffect(() => {
    const container = rootRef.current;
    if (!container) return;

    const nodes = Array.from(container.querySelectorAll<HTMLElement>('[data-reveal]'));
    if (nodes.length === 0) return;

    const reducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (reducedMotion || typeof IntersectionObserver === 'undefined') {
      nodes.forEach((node) => {
        node.dataset.revealed = 'true';
      });
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting || entry.boundingClientRect.top < window.innerHeight) {
            const target = entry.target as HTMLElement;
            target.dataset.revealed = 'true';
            observer.unobserve(target);
          }
        }
      },
      { threshold: 0.08, rootMargin: '0px 0px -24px 0px' },
    );

    nodes.forEach((node) => observer.observe(node));

    return () => {
      observer.disconnect();
    };
  }, []);

  useEffect(
    () => () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    },
    [],
  );

  const handleOpenAccessModal = useCallback(() => {
    setAccessModalOpen(true);
  }, []);

  const handleCloseAccessModal = useCallback(() => {
    setAccessModalOpen(false);
  }, []);

  const handleCloseDownloadModal = useCallback(() => {
    setDownloadModalPlatform(null);
  }, []);

  const scrollToContent = useCallback(() => {
    const el = rootRef.current?.querySelector('#home-schools');
    const reducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el?.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' });
  }, []);

  const handleCopyEmail = useCallback(() => {
    const markCopied = () => {
      setEmailCopied(true);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        copyTimerRef.current = null;
        setEmailCopied(false);
      }, 1800);
    };

    const fallbackCopy = () => {
      if (typeof document === 'undefined') return;
      const textarea = document.createElement('textarea');
      textarea.value = CONTACT_EMAIL;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      try {
        if (document.execCommand('copy')) {
          markCopied();
        }
      } catch {
        // Ignore clipboard errors
      }
      document.body.removeChild(textarea);
    };

    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(CONTACT_EMAIL).then(markCopied, fallbackCopy);
      return;
    }
    fallbackCopy();
  }, []);

  const renderFacultyLogo = (facultyId: FacultyDetail['id']) => {
    switch (facultyId) {
      case 'lfuk':
        return <LfukLogo className="home-school-logo home-school-logo-crest home-school-logo-lfuk" />;
      case 'jlfuk':
        return <JlfukLogo className="home-school-logo home-school-logo-crest" />;
      case 'upjs':
        return <UpjsLogo className="home-school-logo home-school-logo-crest" />;
    }
  };

  return (
    <div ref={rootRef} className="home-view view-fade-enter">
      {/* 1. HERO */}
      <HomeHeroSection
        onStartMode={onStartMode}
        onOpenAccessModal={handleOpenAccessModal}
        onScrollDown={scrollToContent}
      />

      {/* 2. SCHOOLS 3-COLUMN MATRIX + FULL-BLEED SIEVE COLLAGE */}
      <section
        id="home-schools"
        className="home-section home-schools-section"
        aria-labelledby="home-schools-title"
      >
        <div className="home-schools-top">
          <div className="home-schools-copy" data-reveal="left">
            <h2 id="home-schools-title" className="home-section-title">
              <span className="home-schools-title-accent">Všetky</span> lekárske fakulty aj SCIO v
              jednom účte.
            </h2>
            <p className="home-lead">Hlásiš sa na viacero škôl? Nekupuj štyri rôzne kurzy.</p>
          </div>

          <div className="home-schools-visual" data-reveal="up">
            <SieveStudentsCollage />
          </div>
        </div>

        <div className="home-faculty-matrix" data-reveal="up">
          {FACULTY_DETAILS.map((faculty) => (
            <article key={faculty.id} className="home-faculty-card">
              <div className="home-faculty-card-head">
                <div className="home-school-logo-slot">{renderFacultyLogo(faculty.id)}</div>
                <div className="home-faculty-heading">
                  <span className="home-faculty-city">{faculty.city}</span>
                  <h3 className="home-faculty-name">{faculty.faculty}</h3>
                </div>
              </div>

              <p className="home-faculty-format">{faculty.examFormat}</p>

              {faculty.scioRequirement && (
                <div className="home-faculty-scio">
                  <ScioLogo className="home-school-logo home-faculty-scio-logo" />
                  <span className="sr-only">SCIO </span>
                  <span className="home-faculty-scio-label">{faculty.scioRequirement}</span>
                </div>
              )}

              <div className="home-faculty-card-foot">
                <button
                  type="button"
                  onClick={() =>
                    faculty.status === 'live'
                      ? onStartMode('practice')
                      : setAccessModalOpen(true)
                  }
                  className="home-inline-cta home-faculty-cta cursor-pointer"
                >
                  <span>
                    Tu sa chcem dostať
                    <span className="sr-only"> — {faculty.name}</span>
                  </span>
                  <ArrowRightIcon className="home-faculty-cta-icon h-5 w-5 shrink-0" />
                </button>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* 3. ALL-IN-ONE APP + INTERACTIVE IPAD HAND SHOWCASE + DOWNLOADS */}
      <section
        id="home-app"
        className="home-section home-app-section"
        aria-labelledby="home-app-title"
      >
        <div className="home-app-layout">
          <div className="home-app-visual" data-reveal="left">
            <AppIpadShowcase interactive />
          </div>

          <div className="home-app-content" data-reveal="up">
            <div className="home-app-copy">
              <h2 id="home-app-title" className="home-section-title">
                Všetko nasypané v <span className="home-app-title-accent">jednej apke</span>.
              </h2>
              <p className="home-lead home-app-lead">
                Tréning, opakovanie chýb, Study Notes aj záložky máš synchronizované naprieč
                zariadeniami.
              </p>
            </div>

            <ul className="home-app-devices" aria-label="Podporované zariadenia">
              <li className="home-app-device-chip">
                <svg
                  className="home-app-device-icon"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <rect x="4" y="2" width="16" height="20" rx="2" />
                  <line x1="12" y1="18" x2="12.01" y2="18" />
                </svg>
                <span>iPad &amp; tablet</span>
              </li>
              <li className="home-app-device-chip">
                <svg
                  className="home-app-device-icon"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <rect x="6" y="2" width="12" height="20" rx="2" />
                  <line x1="12" y1="18" x2="12.01" y2="18" />
                </svg>
                <span>iPhone &amp; Android</span>
              </li>
              <li className="home-app-device-chip">
                <svg
                  className="home-app-device-icon"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <rect x="2" y="4" width="20" height="13" rx="2" />
                  <line x1="2" y1="20" x2="22" y2="20" />
                </svg>
                <span>Web app</span>
              </li>
            </ul>

            <div className="home-app-downloads" aria-label="Stiahnuť aplikáciu SITO">
              <button
                type="button"
                onClick={() => setDownloadModalPlatform('apple')}
                className="home-app-store-btn cursor-pointer"
              >
                <svg
                  className="home-app-store-icon"
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  aria-hidden="true"
                >
                  <defs>
                    <mask id={appStoreMaskId}>
                      <rect x="0" y="0" width="24" height="24" fill="white" />
                      <line
                        x1="12.9"
                        y1="6.2"
                        x2="7.4"
                        y2="15.8"
                        stroke="black"
                        strokeWidth="1.9"
                        strokeLinecap="round"
                      />
                      <line
                        x1="11.1"
                        y1="6.2"
                        x2="16.6"
                        y2="15.8"
                        stroke="black"
                        strokeWidth="1.9"
                        strokeLinecap="round"
                      />
                      <line
                        x1="6.3"
                        y1="13.7"
                        x2="17.7"
                        y2="13.7"
                        stroke="black"
                        strokeWidth="1.9"
                        strokeLinecap="round"
                      />
                    </mask>
                  </defs>
                  <rect
                    x="2"
                    y="2"
                    width="20"
                    height="20"
                    rx="4.75"
                    mask={`url(#${appStoreMaskId})`}
                  />
                </svg>
                <span className="home-app-store-text">
                  <span className="home-app-store-eyebrow">Apple</span>
                  <span className="home-app-store-name">App Store</span>
                </span>
              </button>

              <button
                type="button"
                onClick={() => setDownloadModalPlatform('android')}
                className="home-app-store-btn cursor-pointer"
              >
                <svg
                  className="home-app-store-icon"
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  aria-hidden="true"
                >
                  <path d="M3.609 1.814 13.792 12 3.61 22.186a.996.996 0 0 1-.61-.92V2.734a1 1 0 0 1 .609-.92zm10.89 10.893 2.302 2.302-10.937 6.333 8.635-8.635zm3.199-3.198 2.807 1.626a1 1 0 0 1 0 1.73l-2.808 1.626L15.206 12l2.492-2.491zM5.864 2.658 16.8 8.99l-2.302 2.302-8.634-8.634z" />
                </svg>
                <span className="home-app-store-text">
                  <span className="home-app-store-eyebrow">Android</span>
                  <span className="home-app-store-name">Google Play</span>
                </span>
              </button>
            </div>

            <div className="home-app-web-row">
              <button
                type="button"
                onClick={() => onStartMode('practice')}
                className="home-app-web-link cursor-pointer"
              >
                <span>Spustiť rovno v prehliadači</span>
                <ArrowUpRightIcon className="h-5 w-5 shrink-0" strokeWidth={2.25} />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 4. SPLIT COMPARISON TABLE + MANIFESTO & OK HAND */}
      <section
        id="home-compare"
        className="home-section home-compare-section"
        aria-labelledby="home-compare-title"
      >
        <div className="home-compare-split">
          <div className="home-compare-table-wrap home-compare-split-table" data-reveal="left">
            <table className="home-compare-table">
              <thead>
                <tr>
                  <th scope="col" className="home-compare-th-feature">
                    <span className="sr-only">Porovnanie</span>
                  </th>
                  <th scope="col" className="home-compare-th-sito">
                    <SitoLogo
                      className="home-compare-table-sito"
                      ariaLabel="SITO"
                    />
                  </th>
                  <th scope="col" className="home-compare-th-courses">
                    <div className="home-bmedic-head">
                      <StethoscopeIcon className="home-bmedic-icon h-6 w-6" />
                      <span className="home-bmedic-title">
                        <span className="home-bmedic-initial">B</span>ežné kurzy
                      </span>
                    </div>
                  </th>
                </tr>
              </thead>
              <tbody>
                {COMPARE_FEATURES.map((row) => (
                  <tr key={row.label} className="home-compare-row">
                    <th scope="row" className="home-compare-feature-cell">
                      {row.label}
                    </th>
                    <td className="home-compare-val-cell home-compare-val-sito">
                      {typeof row.sito === 'string' ? (
                        <span
                          className={`home-compare-text-val ${
                            row.honestCatch ? 'home-compare-text-muted' : 'home-compare-text-sito'
                          }`}
                        >
                          {row.sito}
                        </span>
                      ) : row.sito ? (
                        <span className="home-compare-status home-compare-status-yes" aria-label="Áno">
                          <CheckIcon className="h-5 w-5" strokeWidth={3} />
                        </span>
                      ) : (
                        <span className="home-compare-status home-compare-status-no" aria-label="Nie">
                          <CloseIcon className="h-5 w-5" strokeWidth={2.75} />
                        </span>
                      )}
                    </td>
                    <td className="home-compare-val-cell home-compare-val-courses">
                      {typeof row.courses === 'string' ? (
                        <span className="home-compare-text-val home-compare-text-courses">
                          {row.courses}
                        </span>
                      ) : row.courses ? (
                        <span
                          className="home-compare-status home-compare-status-courses-yes"
                          aria-label="Áno"
                        >
                          <CheckIcon className="h-5 w-5" strokeWidth={2.75} />
                        </span>
                      ) : (
                        <span className="home-compare-status home-compare-status-no" aria-label="Nie">
                          <CloseIcon className="h-5 w-5" strokeWidth={2.75} />
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
                <tr className="home-compare-row home-compare-row-price">
                  <th scope="row" className="home-compare-feature-cell">
                    Cena na celú sezónu
                  </th>
                  <td className="home-compare-val-cell home-compare-val-sito">
                    <div className="home-compare-price-stack">
                      <span className="home-compare-price-highlight">
                        <span className="home-compare-cell-price home-compare-cell-price-sito">
                          19,90 €
                        </span>
                        <svg
                          className="home-compare-price-ring"
                          viewBox="0 0 140 54"
                          fill="none"
                          aria-hidden="true"
                        >
                          <path
                            d="M 16 32 C 8 15, 42 5, 86 7 C 122 9, 136 22, 127 36 C 118 48, 52 50, 19 41 C 10 38, 12 24, 30 16"
                            stroke="currentColor"
                            strokeWidth="2.4"
                            strokeLinecap="round"
                          />
                        </svg>
                      </span>
                    </div>
                  </td>
                  <td className="home-compare-val-cell home-compare-val-courses">
                    <div className="home-compare-price-stack">
                      <span className="home-compare-cell-price home-compare-cell-price-courses">
                        150 – 750 €
                      </span>
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="home-compare-right">
            <div className="home-compare-copy" data-reveal="up">
              <div className="home-compare-copy-inner">
                <h2 id="home-compare-title" className="home-section-title home-compare-title">
                  <span className="home-compare-title-accent">Sito</span> stojí za to.
                </h2>
                <p className="home-lead home-compare-lead">
                  Sito je pre tých, ktorí sa radi učia sami vlastným tempom a nemajú radi dlhé
                  prednášky. Kurzy predávajú stovky hodín omáčok. Cez naše sito prejde len to
                  podstatné.
                </p>
              </div>
            </div>

            <div className="home-compare-ok-wrap" data-reveal="right">
              <CollagePhoto
                targetId="okHand"
                src={handOkCutoutUrl}
                alt="Ruka ukazujúca gesto OK"
                className="home-cutout-card home-compare-ok-hand"
                draggable={false}
              />
            </div>
          </div>
        </div>
      </section>

      {/* 5. TRANSPARENT PRICING */}
      <section
        id="home-pricing"
        className="home-section home-pricing-section"
        aria-labelledby="home-pricing-title"
      >
        <div className="home-section-header home-section-header-center" data-reveal="up">
          <h2 id="home-pricing-title" className="home-section-title">
            Jedna cena. <span className="home-pricing-title-accent">Celá sezóna.</span>
          </h2>
        </div>

        <PricingTickets
          onStartMode={onStartMode}
          onOpenAccessModal={handleOpenAccessModal}
        />
      </section>

      {/* 6. FOUNDER STORY, MISSION & FOOTER */}
      <footer
        id="home-about"
        className="home-about-footer"
        aria-labelledby="home-about-title"
      >
        <div className="home-about-inner">
          <div className="home-about-grid">
            <div className="home-about-story" data-reveal="left">
              <h2 id="home-about-title" className="home-section-title home-about-title">
                Prijímačky sú náročné,{' '}
                <span className="home-about-title-accent">nemusia byť aj drahé.</span>
              </h2>

              <div className="home-speech-bubble">
                <p className="home-speech-greeting">Čau, som Matej a spravil som SITO.</p>

                <p className="home-lead home-speech-body">
                  Začalo to ako malý projekt pre frajerku pred prijímačkami na{' '}
                  <strong>{activeSchool.name}</strong>. Namiesto predražených kurzov sme spravili
                  nástroj, ktorý ide rovno k veci.
                </p>

                <p className="home-lead home-speech-body">
                  SITO je pre každého, kto sa chce pripraviť poctivo a za férovú cenu — bez ohľadu
                  na to, koľko peňazí majú rodičia na účte.
                </p>

                <div className="home-speech-divider" aria-hidden="true" />

                <div className="home-speech-footer">
                  <div className="home-speech-contact-block">
                    <p className="home-speech-question">Máš otázku?</p>
                    <div className="home-speech-contact-list">
                      <a
                        href={`mailto:${CONTACT_EMAIL}`}
                        className="home-speech-contact-item home-footer-link"
                      >
                        <span className="home-speech-contact-label">Mail:</span>
                        <span>{CONTACT_EMAIL}</span>
                      </a>
                      <a
                        href={INSTAGRAM_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="home-speech-contact-item home-footer-link"
                      >
                        <span className="home-speech-contact-label">Instagram:</span>
                        <span>{INSTAGRAM_HANDLE}</span>
                      </a>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onStartMode('practice')}
                    className="home-hero-cta home-about-cta cursor-pointer"
                  >
                    <span>Skús sito zadarmo</span>
                    <ArrowUpRightIcon
                      className="home-hero-cta-icon h-6 w-6 shrink-0"
                      strokeWidth={2.35}
                    />
                  </button>
                </div>

                {/* Speech bubble tail — right-pointing on desktop, downward on mobile */}
                <svg
                  className="home-speech-tail home-speech-tail-desktop"
                  viewBox="0 0 32 34"
                  fill="none"
                  aria-hidden="true"
                >
                  <path
                    className="home-speech-tail-fill"
                    d="M0 2 L1.75 2 Q16 14 30 19 Q15 24 1.75 31 L0 31 Z"
                  />
                  <path
                    className="home-speech-tail-stroke"
                    d="M1.75 2 Q16 14 30 19 Q15 24 1.75 31"
                    fill="none"
                    strokeLinejoin="round"
                  />
                </svg>

                <svg
                  className="home-speech-tail home-speech-tail-mobile"
                  viewBox="0 0 34 26"
                  fill="none"
                  aria-hidden="true"
                >
                  <path
                    className="home-speech-tail-fill"
                    d="M2 0 L2 1.75 Q11 14 20 24 Q21 12 31 1.75 L31 0 Z"
                  />
                  <path
                    className="home-speech-tail-stroke"
                    d="M2 1.75 Q11 14 20 24 Q21 12 31 1.75"
                    fill="none"
                    strokeLinejoin="round"
                  />
                </svg>
              </div>
            </div>

            <div className="home-about-media" data-reveal="up">
              <CollagePhoto
                targetId="footerCutout"
                src={sieveHeadCutoutUrl}
                alt="Študentka so sitkom na hlave"
                className="home-cutout-card home-cutout-about-sieve-head"
                draggable={false}
              />
            </div>
          </div>
        </div>

        <div className="home-about-colophon-wrap">
          <div className="home-about-colophon">
            <div className="home-about-colophon-brand">
              <span className="home-footer-sito font-sito">PREJDI SITOM.</span>
              <span className="home-footer-meta">
                Neoficiálny študentský projekt pre medikov · Od študentov pre študentov
              </span>
            </div>
          </div>
        </div>
      </footer>

      <HomeModals
        activeSchool={activeSchool}
        accessModalOpen={accessModalOpen}
        downloadModalPlatform={downloadModalPlatform}
        emailCopied={emailCopied}
        onCloseAccessModal={handleCloseAccessModal}
        onCloseDownloadModal={handleCloseDownloadModal}
        onCopyEmail={handleCopyEmail}
        onStartMode={onStartMode}
      />
    </div>
  );
});
