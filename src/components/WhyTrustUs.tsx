import React from 'react';
import { PROCESS_HEADER, PROCESS_STEPS } from '../config';
import { useInViewOnce } from '../hooks/useMotion';
import { DrawRule, MaskLines, RevealFade } from './MotionPrimitives';

interface StaircaseStepRowProps {
  index: string;
  title: string;
  description: string;
  stepIdx: number;
  isLast: boolean;
}

const StaircaseStepRow: React.FC<StaircaseStepRowProps> = ({
  index,
  title,
  description,
  stepIdx,
  isLast,
}) => {
  const [ref, inView] = useInViewOnce<HTMLDivElement>(false);
  const delayMs = stepIdx * 150;

  return (
    <div
      ref={ref}
      className={`step-indent-${stepIdx}`}
      style={{
        marginBottom: isLast ? '0px' : 'clamp(48px, 5.9375vw, 114px)',
      }}
    >
      <div
        className={`anim-staircase-row ${inView ? 'is-visible' : ''}`}
        style={{ transitionDelay: `${delayMs}ms` }}
      >
        <div
          className="flex items-baseline"
          style={{ gap: 'clamp(14px, 1.25vw, 24px)' }}
        >
          <span className="type-index text-[#091326] shrink-0">{index}</span>
          <h3 className="type-step-title text-[#091326]">{title}</h3>
        </div>

        <p
          className="type-body text-[#5F6672] max-w-[660px]"
          style={{ marginTop: 'clamp(16px, 1.5625vw, 30px)' }}
        >
          {description}
        </p>
      </div>

      <div style={{ marginTop: 'clamp(24px, 2.6042vw, 50px)' }}>
        <DrawRule delayMs={delayMs + 200} />
      </div>
    </div>
  );
};

export const WhyTrustUs: React.FC = () => {
  return (
    <section
      id="why-trust-us"
      className="w-full bg-[#FFFFFF]"
      style={{
        paddingTop: 'clamp(56px, 4.8438vw, 93px)',
        paddingBottom: 'clamp(72px, 6.7708vw, 130px)',
      }}
    >
      <div className="page-container">
        <RevealFade>
          <p className="type-eyebrow text-[#091326] mb-[clamp(14px,1.25vw,24px)]">
            {PROCESS_HEADER.eyebrow}
          </p>
        </RevealFade>
        <MaskLines
          as="h2"
          lines={PROCESS_HEADER.headlineLines}
          className="type-h2 text-[#091326]"
        />

        <div style={{ marginTop: 'clamp(56px, 7.5521vw, 145px)' }}>
          {PROCESS_STEPS.map((step, idx) => (
            <StaircaseStepRow
              key={step.index}
              index={step.index}
              title={step.title}
              description={step.description}
              stepIdx={idx}
              isLast={idx === PROCESS_STEPS.length - 1}
            />
          ))}
        </div>
      </div>
    </section>
  );
};
