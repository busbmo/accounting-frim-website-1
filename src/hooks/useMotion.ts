import { useEffect, useRef, useState } from 'react';

export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return reduced;
}

export function useInViewOnce<T extends HTMLElement = HTMLDivElement>(
  immediate = false
): [React.RefObject<T | null>, boolean] {
  const ref = useRef<T | null>(null);
  const reduced = useReducedMotion();
  const [inView, setInView] = useState<boolean>(immediate || reduced);

  useEffect(() => {
    if (reduced) {
      setInView(true);
      return;
    }

    if (immediate) {
      const raf = requestAnimationFrame(() => {
        setInView(true);
      });
      return () => cancelAnimationFrame(raf);
    }

    const el = ref.current;
    if (!el) return;

    const checkRect = () => {
      const rect = el.getBoundingClientRect();
      if (rect.height > 0 && rect.top < window.innerHeight * 0.95 && rect.bottom > 0) {
        setInView(true);
        return true;
      }
      return false;
    };

    if (checkRect()) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setInView(true);
            observer.disconnect();
            break;
          }
        }
      },
      { threshold: 0 }
    );

    const onScrollOrResize = () => {
      if (checkRect()) {
        observer.disconnect();
        window.removeEventListener('scroll', onScrollOrResize);
        window.removeEventListener('resize', onScrollOrResize);
      }
    };

    observer.observe(el);
    window.addEventListener('scroll', onScrollOrResize, { passive: true });
    window.addEventListener('resize', onScrollOrResize, { passive: true });
    return () => {
      observer.disconnect();
      window.removeEventListener('scroll', onScrollOrResize);
      window.removeEventListener('resize', onScrollOrResize);
    };
  }, [immediate, reduced]);

  return [ref, inView];
}

export function useScrollSpy(sectionIds: string[]): string | null {
  const [activeId, setActiveId] = useState<string | null>(null);

  useEffect(() => {
    const updateActive = () => {
      const triggerY = window.scrollY + window.innerHeight * 0.35;
      let current: string | null = null;

      for (const id of sectionIds) {
        const el = document.getElementById(id);
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        const top = rect.top + window.scrollY;
        if (triggerY >= top) {
          current = id;
        }
      }

      setActiveId(current);
    };

    updateActive();
    window.addEventListener('scroll', updateActive, { passive: true });
    window.addEventListener('resize', updateActive, { passive: true });
    return () => {
      window.removeEventListener('scroll', updateActive);
      window.removeEventListener('resize', updateActive);
    };
  }, [sectionIds]);

  return activeId;
}

export interface HeroParallaxState {
  imageY: number;
  frameY: number;
  active: boolean;
}

export function useHeroParallax(
  heroRef: React.RefObject<HTMLElement | null>
): HeroParallaxState {
  const reduced = useReducedMotion();
  const [state, setState] = useState<HeroParallaxState>({
    imageY: 0,
    frameY: 0,
    active: !reduced,
  });

  useEffect(() => {
    if (reduced) {
      setState({ imageY: 0, frameY: 0, active: false });
      return;
    }

    let rafId = 0;

    const update = () => {
      rafId = 0;
      const el = heroRef.current;
      if (!el) return;

      const rect = el.getBoundingClientRect();
      const scrollDistance = Math.max(1, rect.height);
      const progress = Math.min(1, Math.max(0, window.scrollY / scrollDistance));
      const isDesktop = window.innerWidth >= 1280;

      setState({
        imageY: progress * 48,
        frameY: isDesktop ? progress * -18 : 0,
        active: true,
      });
    };

    const onScrollOrResize = () => {
      if (!rafId) {
        rafId = requestAnimationFrame(update);
      }
    };

    update();
    window.addEventListener('scroll', onScrollOrResize, { passive: true });
    window.addEventListener('resize', onScrollOrResize, { passive: true });
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', onScrollOrResize);
      window.removeEventListener('resize', onScrollOrResize);
    };
  }, [heroRef, reduced]);

  return state;
}

export interface ServicesParallaxState {
  cardOffsets: number[];
  imageY: number;
  active: boolean;
}

export function useParallaxCards(
  sectionRef: React.RefObject<HTMLElement | null>,
  speeds: number[],
  maxCardOffset = 18
): ServicesParallaxState {
  const reduced = useReducedMotion();
  const [state, setState] = useState<ServicesParallaxState>(() => ({
    cardOffsets: speeds.map(() => 0),
    imageY: 0,
    active: !reduced,
  }));

  useEffect(() => {
    if (reduced) {
      setState({
        cardOffsets: speeds.map(() => 0),
        imageY: 0,
        active: false,
      });
      return;
    }

    let rafId = 0;

    const update = () => {
      rafId = 0;
      const el = sectionRef.current;
      if (!el) return;

      const rect = el.getBoundingClientRect();
      const viewportCenter = window.innerHeight / 2;
      const sectionCenter = rect.top + rect.height / 2;
      const delta = sectionCenter - viewportCenter;
      const isMultiColumn = window.innerWidth >= 1280;

      const cardOffsets = isMultiColumn
        ? speeds.map((speed) => {
            const raw = delta * speed;
            return Math.max(-maxCardOffset, Math.min(maxCardOffset, raw));
          })
        : speeds.map(() => 0);

      const rawImageY = delta * -0.035;
      const imageY = Math.max(-16, Math.min(16, rawImageY));

      setState({
        cardOffsets,
        imageY,
        active: true,
      });
    };

    const onScroll = () => {
      if (!rafId) {
        rafId = requestAnimationFrame(update);
      }
    };

    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [maxCardOffset, reduced, sectionRef, speeds]);

  return state;
}
