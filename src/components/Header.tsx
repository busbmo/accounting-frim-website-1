import React, { useEffect, useState } from 'react';
import { FIRM } from '../config';
import { useScrollSpy } from '../hooks/useMotion';
import { Logo } from './Logo';

const NAV_ITEMS = [
  { id: 'services-nav', label: 'Services', href: '#services', sectionId: 'services' },
  { id: 'about-nav', label: 'About', href: '#why-trust-us', sectionId: 'why-trust-us' },
  { id: 'industries-nav', label: 'Industries', href: '#services', sectionId: 'services' },
  { id: 'contact-nav', label: 'Contact', href: '#contact', sectionId: 'contact' },
];

const SPY_SECTIONS = ['services', 'why-trust-us', 'contact'];

export const Header: React.FC = () => {
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [preferredServicesNav, setPreferredServicesNav] = useState<'services-nav' | 'industries-nav'>('services-nav');
  const activeSection = useScrollSpy(SPY_SECTIONS);

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 40);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [menuOpen]);

  const handleNavClick = (
    e: React.MouseEvent<HTMLAnchorElement>,
    item: (typeof NAV_ITEMS)[number]
  ) => {
    e.preventDefault();
    if (item.id === 'services-nav' || item.id === 'industries-nav') {
      setPreferredServicesNav(item.id);
    }
    setMenuOpen(false);
    const target = document.getElementById(item.sectionId);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const handleScrollToBooking = (e: React.MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault();
    setMenuOpen(false);
    const id = FIRM.bookingUrl.replace(/^#/, '');
    const target = document.getElementById(id);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const isNavItemActive = (item: (typeof NAV_ITEMS)[number]) => {
    if (!activeSection) return false;
    if (item.sectionId === 'services' && activeSection === 'services') {
      return item.id === preferredServicesNav;
    }
    return activeSection === item.sectionId;
  };

  return (
    <header
      className="sticky top-0 z-50 w-full bg-[#FFFFFF]"
      style={{
        borderBottom: scrolled
          ? '1px solid rgba(9, 19, 38, 0.12)'
          : '1px solid transparent',
        transition:
          'border-color 0.3s cubic-bezier(0.22, 1, 0.36, 1)',
      }}
    >
      <div
        className="page-container flex items-center justify-between"
        style={{
          height: scrolled
            ? 'clamp(64px, 4.5833vw, 88px)'
            : 'clamp(72px, 6.5625vw, 126px)',
          transition: 'height 0.3s cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      >
        {/* Left: Logo */}
        <Logo name={FIRM.name} />

        {/* Middle: Centered Desktop Navigation */}
        <nav
          aria-label="Primary"
          className="hidden lg:flex flex-1 items-center justify-center"
          style={{ gap: 'clamp(24px, 2.65625vw, 51px)' }}
        >
          {NAV_ITEMS.map((item) => {
            const active = isNavItemActive(item);
            return (
              <a
                key={item.id}
                href={item.href}
                onClick={(e) => handleNavClick(e, item)}
                className={`nav-link ${active ? 'is-active' : ''}`}
              >
                {item.label}
              </a>
            );
          })}
        </nav>

        {/* Right: Desktop Action Buttons */}
        <div
          className="hidden lg:flex items-center shrink-0"
          style={{ gap: 'clamp(10px, 0.8333vw, 16px)' }}
        >
          <a
            href={FIRM.portalUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="btn-base btn-header btn-secondary"
          >
            Client Portal
          </a>
          <a
            href={FIRM.bookingUrl}
            onClick={handleScrollToBooking}
            className="btn-base btn-header btn-primary"
          >
            Book a Call
          </a>
        </div>

        {/* Mobile / Tablet Controls (<1024px) */}
        <div className="flex lg:hidden items-center gap-3 shrink-0">
          <a
            href={FIRM.bookingUrl}
            onClick={handleScrollToBooking}
            className="btn-base btn-primary h-[44px] px-4 text-[15px]"
          >
            Book a Call
          </a>
          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-expanded={menuOpen}
            aria-controls="mobile-nav-panel"
            aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="w-[44px] h-[44px] flex flex-col items-center justify-center gap-[8px] bg-transparent border border-transparent cursor-pointer"
          >
            <span
              className="block w-[24px] h-[1px] bg-[#091326] transition-transform duration-300"
              style={{
                transform: menuOpen ? 'translateY(4.5px) rotate(45deg)' : 'none',
              }}
            />
            <span
              className="block w-[24px] h-[1px] bg-[#091326] transition-transform duration-300"
              style={{
                transform: menuOpen ? 'translateY(-4.5px) rotate(-45deg)' : 'none',
              }}
            />
          </button>
        </div>
      </div>

      {/* Mobile Slide-Down Panel */}
      <div
        id="mobile-nav-panel"
        aria-hidden={!menuOpen}
        className="lg:hidden overflow-hidden bg-[#FFFFFF] w-full"
        style={{
          maxHeight: menuOpen ? '480px' : '0px',
          opacity: menuOpen ? 1 : 0,
          borderBottom: menuOpen ? '1px solid #091326' : '1px solid transparent',
          transition:
            'max-height 0.35s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.35s cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      >
        <div className="page-container py-8 flex flex-col gap-6">
          <nav aria-label="Mobile" className="flex flex-col gap-4">
            {NAV_ITEMS.map((item) => (
              <a
                key={item.id}
                href={item.href}
                onClick={(e) => handleNavClick(e, item)}
                tabIndex={menuOpen ? 0 : -1}
                className="text-[32px] leading-[1.2] font-normal text-[#091326] w-fit"
              >
                {item.label}
              </a>
            ))}
          </nav>
          <div className="pt-2">
            <a
              href={FIRM.portalUrl}
              target="_blank"
              rel="noopener noreferrer"
              tabIndex={menuOpen ? 0 : -1}
              className="btn-base btn-header btn-secondary w-full"
            >
              Client Portal
            </a>
          </div>
        </div>
      </div>
    </header>
  );
};
