import React, { useRef, useState } from 'react';
import { FIRM, HERO_CONTENT, HERO_VISUAL, STAT, TRUST_LABELS } from '../config';
import { useHeroParallax } from '../hooks/useMotion';
import { ClipVisual, DrawRule, MaskLines, RevealFade } from './MotionPrimitives';
import { PlaceholderImage } from './PlaceholderImage';

const HeroVisualVariantB: React.FC = () => {
  return (
    <div
      className="w-full h-full bg-[#1E2947] text-[#FFFFFF] flex flex-col justify-end"
      style={{
        padding: 'clamp(28px, 2.9167vw, 56px)',
        minHeight: 'clamp(360px, 39.5833vw, 760px)',
      }}
    >
      <div>
        <div
          className="font-bold leading-none tabular-nums"
          style={{ fontSize: 'clamp(72px, 10.4167vw, 200px)' }}
        >
          {STAT.value}
        </div>
        <div
          className="font-normal mt-4"
          style={{ fontSize: 'clamp(20px, 1.4583vw, 28px)', lineHeight: 1.25 }}
        >
          {STAT.label}
        </div>
        <div
          className="w-full h-[1px] my-6"
          style={{ backgroundColor: 'rgba(255, 255, 255, 0.3)' }}
          aria-hidden="true"
        />
        <div
          style={{
            fontSize: 'clamp(15px, 1.0417vw, 20px)',
            color: 'rgba(255, 255, 255, 0.8)',
          }}
        >
          {STAT.caption}
        </div>
      </div>
    </div>
  );
};

const HeroVisualVariantC: React.FC = () => {
  const [selectedOption, setSelectedOption] = useState<string>(
    HERO_CONTENT.miniForm.options[0].id
  );
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = email.trim();
    if (!trimmed || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setError('Please enter a valid email address.');
      return;
    }
    setError('');
    setSubmitted(true);
  };

  return (
    <div
      className="w-full h-full bg-[#E6E7E9] text-[#091326] flex flex-col justify-between"
      style={{
        padding: 'clamp(24px, 2.9167vw, 56px)',
        minHeight: 'clamp(360px, 39.5833vw, 760px)',
      }}
    >
      {submitted ? (
        <div className="my-auto">
          <h3 className="type-h3 text-[#091326]">
            {HERO_CONTENT.miniForm.successMessage}
          </h3>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="flex flex-col h-full justify-between gap-6">
          <div>
            <h3 className="type-h3 text-[#091326] mb-6">
              {HERO_CONTENT.miniForm.heading}
            </h3>
            <div className="flex flex-col gap-3" role="radiogroup" aria-label="Service selection">
              {HERO_CONTENT.miniForm.options.map((opt) => {
                const isSelected = selectedOption === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    onClick={() => setSelectedOption(opt.id)}
                    className={`w-full text-left border border-[#091326] px-5 py-4 type-body transition-colors duration-300 cursor-pointer flex items-center gap-3 ${
                      isSelected
                        ? 'bg-[#1E2947] text-[#FFFFFF] border-[#1E2947]'
                        : 'bg-transparent text-[#091326] hover:bg-[#FFFFFF]'
                    }`}
                  >
                    <span className="type-index">{opt.index}</span>
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-col gap-4">
            <div>
              <label htmlFor="hero-mini-email" className="sr-only">
                Email address
              </label>
              <input
                id="hero-mini-email"
                type="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (error) setError('');
                }}
                placeholder={HERO_CONTENT.miniForm.emailPlaceholder}
                className="w-full h-[64px] px-4 bg-[#FFFFFF] border border-[#091326] text-[#091326] placeholder:text-[#5F6672] type-body focus:outline-none focus:border-[#1E2947]"
                required
              />
              {error && (
                <p className="mt-2 text-[15px] text-[#091326] font-medium" role="alert">
                  {error}
                </p>
              )}
            </div>
            <button
              type="submit"
              className="btn-base btn-card btn-primary w-full"
            >
              {HERO_CONTENT.miniForm.submitLabel}
            </button>
          </div>
        </form>
      )}
    </div>
  );
};

export const Hero: React.FC = () => {
  const heroRef = useRef<HTMLElement | null>(null);
  const { imageY, frameY, active: parallaxActive } = useHeroParallax(heroRef);

  const handleBookClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault();
    const target = document.getElementById('contact');
    if (target) {
      target.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <section
      ref={heroRef}
      className="bg-[#FFFFFF] w-full"
      style={{
        paddingTop: 'clamp(24px, 2.0833vw, 40px)',
        paddingBottom: 'clamp(40px, 3.4896vw, 67px)',
      }}
    >
      <div className="page-container">
        {/* Block 2: Full-width Editorial Hero matching reference screenshot */}
        <div className="flex flex-col items-start">
          <RevealFade immediate delayMs={0}>
            <p className="type-eyebrow text-[#091326]">
              {FIRM.name} / EST. {FIRM.est}
            </p>
          </RevealFade>

          <div
            className="w-full"
            style={{ marginTop: 'clamp(16px, 1.4583vw, 28px)' }}
          >
            <MaskLines
              as="h1"
              immediate
              startDelayMs={100}
              lines={HERO_CONTENT.headlineLines}
              className="type-h1 text-[#091326]"
            />
          </div>

          <div
            className="w-full flex flex-col md:flex-row md:items-center md:justify-between gap-6"
            style={{ marginTop: 'clamp(24px, 2.2917vw, 44px)' }}
          >
            <RevealFade immediate delayMs={450}>
              <p className="type-hero-sentence text-[#091326]">
                {HERO_CONTENT.sentence}
              </p>
            </RevealFade>

            <RevealFade immediate delayMs={550} className="shrink-0">
              <a
                href="#contact"
                onClick={handleBookClick}
                className="btn-base btn-hero btn-primary"
              >
                {HERO_CONTENT.ctaLabel}
              </a>
            </RevealFade>
          </div>

          {/* Full-width Swappable Hero Visual (A, B, or C) */}
          <div
            className="w-full"
            style={{
              marginTop: 'clamp(28px, 2.5vw, 48px)',
              ...(parallaxActive
                ? {
                    transform: `translate3d(0, ${frameY}px, 0)`,
                    willChange: 'transform',
                  }
                : {}),
            }}
          >
            <ClipVisual
              immediate
              delayMs={300}
              className={`w-full ${
                HERO_VISUAL === 'A'
                  ? 'h-[clamp(260px,34.5vw,660px)]'
                  : 'min-h-[clamp(340px,28vw,520px)]'
              }`}
            >
              {HERO_VISUAL === 'A' && (
                <PlaceholderImage
                  src="/src/assets/images/hero_wide_desk_1796503583610.jpg"
                  alt={HERO_CONTENT.imageAlt}
                  className="w-full h-full"
                  imgClassName="anim-clip-img"
                  parallaxY={imageY}
                  parallaxActive={parallaxActive}
                  parallaxScale={1.08}
                />
              )}
              {HERO_VISUAL === 'B' && <HeroVisualVariantB />}
              {HERO_VISUAL === 'C' && <HeroVisualVariantC />}
            </ClipVisual>
          </div>
        </div>

        {/* Block 3: Trust Bar */}
        <div style={{ marginTop: 'clamp(40px, 4.1667vw, 80px)' }}>
          <DrawRule />
          <div
            className="grid grid-cols-2 gap-x-6 gap-y-4 md:flex md:items-center md:justify-between"
            style={{ marginTop: 'clamp(24px, 2.5vw, 48px)' }}
          >
            {TRUST_LABELS.map((label) => (
              <span
                key={label}
                className="uppercase font-normal text-[#091326] tracking-[0.02em]"
                style={{ fontSize: 'clamp(13px, 1.0417vw, 20px)', lineHeight: 1.2 }}
              >
                {label}
              </span>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};
