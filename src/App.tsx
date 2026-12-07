import { useEffect, useState } from 'react';
import { AdminSection } from './components/AdminSection';
import { ChatBot, type ContactPrefillPayload } from './components/ChatBot';
import { ContactFaq } from './components/ContactFaq';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Footer } from './components/Footer';
import { Header } from './components/Header';
import { Hero } from './components/Hero';
import { Reviews } from './components/Reviews';
import { ScrollProgressBar } from './components/ScrollProgressBar';
import { Services } from './components/Services';
import { WhoWeAre } from './components/WhoWeAre';
import { WhyTrustUs } from './components/WhyTrustUs';

function isStaffRouteActive(): boolean {
  if (typeof window === 'undefined') return false;
  const hash = window.location.hash.toLowerCase();
  const path = window.location.pathname.toLowerCase();
  return (
    hash === '#staff-login' ||
    hash === '#admin-login' ||
    path === '/admin' ||
    path === '/staff-login'
  );
}

export default function App() {
  const [contactPrefill, setContactPrefill] =
    useState<ContactPrefillPayload | null>(null);
  const [isStaffPortal, setIsStaffPortal] = useState<boolean>(() =>
    isStaffRouteActive()
  );

  // Enforce HTTPS on non-local origins
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const host = window.location.hostname;
    const isLocal =
      host === 'localhost' || host === '127.0.0.1' || host === '0.0.0.0';
    if (window.location.protocol === 'http:' && !isLocal) {
      window.location.replace(
        `https://${window.location.host}${window.location.pathname}${window.location.search}${window.location.hash}`
      );
    }
  }, []);

  // Keep Staff Login route in sync with URL hash or direct /admin bookmark
  useEffect(() => {
    const syncRoute = () => {
      setIsStaffPortal(isStaffRouteActive());
    };
    window.addEventListener('hashchange', syncRoute);
    window.addEventListener('popstate', syncRoute);
    return () => {
      window.removeEventListener('hashchange', syncRoute);
      window.removeEventListener('popstate', syncRoute);
    };
  }, []);

  const openStaffPortal = () => {
    if (window.location.hash !== '#staff-login') {
      window.location.hash = 'staff-login';
    }
    setIsStaffPortal(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const exitStaffPortal = () => {
    if (
      window.location.pathname === '/admin' ||
      window.location.pathname === '/staff-login'
    ) {
      window.history.pushState(null, '', '/');
    } else if (window.location.hash) {
      window.history.pushState(null, '', window.location.pathname || '/');
    }
    setIsStaffPortal(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <ErrorBoundary>
      <div className="min-h-screen bg-[#FFFFFF] text-[#091326]">
        <ScrollProgressBar />
        {isStaffPortal ? (
          <>
            <main>
              <AdminSection onBackToSite={exitStaffPortal} />
            </main>
            <Footer onOpenStaffLogin={openStaffPortal} />
          </>
        ) : (
          <>
            <Header />
            <main>
              <Hero />
              <Services />
              <WhyTrustUs />
              <WhoWeAre />
              <Reviews />
              <ContactFaq prefill={contactPrefill} />
            </main>
            <Footer onOpenStaffLogin={openStaffPortal} />
            <ChatBot onOpenBookingForm={setContactPrefill} />
          </>
        )}
      </div>
    </ErrorBoundary>
  );
}
