import { memo } from 'react';
import doctorGirlPointingUrl from '../../assets/collage/doctor-girl-pointing.webp';
import doctorHandGripUrl from '../../assets/collage/doctor-hand-grip.webp';
import doctorHoldingTicketUrl from '../../assets/collage/doctor-holding-ticket.webp';
import sitoStrainerBackUrl from '../../assets/collage/sito-strainer-back.webp';
import sitoStrainerRimUrl from '../../assets/collage/sito-strainer-rim.webp';
import type { AppMode } from '../../types.ts';
import {
  ArrowUpRightIcon,
  CheckIcon,
  ChevronDownIcon,
  ShoppingBagIcon,
} from '../common/Icons.tsx';
import { SitoLogo } from '../common/SitoLogo.tsx';
import { CollagePhoto } from './CollagePhoto.tsx';
import { SitoStrainerDome } from './SitoStrainerDome.tsx';
import { TicketEdge, TicketSeam } from './TicketPrimitives.tsx';

interface HomeHeroSectionProps {
  onStartMode: (mode: AppMode) => void;
  onOpenAccessModal: () => void;
  onScrollDown: () => void;
}

export const HomeHeroSection = memo(function HomeHeroSection({
  onStartMode,
  onOpenAccessModal,
  onScrollDown,
}: HomeHeroSectionProps) {
  return (
    <section className="home-hero-section" aria-labelledby="home-hero-title">
      <div className="home-hero-stage">
        <div className="home-hero-doctors" aria-hidden="true">
          <CollagePhoto
            targetId="heroPointer"
            src={doctorGirlPointingUrl}
            alt=""
            className="home-hero-doctor-pointer"
            draggable={false}
            fetchPriority="high"
          />

          <CollagePhoto
            targetId="heroHolder"
            src={doctorHoldingTicketUrl}
            alt=""
            className="home-hero-doctor-holder"
            draggable={false}
            fetchPriority="high"
          />

          <svg
            className="home-hero-doctors-note"
            viewBox="0 0 395 195"
            fill="none"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            {/* Hand-written "To budeš ty" */}
            <g stroke="currentColor" strokeWidth="4.4">
              {/* T */}
              <path d="M 16 32 Q 40 24 66 23" />
              <path d="M 40 27 Q 37 50 38 69" />
              {/* o */}
              <path d="M 71 48 Q 58 49 58 60 Q 59 70 72 68 Q 83 65 82 55 Q 81 47 71 48" />
              {/* b */}
              <path d="M 110 21 Q 107 46 109 68" />
              <path d="M 109 52 Q 119 43 128 49 Q 134 57 127 65 Q 117 70 109 65" />
              {/* u */}
              <path d="M 140 46 Q 139 63 145 67 Q 154 68 159 54 Q 160 47 160 45 Q 159 60 161 67" />
              {/* d */}
              <path d="M 187 47 Q 174 45 171 56 Q 170 68 181 67 Q 189 63 191 49" />
              <path d="M 192 20 Q 190 47 191 67" />
              {/* e */}
              <path d="M 203 56 Q 219 54 220 47 Q 218 42 208 45 Q 200 50 203 62 Q 208 69 221 64" />
              {/* š */}
              <path d="M 247 45 Q 235 42 233 49 Q 233 53 242 55 Q 250 58 247 65 Q 240 69 231 65" />
              <path d="M 233 31 Q 240 38 242 38 Q 246 35 252 29" strokeWidth="4" />
              {/* t */}
              <path d="M 279 25 Q 276 47 278 65 Q 280 69 287 65" />
              <path d="M 269 42 Q 280 40 290 39" strokeWidth="4.1" />
              {/* y */}
              <path d="M 297 44 Q 299 60 304 63 Q 311 60 317 43" />
              <path d="M 317 43 Q 314 70 307 80 Q 301 86 294 82" />
            </g>

            {/* Hand-drawn arrows pointing to both doctors */}
            <g className="home-hero-doctors-arrows" strokeWidth="3.6">
              {/* Arrow toward female doctor */}
              <path d="M 128 84 Q 130 134 152 178" />
              <path d="M 136 168 Q 146 174 153 180 Q 157 168 159 158" />
              {/* Arrow toward male doctor */}
              <path d="M 266 90 Q 318 108 380 82" />
              <path d="M 364 76 Q 374 79 382 81 Q 375 91 369 98" />
            </g>
          </svg>
        </div>

        <div className="home-hero-grid">
          <div className="home-hero-copy">
            <div className="home-hero-logo-wrap">
              <SitoLogo
                className="home-hero-logo home-hero-logo-back"
                glyphSlice="prefix"
                ariaLabel="SITO"
              />
              <CollagePhoto
                targetId="logoSifter"
                src={sitoStrainerBackUrl}
                alt=""
                className="home-hero-logo-sieve home-hero-logo-sieve-back"
                ariaHidden
                draggable={false}
              />
              <SitoLogo
                className="home-hero-logo home-hero-logo-front"
                glyphSlice="last"
                ariaHidden
              />
              <SitoStrainerDome className="home-hero-logo-sieve home-hero-logo-sieve-dome" />
              <CollagePhoto
                targetId="logoSifter"
                skipOutline
                src={sitoStrainerRimUrl}
                alt=""
                className="home-hero-logo-sieve home-hero-logo-sieve-front"
                ariaHidden
                draggable={false}
              />
            </div>

            <div className="home-hero-actions">
              <button
                type="button"
                onClick={() => onStartMode('practice')}
                className="home-hero-cta cursor-pointer"
              >
                <span className="home-hero-cta-text">Skús sito zadarmo</span>
                <ArrowUpRightIcon
                  className="home-hero-cta-icon h-7 w-7 shrink-0"
                  strokeWidth={2.5}
                />
              </button>

              <p className="home-hero-note">
                <span>0€</span>
                <span className="home-hero-note-dot" aria-hidden="true" />
                <span>bez karty</span>
              </p>
            </div>
          </div>

          <div className="home-hero-ticket-wrap">
            <article className="home-ticket" aria-label="Plné SITO — vstupenka na celú sezónu">
              <TicketEdge position="top" />

              <CollagePhoto
                targetId="heroHand"
                src={doctorHandGripUrl}
                alt=""
                className="home-ticket-hand-grip"
                ariaHidden
                draggable={false}
                fetchPriority="high"
              />

              <div className="home-ticket-body home-ticket-body-top">
                <div className="home-ticket-top">
                  <h1 id="home-hero-title" className="home-ticket-title">
                    <span className="whitespace-nowrap">Prejdi sitom</span>
                    <br />
                    <span className="whitespace-nowrap">na medikov</span>
                  </h1>
                </div>

                <ul className="home-ticket-features" aria-label="Čo získaš po kúpe SITO">
                  <li>
                    <CheckIcon className="h-5 w-5 shrink-0" strokeWidth={2.75} />
                    <span>2 000+ otázok z Bio, Chémie a SCIO</span>
                  </li>
                  <li>
                    <CheckIcon className="h-5 w-5 shrink-0" strokeWidth={2.75} />
                    <span>Testovač, opakovanie chýb aj ostrý test</span>
                  </li>
                  <li>
                    <CheckIcon className="h-5 w-5 shrink-0" strokeWidth={2.75} />
                    <span>Všetky SK lekárske fakulty v 1 účte</span>
                  </li>
                  <li>
                    <CheckIcon className="h-5 w-5 shrink-0" strokeWidth={2.75} />
                    <span>Study Notes pre iPad a záložky</span>
                  </li>
                </ul>
              </div>

              <TicketSeam size="lg" />

              <div className="home-ticket-body home-ticket-body-bottom">
                <div className="home-ticket-footer">
                  <div className="home-ticket-price-row">
                    <span className="home-ticket-period">CELÁ SEZÓNA · BEZ PREDPLATNÉHO</span>
                    <span className="home-ticket-price">19,90 €</span>
                  </div>

                  <button
                    type="button"
                    onClick={onOpenAccessModal}
                    className="home-ticket-cta cursor-pointer"
                  >
                    <ShoppingBagIcon className="h-5 w-5 shrink-0" strokeWidth={2.25} />
                    <span>Kúp sito všetko</span>
                  </button>
                </div>
              </div>

              <TicketEdge position="bottom" />
            </article>
          </div>
        </div>
      </div>

      <div className="home-hero-scroll-bar">
        <button
          type="button"
          onClick={onScrollDown}
          className="home-scroll-cue cursor-pointer"
          aria-label="Posunúť nižšie"
        >
          <span>Neostaň v site</span>
          <ChevronDownIcon className="home-scroll-cue-icon h-5 w-5" />
        </button>
      </div>
    </section>
  );
});
