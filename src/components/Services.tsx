import React, { useMemo, useRef } from 'react';
import {
  PRICING_PLANS,
  SERVICE_CARDS,
  SERVICES_HEADER,
  SERVICES_STYLE,
} from '../config';
import { useParallaxCards } from '../hooks/useMotion';
import { ClipVisual, DrawRule, MaskLines, RevealFade } from './MotionPrimitives';
import { PlaceholderImage } from './PlaceholderImage';

export const Services: React.FC = () => {
  const sectionRef = useRef<HTMLElement | null>(null);
  const speeds = useMemo(() => [-0.025, 0.015, 0.055], []);
  const { cardOffsets, imageY, active: parallaxActive } = useParallaxCards(
    sectionRef,
    speeds,
    18
  );

  const scrollToSection = (e: React.MouseEvent<HTMLAnchorElement>, id: string) => {
    e.preventDefault();
    const target = document.getElementById(id);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <section
      id="services"
      ref={sectionRef}
      className="w-full bg-[#E6E7E9]"
      style={{
        paddingTop: 'clamp(56px, 5.3646vw, 103px)',
        paddingBottom: 'clamp(48px, 3.3333vw, 64px)',
      }}
    >
      <div className="page-container">
        {/* Header Row */}
        <div className="flex flex-col lg:flex-row lg:items-end">
          <div className="lg:w-[61%]">
            <RevealFade>
              <p className="type-eyebrow text-[#091326] mb-[clamp(14px,1.25vw,24px)]">
                {SERVICES_HEADER.eyebrow}
              </p>
            </RevealFade>
            <MaskLines
              as="h2"
              lines={SERVICES_HEADER.headlineLines}
              className="type-h2 text-[#091326]"
            />
          </div>

          <div className="lg:w-[39%] mt-6 lg:mt-0">
            <RevealFade delayMs={180}>
              <p
                className="text-[#091326]"
                style={{
                  fontSize: 'clamp(17px, 1.1458vw, 22px)',
                  lineHeight: 'clamp(24px, 1.5625vw, 30px)',
                }}
              >
                {SERVICES_HEADER.description}
              </p>
            </RevealFade>
          </div>
        </div>

        {/* Cards Row (Style A = Service Cards, Style B = Pricing Packages) */}
        <div
          className="grid grid-cols-1 xl:grid-cols-3 items-stretch"
          style={{
            marginTop: 'clamp(40px, 4.1667vw, 80px)',
            gap: 'clamp(28px, 4.8958vw, 94px)',
          }}
        >
          {SERVICES_STYLE === 'A' &&
            SERVICE_CARDS.map((card, idx) => (
              <article
                key={card.id}
                className="service-card-wrap flex flex-col bg-[#FFFFFF]"
                style={
                  parallaxActive
                    ? {
                        transform: `translate3d(0, ${cardOffsets[idx]}px, 0)`,
                        willChange: 'transform',
                      }
                    : undefined
                }
              >
                <ClipVisual immediate delayMs={idx * 120} className="w-full aspect-square">
                  <PlaceholderImage
                    src={card.image}
                    alt={card.imageAlt}
                    className="w-full aspect-square"
                    imgClassName="anim-clip-img service-card-img"
                    parallaxY={imageY}
                    parallaxActive={parallaxActive}
                    parallaxScale={1.06}
                  />
                </ClipVisual>

                <div
                  className="flex-1 flex flex-col justify-between bg-[#FFFFFF]"
                  style={{
                    padding:
                      'clamp(24px, 1.9792vw, 38px) clamp(24px, 1.9792vw, 38px) clamp(28px, 2.2917vw, 44px)',
                  }}
                >
                  <div>
                    <h3 className="type-h3 text-[#091326]">{card.title}</h3>
                    <ul
                      className="flex flex-col gap-3"
                      style={{ marginTop: 'clamp(16px, 1.25vw, 24px)' }}
                    >
                      {card.bullets.map((bullet, bIdx) => (
                        <li
                          key={bIdx}
                          className="flex items-start text-[#091326] type-body"
                          style={{ gap: '12px' }}
                        >
                          <span
                            className="inline-block w-[14px] h-[1px] bg-[#091326] shrink-0"
                            style={{ marginTop: '0.7em' }}
                            aria-hidden="true"
                          />
                          <span>{bullet}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div style={{ marginTop: 'clamp(20px, 1.6667vw, 32px)' }}>
                    <a
                      href="#contact"
                      onClick={(e) => scrollToSection(e, 'contact')}
                      className="btn-base btn-card btn-primary"
                    >
                      {card.ctaLabel}
                    </a>
                  </div>
                </div>
              </article>
            ))}

          {SERVICES_STYLE === 'B' &&
            PRICING_PLANS.map((plan, idx) => {
              const isFeatured = plan.featured;
              return (
                <article
                  key={plan.id}
                  className={`flex flex-col justify-between ${
                    isFeatured
                      ? 'bg-[#1E2947] text-[#FFFFFF]'
                      : 'bg-[#FFFFFF] text-[#091326]'
                  }`}
                  style={{
                    padding:
                      'clamp(28px, 2.2917vw, 44px) clamp(24px, 1.9792vw, 38px)',
                    ...(parallaxActive
                      ? {
                          transform: `translate3d(0, ${cardOffsets[idx]}px, 0)`,
                          willChange: 'transform',
                        }
                      : {}),
                  }}
                >
                  <RevealFade delayMs={idx * 100}>
                    <div>
                      <h3 className="type-h3">{plan.name}</h3>

                      <div
                        className="flex items-baseline gap-2"
                        style={{ marginTop: 'clamp(18px, 1.4583vw, 28px)' }}
                      >
                        <span
                          className="font-bold leading-none tabular-nums"
                          style={{ fontSize: 'clamp(52px, 5vw, 96px)' }}
                        >
                          {plan.price}
                        </span>
                        <span
                          className="type-body"
                          style={{
                            color: isFeatured
                              ? 'rgba(255, 255, 255, 0.75)'
                              : '#5F6672',
                          }}
                        >
                          {plan.period}
                        </span>
                      </div>

                      <div
                        className="w-full h-[1px]"
                        style={{
                          marginTop: 'clamp(20px, 1.6667vw, 32px)',
                          marginBottom: 'clamp(20px, 1.6667vw, 32px)',
                          backgroundColor: isFeatured
                            ? 'rgba(255, 255, 255, 0.35)'
                            : '#091326',
                        }}
                        aria-hidden="true"
                      />

                      <p
                        className="type-eyebrow"
                        style={{
                          color: isFeatured
                            ? 'rgba(255, 255, 255, 0.8)'
                            : '#091326',
                        }}
                      >
                        {plan.eyebrow}
                      </p>

                      <ul
                        className="flex flex-col gap-3"
                        style={{ marginTop: 'clamp(16px, 1.25vw, 24px)' }}
                      >
                        {plan.bullets.map((bullet, bIdx) => (
                          <li
                            key={bIdx}
                            className="flex items-start type-body"
                            style={{ gap: '12px' }}
                          >
                            <span
                              className="inline-block w-[14px] h-[1px] shrink-0"
                              style={{
                                marginTop: '0.7em',
                                backgroundColor: isFeatured
                                  ? '#FFFFFF'
                                  : '#091326',
                              }}
                              aria-hidden="true"
                            />
                            <span>{bullet}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </RevealFade>

                  <div style={{ marginTop: 'clamp(28px, 2.0833vw, 40px)' }}>
                    <a
                      href="#contact"
                      onClick={(e) => scrollToSection(e, 'contact')}
                      className={`btn-base btn-card ${
                        isFeatured ? 'btn-white' : 'btn-primary'
                      }`}
                    >
                      {plan.ctaLabel}
                    </a>
                  </div>
                </article>
              );
            })}
        </div>

        {/* Bottom Rule */}
        <div style={{ marginTop: 'clamp(36px, 3.0208vw, 58px)' }}>
          <DrawRule />
        </div>
      </div>
    </section>
  );
};
