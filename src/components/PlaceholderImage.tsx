import React, { useEffect, useState } from 'react';
import { LogoMark } from './Logo';

interface PlaceholderImageProps {
  src: string;
  alt: string;
  className?: string;
  imgClassName?: string;
  parallaxY?: number;
  parallaxActive?: boolean;
  parallaxScale?: number;
}

export const PlaceholderImage: React.FC<PlaceholderImageProps> = ({
  src,
  alt,
  className = '',
  imgClassName = '',
  parallaxY = 0,
  parallaxActive = false,
  parallaxScale = 1.08,
}) => {
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setHasError(false);
  }, [src]);

  const innerStyle: React.CSSProperties | undefined = parallaxActive
    ? {
        transform: `translate3d(0, ${parallaxY}px, 0) scale(${parallaxScale})`,
        willChange: 'transform',
      }
    : undefined;

  return (
    <div className={`relative overflow-hidden bg-[#E6E7E9] ${className}`}>
      <div className="absolute inset-0 w-full h-full" style={innerStyle}>
        {/* Fallback block shown behind image or when image is missing */}
        <div
          className="absolute inset-0 flex items-center justify-center bg-[#E6E7E9]"
          aria-hidden={!hasError}
        >
          <LogoMark
            className="w-[clamp(56px,5vw,96px)] h-[clamp(50px,4.4444vw,85px)]"
            opacity={0.15}
          />
        </div>

        {!hasError && (
          <img
            src={src}
            alt={alt}
            referrerPolicy="no-referrer"
            onError={() => setHasError(true)}
            className={`relative z-10 w-full h-full object-cover ${imgClassName}`}
          />
        )}
      </div>
    </div>
  );
};
