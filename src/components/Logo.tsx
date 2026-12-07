import React from 'react';

interface LogoMarkProps {
  className?: string;
  opacity?: number;
}

export const LogoMark: React.FC<LogoMarkProps> = ({ className = '', opacity = 1 }) => {
  return (
    <svg
      viewBox="0 0 72 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      style={{ opacity }}
      aria-hidden="true"
    >
      {/* Base hexagon in navy */}
      <polygon points="36,1 69,16 69,48 36,63 3,48 3,16" fill="#1E2947" />
      {/* Top-left facet */}
      <polygon points="36,1 3,16 32,29" fill="#1E2947" />
      {/* Top-right lighter blue-gray facet */}
      <polygon points="36,1 69,16 42,26" fill="#8D9BB2" />
      {/* Right-upper facet */}
      <polygon points="69,16 69,48 42,26" fill="#8D9BB2" opacity="0.72" />
      {/* Center-top facet */}
      <polygon points="36,1 42,26 32,29" fill="#1E2947" />
      {/* Left-lower darker facet */}
      <polygon points="3,16 3,48 32,29" fill="#141C33" />
      {/* Bottom-left darker facet */}
      <polygon points="3,48 36,63 32,29" fill="#141C33" />
      {/* Bottom-right navy facet */}
      <polygon points="36,63 69,48 42,26 32,29" fill="#1E2947" />
      {/* Deep bottom edge shadow facet */}
      <polygon points="36,63 69,48 46,43" fill="#141C33" />
      {/* Soft light circle highlight left of center */}
      <circle cx="25" cy="27" r="7.5" fill="#F5F7FA" />
    </svg>
  );
};

interface LogoProps {
  name: string;
}

export const Logo: React.FC<LogoProps> = ({ name }) => {
  const spaceIndex = name.indexOf(' ');
  const line1 = spaceIndex === -1 ? name : name.slice(0, spaceIndex);
  const line2 = spaceIndex === -1 ? '' : name.slice(spaceIndex + 1);

  return (
    <a
      href="#"
      aria-label={name}
      className="inline-flex items-center shrink-0 no-underline group"
      style={{ gap: 'clamp(10px, 0.8333vw, 16px)' }}
    >
      <LogoMark className="w-[clamp(44px,3.75vw,72px)] h-[clamp(39px,3.3333vw,64px)] shrink-0" />
      <span
        className="flex flex-col font-bold text-[#091326] tracking-[-0.01em] whitespace-nowrap"
        style={{
          fontSize: 'clamp(20px, 1.5625vw, 30px)',
          lineHeight: 'clamp(19px, 1.4583vw, 28px)',
        }}
      >
        <span>{line1}</span>
        {line2 && <span>{line2}</span>}
      </span>
    </a>
  );
};
