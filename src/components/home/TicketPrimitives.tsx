import { memo } from 'react';

interface TicketEdgeProps {
  position: 'top' | 'bottom';
  borderless?: boolean;
  className?: string;
}

export const TicketEdge = memo(function TicketEdge({
  position,
  borderless = false,
  className = '',
}: TicketEdgeProps) {
  if (position === 'top') {
    return (
      <svg
        className={`home-ticket-edge home-ticket-edge-top ${className}`.trim()}
        viewBox="0 0 400 14"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path
          className="home-ticket-edge-fill"
          d="M0 14 L0 8 L14 2 L28 9 L44 3 L60 10 L76 2 L94 9 L110 3 L126 10 L144 2 L162 9 L178 3 L196 10 L214 2 L232 9 L248 3 L266 10 L284 2 L302 9 L318 3 L336 10 L354 2 L372 9 L386 3 L400 8 L400 14 Z"
        />
        {!borderless && (
          <path
            className="home-ticket-edge-stroke"
            d="M0 14 L0 8 L14 2 L28 9 L44 3 L60 10 L76 2 L94 9 L110 3 L126 10 L144 2 L162 9 L178 3 L196 10 L214 2 L232 9 L248 3 L266 10 L284 2 L302 9 L318 3 L336 10 L354 2 L372 9 L386 3 L400 8 L400 14"
            fill="none"
            vectorEffect="non-scaling-stroke"
          />
        )}
      </svg>
    );
  }

  return (
    <svg
      className={`home-ticket-edge home-ticket-edge-bottom ${className}`.trim()}
      viewBox="0 0 400 14"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <path
        className="home-ticket-edge-fill"
        d="M0 0 L400 0 L400 6 L386 11 L372 5 L354 12 L336 4 L318 11 L302 5 L284 12 L266 4 L248 11 L232 5 L214 12 L196 4 L178 11 L162 5 L144 12 L126 4 L110 11 L94 5 L76 12 L60 4 L44 11 L28 5 L14 12 L0 6 Z"
      />
      {!borderless && (
        <path
          className="home-ticket-edge-stroke"
          d="M0 0 L0 6 L14 12 L28 5 L44 11 L60 4 L76 12 L94 5 L110 11 L126 4 L144 12 L162 5 L178 11 L196 4 L214 12 L232 5 L248 11 L266 4 L284 12 L302 5 L318 11 L336 4 L354 12 L372 5 L386 11 L400 6 L400 0"
          fill="none"
          vectorEffect="non-scaling-stroke"
        />
      )}
    </svg>
  );
});

interface TicketSeamProps {
  size?: 'md' | 'lg';
  borderless?: boolean;
  className?: string;
}

export const TicketSeam = memo(function TicketSeam({
  size = 'md',
  borderless = false,
  className = '',
}: TicketSeamProps) {
  const isLarge = size === 'lg';
  const width = isLarge ? 26 : 18;
  const height = isLarge ? 44 : 28;
  const r = borderless ? height / 2 : isLarge ? 21.25 : 13.25;
  const xLeft = borderless ? 0 : 0.75;
  const xRight = borderless ? width : width - 0.75;
  const yTopArc = borderless ? 0 : 0.75;
  const yBotArc = borderless ? height : height - 0.75;

  return (
    <div
      className={`home-ticket-seam ${isLarge ? 'home-ticket-seam-lg' : 'home-ticket-seam-md'} ${className}`.trim()}
      aria-hidden="true"
    >
      <svg
        className="home-ticket-seam-notch"
        viewBox={`0 0 ${width} ${height}`}
        width={width}
        height={height}
      >
        <path
          className="home-ticket-seam-fill"
          d={`M ${xLeft} 0 L ${width} 0 L ${width} ${height} L ${xLeft} ${height} L ${xLeft} ${yBotArc} A ${r} ${r} 0 0 0 ${xLeft} ${yTopArc} Z`}
        />
        {!borderless && (
          <path
            className="home-ticket-seam-stroke"
            d={`M ${xLeft} 0 L ${xLeft} ${yTopArc} A ${r} ${r} 0 0 1 ${xLeft} ${yBotArc} L ${xLeft} ${height}`}
            fill="none"
          />
        )}
      </svg>

      <div className="home-ticket-seam-mid" />

      <svg
        className="home-ticket-seam-notch"
        viewBox={`0 0 ${width} ${height}`}
        width={width}
        height={height}
      >
        <path
          className="home-ticket-seam-fill"
          d={`M 0 0 L ${xRight} 0 L ${xRight} ${yTopArc} A ${r} ${r} 0 0 0 ${xRight} ${yBotArc} L ${xRight} ${height} L 0 ${height} Z`}
        />
        {!borderless && (
          <path
            className="home-ticket-seam-stroke"
            d={`M ${xRight} 0 L ${xRight} ${yTopArc} A ${r} ${r} 0 0 0 ${xRight} ${yBotArc} L ${xRight} ${height}`}
            fill="none"
          />
        )}
      </svg>
    </div>
  );
});
