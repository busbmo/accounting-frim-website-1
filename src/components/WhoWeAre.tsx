import React, { useMemo, useRef } from 'react';
import { WHO_WE_ARE } from '../config';
import { useParallaxCards } from '../hooks/useMotion';
import { ClipVisual, MaskLines, RevealFade } from './MotionPrimitives';
import { PlaceholderImage } from './PlaceholderImage';

export const WhoWeAre: React.FC = () => {
  const sectionRef = useRef<HTMLElement | null>(null);
  const speeds = useMemo(() => [0], []);
  const { imageY, active: parallaxActive } = useParallaxCards(sectionRef, speeds, 16);

  const handleCtaClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault();
    const target = document.getElementById('reviews');
    if (target) {
      target.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <section
      id="who-we-are"
      ref={sectionRef}
      className="w-full bg-[#1E2947] text-[#FFFFFF]"
      style={{
        paddingTop: 'clamp(72px, 7.2vw, 138px)',
        paddingBottom: 'clamp(72px, 7.2vw, 138px)',
      }}
    >
      <div className="page-container">
        <div
          className="grid grid-cols-1 lg:grid-cols-[44fr_56fr] items-center"
          style={{ gap: 'clamp(36px, 4.6875vw, 90px)' }}
        >
          {/* Left Column: Square Editorial Photo */}
          <ClipVisual immediate className="w-full aspect-square">
            <PlaceholderImage
              src={WHO_WE_ARE.image}
              alt={WHO_WE_ARE.imageAlt}
              className="w-full aspect-square"
              imgClassName="anim-clip-img"
              parallaxY={imageY}
              parallaxActive={parallaxActive}
              parallaxScale={1.06}
            />
          </ClipVisual>

          {/* Right Column: Eyebrow, H2, Copy, White CTA */}
          <div className="flex flex-col items-start">
            <RevealFade>
              <p className="type-eyebrow text-[#FFFFFF] mb-[clamp(14px,1.25vw,24px)]">
                {WHO_WE_ARE.eyebrow}
              </p>
            </RevealFade>

            <MaskLines
              as="h2"
              lines={WHO_WE_ARE.headlineLines}
              className="type-h2-contact text-[#FFFFFF]"
            />

            <RevealFade
              delayMs={180}
              style={{ marginTop: 'clamp(22px, 1.875vw, 36px)' }}
            >
              <p
                className="type-body max-w-[620px]"
                style={{ color: 'rgba(255, 255, 255, 0.85)' }}
              >
                {WHO_WE_ARE.description}
              </p>
            </RevealFade>

            <RevealFade
              delayMs={280}
              style={{ marginTop: 'clamp(28px, 2.5vw, 48px)' }}
            >
              <a
                href="#reviews"
                onClick={handleCtaClick}
                className="btn-base btn-hero btn-white"
              >
                {WHO_WE_ARE.ctaLabel}
              </a>
            </RevealFade>
          </div>
        </div>
      </div>
    </section>
  );
};
