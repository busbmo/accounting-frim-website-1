import React from 'react';
import { REVIEWS, REVIEWS_HEADER } from '../config';
import { useInViewOnce } from '../hooks/useMotion';
import { DrawRule, MaskLines, RevealFade } from './MotionPrimitives';

interface ReviewRowProps {
  number: string;
  beforeHighlight: string;
  highlight: string;
  afterHighlight: string;
  author: string;
  rowIdx: number;
}

const ReviewRow: React.FC<ReviewRowProps> = ({
  number,
  beforeHighlight,
  highlight,
  afterHighlight,
  author,
  rowIdx,
}) => {
  const [ref, inView] = useInViewOnce<HTMLDivElement>(false);
  const delayMs = rowIdx * 150;

  return (
    <div ref={ref}>
      <div
        className={`review-indent-${rowIdx}`}
        style={{
          paddingTop: 'clamp(40px, 3.3333vw, 64px)',
          paddingBottom: 'clamp(56px, 5vw, 96px)',
        }}
      >
        <div
          className={`flex flex-col sm:flex-row items-start anim-staircase-row ${
            inView ? 'is-visible' : ''
          }`}
          style={{
            gap: 'clamp(20px, 7.5521vw, 145px)',
            transitionDelay: `${delayMs}ms`,
          }}
        >
          <div className="type-big-number shrink-0">{number}</div>

          <div className="min-w-0 flex-1 max-w-[980px]">
            <blockquote className="type-quote text-[#091326]">
              “{beforeHighlight}
              <span className="text-[#1E2947]">{highlight}</span>
              {afterHighlight}”
            </blockquote>
            <p
              className="type-author text-[#091326]"
              style={{ marginTop: 'clamp(16px, 1.25vw, 24px)' }}
            >
              {author}
            </p>
          </div>
        </div>
      </div>

      <DrawRule delayMs={delayMs + 200} />
    </div>
  );
};

export const Reviews: React.FC = () => {
  return (
    <section
      id="reviews"
      className="w-full bg-[#FFFFFF]"
      style={{
        paddingTop: 'clamp(72px, 6.7708vw, 130px)',
        paddingBottom: 'clamp(72px, 6.7708vw, 130px)',
      }}
    >
      <div className="page-container">
        <RevealFade>
          <p className="type-eyebrow text-[#091326] mb-[clamp(14px,1.25vw,24px)]">
            {REVIEWS_HEADER.eyebrow}
          </p>
        </RevealFade>
        <MaskLines
          as="h2"
          lines={REVIEWS_HEADER.headlineLines}
          className="type-h2 text-[#091326]"
        />

        <div style={{ marginTop: 'clamp(56px, 8.3333vw, 160px)' }}>
          <DrawRule />
          {REVIEWS.map((review, idx) => (
            <ReviewRow
              key={review.number}
              number={review.number}
              beforeHighlight={review.beforeHighlight}
              highlight={review.highlight}
              afterHighlight={review.afterHighlight}
              author={review.author}
              rowIdx={idx}
            />
          ))}
        </div>
      </div>
    </section>
  );
};
