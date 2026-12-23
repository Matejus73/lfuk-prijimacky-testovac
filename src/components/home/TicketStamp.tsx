import { memo, useEffect, useRef, useState } from 'react';
import stampFreeImg from '../../assets/stamp-free.webp';
import stampSitoImg from '../../assets/stamp-sito.webp';

function FadeStampImage({
  className,
  src,
}: {
  className: string;
  src: string;
}) {
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  const isLoaded = loadedSrc === src;

  useEffect(() => {
    const node = imgRef.current;
    if (node && node.complete && node.naturalWidth > 0) {
      setLoadedSrc(src);
    }
  }, [src]);

  return (
    <img
      ref={imgRef}
      className={`${className} media-fade-img ${isLoaded ? 'media-fade-img-loaded' : ''}`.trim()}
      src={src}
      alt=""
      aria-hidden="true"
      draggable={false}
      loading="lazy"
      decoding="async"
      onLoad={() => setLoadedSrc(src)}
    />
  );
}

export const FreeTrialStamp = memo(function FreeTrialStamp() {
  return (
    <FadeStampImage className="home-pricing-stamp home-pricing-stamp-free" src={stampFreeImg} />
  );
});

export const FullSitoStamp = memo(function FullSitoStamp() {
  return (
    <FadeStampImage className="home-pricing-stamp home-pricing-stamp-sito" src={stampSitoImg} />
  );
});
