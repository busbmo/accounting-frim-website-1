import React, { useEffect, useRef, useState } from 'react';
import { FIRM, FOOTER_CONTENT } from '../config';
import { useInViewOnce } from '../hooks/useMotion';

type LegalDoc = 'privacy' | 'accessibility' | null;

interface FooterProps {
  onOpenStaffLogin?: () => void;
}

export const Footer: React.FC<FooterProps> = ({ onOpenStaffLogin }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const measureRef = useRef<HTMLSpanElement | null>(null);
  const [fontSize, setFontSize] = useState<number>(120);
  const [nameRef, nameInView] = useInViewOnce<HTMLDivElement>(false);
  const [openLegal, setOpenLegal] = useState<LegalDoc>(null);

  const firmUpper = FIRM.name.toUpperCase();
  const telHref = `tel:${FIRM.phone.replace(/[^+\d]/g, '')}`;

  useEffect(() => {
    const fitText = () => {
      const container = containerRef.current;
      const span = measureRef.current;
      if (!container || !span) return;

      const availableWidth = container.clientWidth;
      if (availableWidth <= 0) return;

      // Measure at a fixed 100px reference size so font scaling is exact
      span.style.fontSize = '100px';
      const measuredWidth = span.getBoundingClientRect().width;
      if (measuredWidth <= 0) return;

      const nextSize = Math.max(40, (availableWidth / measuredWidth) * 100);
      setFontSize(nextSize);
    };

    fitText();

    if (typeof document !== 'undefined' && document.fonts?.ready) {
      document.fonts.ready.then(fitText);
    }

    const observer = new ResizeObserver(() => {
      fitText();
    });

    if (containerRef.current) {
      observer.observe(containerRef.current);
    }

    return () => observer.disconnect();
  }, [firmUpper]);

  useEffect(() => {
    if (!openLegal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenLegal(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [openLegal]);

  return (
    <footer
      className="w-full bg-[#FFFFFF] text-[#091326]"
      style={{
        paddingTop: 'clamp(80px, 9.375vw, 180px)',
        paddingBottom: 'clamp(56px, 5.2083vw, 100px)',
      }}
    >
      <div className="page-container">
        {/* Top Metadata Row */}
        <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-6 type-body text-[#091326]">
          <div className="flex flex-col sm:flex-row sm:items-start gap-6 sm:gap-0">
            <div className="sm:w-[clamp(200px,14.0625vw,270px)] shrink-0">
              <div>
                <a
                  href={`mailto:${FIRM.email}`}
                  className="text-[#091326] no-underline hover:underline underline-offset-4"
                >
                  {FIRM.email}
                </a>
              </div>
              <div>
                <a
                  href={telHref}
                  className="text-[#091326] no-underline hover:underline underline-offset-4"
                >
                  {FIRM.phone}
                </a>
              </div>
            </div>

            <div>
              {FIRM.address.map((line, i) => (
                <div key={i}>{line}</div>
              ))}
            </div>
          </div>

          <div className="flex flex-col items-start md:items-end">
            <button
              type="button"
              onClick={() => setOpenLegal('privacy')}
              className="bg-transparent border-0 p-0 text-[#091326] type-body hover:underline underline-offset-4 cursor-pointer"
            >
              {FOOTER_CONTENT.privacyLabel}
            </button>
            <button
              type="button"
              onClick={() => setOpenLegal('accessibility')}
              className="bg-transparent border-0 p-0 text-[#091326] type-body hover:underline underline-offset-4 cursor-pointer"
            >
              {FOOTER_CONTENT.accessibilityLabel}
            </button>
            <a
              href="#staff-login"
              onClick={(e) => {
                if (onOpenStaffLogin) {
                  e.preventDefault();
                  onOpenStaffLogin();
                }
              }}
              className="text-[#091326] no-underline type-body hover:underline underline-offset-4"
            >
              Staff Login
            </a>
          </div>
        </div>

        {/* Giant Auto-Fit Firm Name */}
        <div
          ref={containerRef}
          className="relative w-full overflow-hidden"
          style={{ marginTop: 'clamp(40px, 3.6458vw, 70px)' }}
        >
          {/* Off-flow measurement span */}
          <span
            ref={measureRef}
            aria-hidden="true"
            className="absolute left-0 top-0 invisible pointer-events-none whitespace-nowrap font-bold tracking-[-0.03em] leading-[0.95]"
          >
            {firmUpper}
          </span>

          <div
            ref={nameRef}
            className={`anim-footer-name ${nameInView ? 'is-visible' : ''}`}
          >
            <div
              className="w-full font-bold uppercase text-[#091326] whitespace-nowrap tracking-[-0.03em] leading-[0.92] select-none"
              style={{ fontSize: `${fontSize}px` }}
            >
              {firmUpper}
            </div>
          </div>
        </div>

        {/* Copyright */}
        <div
          className="text-right text-[#091326]"
          style={{
            marginTop: 'clamp(28px, 2.8646vw, 55px)',
            fontSize: 'clamp(15px, 1.09375vw, 21px)',
          }}
        >
          © {FOOTER_CONTENT.copyrightYear} {FIRM.name}. All rights reserved.
        </div>
      </div>

      {/* Minimal Legal Information Modal */}
      {openLegal && (
        <div
          className="fixed inset-0 z-50 bg-[#091326]/60 flex items-center justify-center p-5"
          role="dialog"
          aria-modal="true"
          aria-labelledby="legal-modal-title"
          onClick={() => setOpenLegal(null)}
        >
          <div
            className="bg-[#FFFFFF] text-[#091326] border border-[#091326] w-full max-w-[640px] p-8 md:p-12"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 mb-6">
              <h3 id="legal-modal-title" className="type-h3 text-[#091326]">
                {openLegal === 'privacy'
                  ? FOOTER_CONTENT.privacyLabel
                  : FOOTER_CONTENT.accessibilityLabel}
              </h3>
              <button
                type="button"
                onClick={() => setOpenLegal(null)}
                aria-label="Close dialog"
                className="btn-base btn-secondary h-[44px] px-4 text-[16px]"
              >
                Close
              </button>
            </div>
            <p className="type-body text-[#5F6672]">
              {openLegal === 'privacy'
                ? `${FIRM.name} respects your privacy. Information submitted through our consultation forms is used solely to respond to your inquiry and is never sold or shared with third parties.`
                : `${FIRM.name} is committed to ensuring digital accessibility for all visitors. If you experience difficulty accessing any content on this website, please contact us at ${FIRM.email} or ${FIRM.phone}.`}
            </p>
          </div>
        </div>
      )}
    </footer>
  );
};
