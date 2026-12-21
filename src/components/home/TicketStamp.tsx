import { memo, useState } from 'react';
import stampFreeImg from '../../assets/stamp-free.png';
import stampSitoImg from '../../assets/stamp-sito.png';

function FadeStampImage({
  className,
  src,
}: {
  className: string;
  src: string;
}) {
  const [isLoaded, setIsLoaded] = useState(false);

  return (
    <img
      ref={(node) => {
        if (node && node.complete && node.naturalWidth > 0 && !isLoaded) {
          setIsLoaded(true);
        }
      }}
      className={`${className} media-fade-img ${isLoaded ? 'media-fade-img-loaded' : ''}`.trim()}
      src={src}
      alt=""
      aria-hidden="true"
      draggable={false}
      loading="lazy"
      decoding="async"
      onLoad={() => setIsLoaded(true)}
    />
  );
}

export const FreeTrialStamp = memo(function FreeTrialStamp() {
  return <FadeStampImage className="home-pricing-stamp home-pricing-stamp-free" src={stampFreeImg} />;
});

export const FullSitoStamp = memo(function FullSitoStamp() {
  return <FadeStampImage className="home-pricing-stamp home-pricing-stamp-sito" src={stampSitoImg} />;
});
