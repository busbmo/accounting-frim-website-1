import React from 'react';
import { useInViewOnce } from '../hooks/useMotion';

interface MaskLinesProps {
  lines: string[];
  className?: string;
  as?: 'h1' | 'h2' | 'h3';
  immediate?: boolean;
  startDelayMs?: number;
}

export const MaskLines: React.FC<MaskLinesProps> = ({
  lines,
  className = '',
  as = 'h2',
  immediate = false,
  startDelayMs = 0,
}) => {
  const [ref, inView] = useInViewOnce<HTMLHeadingElement>(immediate);
  const Tag = as;

  return (
    <Tag ref={ref} className={className}>
      {lines.map((line, index) => (
        <span key={index} className="block overflow-hidden">
          <span
            className={`block anim-mask-line ${inView ? 'is-visible' : ''}`}
            style={{
              transitionDelay: `${startDelayMs + index * 110}ms`,
            }}
          >
            {line}
          </span>
        </span>
      ))}
    </Tag>
  );
};

interface RevealFadeProps {
  children: React.ReactNode;
  className?: string;
  immediate?: boolean;
  delayMs?: number;
  style?: React.CSSProperties;
}

export const RevealFade: React.FC<RevealFadeProps> = ({
  children,
  className = '',
  immediate = false,
  delayMs = 0,
  style,
}) => {
  const [ref, inView] = useInViewOnce<HTMLDivElement>(immediate);

  return (
    <div
      ref={ref}
      className={`anim-fade-up ${inView ? 'is-visible' : ''} ${className}`}
      style={{
        transitionDelay: `${delayMs}ms`,
        ...style,
      }}
    >
      {children}
    </div>
  );
};

interface DrawRuleProps {
  className?: string;
  color?: string;
  immediate?: boolean;
  delayMs?: number;
}

export const DrawRule: React.FC<DrawRuleProps> = ({
  className = '',
  color = '#091326',
  immediate = false,
  delayMs = 0,
}) => {
  const [ref, inView] = useInViewOnce<HTMLDivElement>(immediate);

  return (
    <div
      ref={ref}
      aria-hidden="true"
      className={`w-full h-[1px] anim-rule ${inView ? 'is-visible' : ''} ${className}`}
      style={{
        backgroundColor: color,
        transitionDelay: `${delayMs}ms`,
      }}
    />
  );
};

interface ClipVisualProps {
  children: React.ReactNode;
  className?: string;
  immediate?: boolean;
  delayMs?: number;
}

export const ClipVisual: React.FC<ClipVisualProps> = ({
  children,
  className = '',
  immediate = false,
  delayMs = 0,
}) => {
  const [ref, inView] = useInViewOnce<HTMLDivElement>(immediate);

  return (
    <div
      ref={ref}
      className={`relative anim-clip-box ${inView ? 'is-visible' : ''} ${className}`}
      style={{ transitionDelay: `${delayMs}ms` }}
    >
      {children}
    </div>
  );
};
