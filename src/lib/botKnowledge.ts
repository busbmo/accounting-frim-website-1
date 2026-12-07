import { FIRM, SERVICES_STYLE } from '../config';

export type ActionButtonType =
  | 'start-booking'
  | 'open-form'
  | 'view-saved'
  | 'call'
  | 'portal'
  | 'directions';

export interface BotAction {
  type: ActionButtonType;
  label: string;
  href?: string;
  external?: boolean;
}

export interface BotResponse {
  text: string;
  actions?: BotAction[];
  quickReplies?: string[];
  startBooking?: boolean;
  isUnknown?: boolean;
}

export type BookingStep = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export interface BookingDraft {
  name?: string;
  service?: string;
  businessType?: string;
  day?: string;
  time?: string;
  email?: string;
  phone?: string;
}

export const INITIAL_QUICK_REPLIES = [
  '(01) Our services',
  '(02) Pricing',
  '(03) Contact & location',
  '(04) Book a free consultation',
];

export const BOOKING_CHIPS: Record<BookingStep, string[]> = {
  1: [],
  2: ['Tax Prep', 'Monthly Bookkeeping', 'Business Advisory', 'Not sure yet'],
  3: ['Sole proprietor', 'Small business', 'Startup', 'Non-profit', 'Other'],
  4: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Any weekday'],
  5: ['Morning', 'Afternoon'],
  6: [],
  7: [],
};

export function getBookingQuestion(step: BookingStep, name?: string): string {
  switch (step) {
    case 1:
      return "What's your first name?";
    case 2:
      return `Thanks, ${name || 'there'}. What do you need help with? Tax Prep, Monthly Bookkeeping, or Business Advisory?`;
    case 3:
      return 'Which describes you best?';
    case 4:
      return 'Which day works best for a call? Any weekday is fine.';
    case 5:
      return 'Please choose either Morning or Afternoon for your call.';
    case 6:
      return "What's the best email address to reach you?";
    case 7:
      return "And what's the best phone number for our team to call you?";
  }
}

export function normalizeText(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;
  const matrix: number[][] = Array.from({ length: a.length + 1 }, () =>
    new Array(b.length + 1).fill(0)
  );
  for (let i = 0; i <= a.length; i++) matrix[i][0] = i;
  for (let j = 0; j <= b.length; j++) matrix[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      matrix[i][j] = Math.min(
        matrix[i - 1][j] + 1,
        matrix[i][j - 1] + 1,
        matrix[i - 1][j - 1] + cost
      );
    }
  }
  return matrix[a.length][b.length];
}

function hasFuzzyToken(tokens: string[], targets: string[]): boolean {
  for (const token of tokens) {
    if (token.length < 3) continue;
    for (const target of targets) {
      if (token === target) return true;
      const maxDist = target.length >= 7 ? 2 : 1;
      if (Math.abs(token.length - target.length) <= maxDist && levenshtein(token, target) <= maxDist) {
        return true;
      }
    }
  }
  return false;
}

function containsAnyPhrase(norm: string, phrases: string[]): boolean {
  return phrases.some((p) => norm.includes(p));
}

export function containsSensitiveInfo(raw: string, allowContact = false): boolean {
  const hasEmail = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.test(raw);
  const hasPhone = /(?:\(\d{2,4}\)[\s.-]?\d[\d\s.-]{4,}\d|\+?\d[\d\s().-]{6,}\d)/.test(raw);
  const hasSsn = /\b\d{3}[-\s]?\d{2}[-\s]?\d{4}\b/.test(raw);
  const hasDollarFigure = /\$\s*\d[\d,]*(?:\.\d+)?/.test(raw);
  const hasFinancialContextNumber =
    /\b\d[\d,]{2,}\b/.test(raw) &&
    /(income|revenue|profit|salary|balance|account|routing|ein|taxable|make|earn|owed)/i.test(raw);

  if (allowContact) {
    return hasSsn || hasDollarFigure || hasFinancialContextNumber;
  }
  return hasEmail || hasPhone || hasSsn || hasDollarFigure || hasFinancialContextNumber;
}

export function getTelHref(): string {
  return `tel:${FIRM.phone.replace(/[^+\d]/g, '')}`;
}

export function getDirectionsHref(): string {
  const query = encodeURIComponent(FIRM.address.join(' '));
  return `https://www.google.com/maps/search/?api=1&query=${query}`;
}

export function isCancelIntent(raw: string): boolean {
  const norm = normalizeText(raw);
  return (
    norm === 'cancel' ||
    norm === 'stop' ||
    norm === 'nevermind' ||
    norm === 'never mind' ||
    norm === 'exit' ||
    norm === 'quit' ||
    containsAnyPhrase(norm, ['cancel booking', 'stop booking', 'never mind'])
  );
}

export function isBookingIntent(raw: string): boolean {
  const norm = normalizeText(raw);
  const tokens = norm.split(' ').filter(Boolean);

  if (norm.startsWith('04') || containsAnyPhrase(norm, ['book a free consultation', 'book free consultation'])) {
    return true;
  }

  return (
    containsAnyPhrase(norm, [
      'book a call',
      'book a consultation',
      'book consultation',
      'free consultation',
      'schedule a call',
      'schedule consultation',
      'make an appointment',
      'set up a call',
      'call me',
      'talk to someone',
      'speak to someone',
      'speak with someone',
      'get started',
    ]) ||
    hasFuzzyToken(tokens, ['book', 'booking', 'schedule', 'appointment', 'consultation'])
  );
}

export function extractBookingSlots(
  raw: string,
  currentStep: BookingStep | null
): BookingDraft {
  const draft: BookingDraft = {};
  const norm = normalizeText(raw);
  const tokens = norm.split(' ').filter(Boolean);

  // 0. Email and phone extraction
  const emailMatch = raw.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
  if (emailMatch) {
    draft.email = emailMatch[0].trim();
  }

  const phoneMatch = raw.match(/(?:\(\d{2,4}\)[\s.-]?\d[\d\s.-]{4,}\d|\+?\d[\d\s().-]{6,}\d)/);
  if (phoneMatch) {
    const candidatePhone = phoneMatch[0].trim();
    const digitsOnly = candidatePhone.replace(/\D/g, '');
    const looksLikeSsn = /^\d{3}-\d{2}-\d{4}$/.test(candidatePhone);
    if (digitsOnly.length >= 7 && digitsOnly.length <= 15 && !looksLikeSsn) {
      draft.phone = candidatePhone;
    }
  }

  const isSkip =
    norm === 'enter in form instead' ||
    norm === 'prefer to enter in form' ||
    norm === 'skip' ||
    norm === 'skip for now';
  if (isSkip && currentStep === 6) {
    draft.email = 'Not specified';
  } else if (isSkip && currentStep === 7) {
    draft.phone = 'Not specified';
  }

  // 1. Name extraction
  const introMatch = raw.match(
    /\b(?:i['’]?m|i am|my name is|name is|this is|call me)\s+([A-Za-z][A-Za-z'’-]{1,24})/i
  );
  if (introMatch && introMatch[1]) {
    const candidate = introMatch[1].replace(/[^A-Za-z'’-]/g, '');
    if (candidate && !['a', 'an', 'the', 'looking', 'needing', 'here', 'calling'].includes(candidate.toLowerCase())) {
      draft.name = candidate.charAt(0).toUpperCase() + candidate.slice(1);
    }
  } else if (currentStep === 1 && !emailMatch && !phoneMatch) {
    const cleaned = raw.trim().replace(/[^A-Za-z'’\s-]/g, '').trim();
    const words = cleaned.split(/\s+/).filter(Boolean);
    const nonNameWords = new Set([
      'hi', 'hello', 'hey', 'yes', 'no', 'cancel', 'stop', 'help', 'cost',
      'price', 'pricing', 'hours', 'location', 'address', 'services', 'service',
      'what', 'how', 'where', 'when', 'why', 'who', 'tax', 'taxes',
      'bookkeeping', 'advisory', 'payroll', 'not', 'sure', 'idk', 'client',
      'portal', 'login', 'weekend', 'saturday', 'sunday', 'schedule', 'quote',
      'fee', 'fees', 'phone', 'email', 'contact', 'directions', 'open', 'close',
      'quickbooks', 'xero', 'cpa', 'ican', 'reviews', 'good', 'morning',
      'afternoon', 'evening', 'thanks', 'thank', 'bye', 'goodbye', 'advice',
      'deduct', 'startup', 'company', 'business',
    ]);
    const hasNonNameToken = words.some((w) => nonNameWords.has(w.toLowerCase()));
    if (
      words.length >= 1 &&
      words.length <= 2 &&
      words[0].length >= 2 &&
      !hasNonNameToken &&
      !raw.includes('?')
    ) {
      draft.name = words[0].charAt(0).toUpperCase() + words[0].slice(1).toLowerCase();
    }
  }

  // 2. Service extraction
  if (containsAnyPhrase(norm, ['not sure', 'unsure', 'dont know', 'both', 'all of them'])) {
    draft.service = 'Not sure yet';
  } else if (containsAnyPhrase(norm, ['tax prep', 'tax return', 'taxes', 'tax']) || hasFuzzyToken(tokens, ['taxes'])) {
    draft.service = 'Tax Prep';
  } else if (
    containsAnyPhrase(norm, ['monthly bookkeeping', 'bookkeeping', 'book keeping', 'books', 'reconciliation']) ||
    hasFuzzyToken(tokens, ['bookkeeping', 'bookeeping'])
  ) {
    draft.service = 'Monthly Bookkeeping';
  } else if (
    containsAnyPhrase(norm, ['business advisory', 'advisory', 'cash flow', 'strategy', 'guidance']) ||
    hasFuzzyToken(tokens, ['advisory', 'advisry'])
  ) {
    draft.service = 'Business Advisory';
  }

  // 3. Business type extraction
  if (containsAnyPhrase(norm, ['sole proprietor', 'sole prop', 'freelancer', 'self employed', 'solo'])) {
    draft.businessType = 'Sole proprietor';
  } else if (containsAnyPhrase(norm, ['small business', 'small biz', 'llc', 'company'])) {
    draft.businessType = 'Small business';
  } else if (containsAnyPhrase(norm, ['startup', 'start up']) || hasFuzzyToken(tokens, ['startup'])) {
    draft.businessType = 'Startup';
  } else if (containsAnyPhrase(norm, ['non profit', 'nonprofit', 'charity', 'ngo'])) {
    draft.businessType = 'Non-profit';
  } else if (currentStep === 3 && norm === 'other') {
    draft.businessType = 'Other';
  }

  // 4. Preferred day extraction
  if (containsAnyPhrase(norm, ['any weekday', 'any day', 'weekday', 'whenever', 'flexible'])) {
    draft.day = 'Any weekday';
  } else if (norm.includes('monday') || tokens.includes('mon')) {
    draft.day = 'Monday';
  } else if (norm.includes('tuesday') || tokens.includes('tue') || tokens.includes('tues')) {
    draft.day = 'Tuesday';
  } else if (norm.includes('wednesday') || tokens.includes('wed')) {
    draft.day = 'Wednesday';
  } else if (norm.includes('thursday') || tokens.includes('thu') || tokens.includes('thurs')) {
    draft.day = 'Thursday';
  } else if (norm.includes('friday') || tokens.includes('fri')) {
    draft.day = 'Friday';
  }

  // 5. Preferred time extraction (strictly Morning or Afternoon)
  if (norm.includes('morning') || tokens.includes('am')) {
    draft.time = 'Morning';
  } else if (norm.includes('afternoon') || tokens.includes('pm')) {
    draft.time = 'Afternoon';
  }

  return draft;
}

export function matchKnowledgeIntent(raw: string): BotResponse {
  const norm = normalizeText(raw);
  const tokens = norm.split(' ').filter(Boolean);

  // 1. Personal tax, legal, or financial advice guard
  if (
    containsAnyPhrase(norm, [
      'deduct my',
      'write off',
      'writeoff',
      'can i deduct',
      'can i claim',
      'should i incorporate',
      'should i form',
      's corp vs',
      'tax advice',
      'legal advice',
      'financial advice',
      'how much will i owe',
      'will i get audited',
      'my mileage',
      'my car',
      'my home office',
    ]) ||
    (hasFuzzyToken(tokens, ['deduct', 'deductible', 'writeoff']) &&
      (tokens.includes('i') || tokens.includes('my') || tokens.includes('can') || tokens.includes('should')))
  ) {
    return {
      text: "I can't give personal tax, legal, or financial advice. To review your specific situation, please speak with a CPA by booking a free consultation or calling our team.",
      actions: [
        { type: 'start-booking', label: 'Book free consultation' },
        { type: 'call', label: `Call ${FIRM.phone}`, href: getTelHref() },
      ],
    };
  }

  // 2. Payroll (explicitly NOT listed as a service)
  if (hasFuzzyToken(tokens, ['payroll', 'payrol', 'paycheck', 'w2', 'w 2']) || norm.includes('payroll')) {
    return {
      text: "I don't have payroll listed as a service. Our team can tell you more on a free consultation.",
      actions: [{ type: 'start-booking', label: 'Book free consultation' }],
    };
  }

  // 3. Pricing / Cost / Fee / Quote / How much
  // Note: ignore SERVICES_STYLE === 'B' sample numbers when FIRM.pricing is null
  void SERVICES_STYLE;
  if (
    norm.startsWith('02') ||
    containsAnyPhrase(norm, ['how much', 'what does it cost', 'pricing', 'cost', 'fee', 'fees', 'rate', 'rates', 'quote', 'price']) ||
    hasFuzzyToken(tokens, ['pricing', 'price', 'cost', 'quote', 'fees'])
  ) {
    if (typeof FIRM.pricing === 'string' && FIRM.pricing.trim().length > 0) {
      return {
        text: FIRM.pricing,
        actions: [
          { type: 'start-booking', label: 'Book free consultation' },
          { type: 'open-form', label: 'Open booking form' },
        ],
      };
    }
    return {
      text: 'Our fees depend on the services you need and the size of your business, so we give a clear, fixed quote. The quickest way is a free consultation. Want me to open the booking form?',
      actions: [
        { type: 'open-form', label: 'Open booking form' },
        { type: 'start-booking', label: 'Book free consultation' },
      ],
    };
  }

  // 4. Hours / Open / Close / Weekend
  if (
    containsAnyPhrase(norm, ['hours', 'open', 'close', 'closing', 'weekend', 'saturday', 'sunday', 'when are you']) ||
    hasFuzzyToken(tokens, ['hours', 'weekend'])
  ) {
    if (typeof FIRM.hours === 'string' && FIRM.hours.trim().length > 0) {
      return {
        text: FIRM.hours,
        actions: [{ type: 'start-booking', label: 'Book free consultation' }],
      };
    }
    return {
      text: `I don't have our office hours on hand. You can call ${FIRM.phone}, or book a free consultation and the team will confirm a time.`,
      actions: [
        { type: 'call', label: `Call ${FIRM.phone}`, href: getTelHref() },
        { type: 'start-booking', label: 'Book free consultation' },
      ],
    };
  }

  // 5. Booking intent (checked before generic service/audience blurbs so "book tax prep" starts booking)
  const isHowToStartFaq = containsAnyPhrase(norm, [
    'how do we get started',
    'how to get started',
    'how do i get started',
    'how it works',
    'how does it work',
  ]);
  const hasIntroWithSlots =
    /\b(?:i['’]?m|i am|my name is|name is)\s+[a-z]{2,}/i.test(raw) &&
    (containsAnyPhrase(norm, ['tax', 'bookkeeping', 'advisory', 'startup', 'small business', 'sole proprietor', 'non profit', 'nonprofit']) ||
      hasFuzzyToken(tokens, ['bookkeeping', 'advisory', 'startup']));

  if (!isHowToStartFaq && (isBookingIntent(raw) || hasIntroWithSlots)) {
    return {
      text: 'Happy to set that up. I just need a few quick details.',
      startBooking: true,
    };
  }

  // 6. Contact & Location / Address / Phone / Email / Directions
  if (
    norm.startsWith('03') ||
    containsAnyPhrase(norm, [
      'contact',
      'location',
      'address',
      'where are you',
      'directions',
      'map',
      'phone',
      'call',
      'email',
      'reach you',
    ]) ||
    hasFuzzyToken(tokens, ['contact', 'location', 'address', 'directions', 'phone', 'email'])
  ) {
    return {
      text: `You can reach ${FIRM.name} by phone at ${FIRM.phone} or email at ${FIRM.email}. Our office is located at ${FIRM.address.join(' ')}.`,
      actions: [
        { type: 'call', label: `Call ${FIRM.phone}`, href: getTelHref() },
        { type: 'directions', label: 'Get directions', href: getDirectionsHref(), external: true },
        { type: 'open-form', label: 'Open booking form' },
      ],
    };
  }

  // 7. Client Portal / Login / Existing Client
  if (
    containsAnyPhrase(norm, ['portal', 'login', 'log in', 'sign in', 'existing client', 'upload documents']) ||
    hasFuzzyToken(tokens, ['portal', 'login'])
  ) {
    return {
      text: `Existing clients can access their account through the Client Portal. If you need help signing in, call us at ${FIRM.phone}.`,
      actions: [
        { type: 'portal', label: 'Client portal', href: FIRM.portalUrl, external: true },
        { type: 'call', label: `Call ${FIRM.phone}`, href: getTelHref() },
      ],
    };
  }

  // 8. Services (All services vs specific single service)
  if (
    norm.startsWith('01') ||
    containsAnyPhrase(norm, ['our services', 'what do you do', 'services', 'what you offer', 'help with']) ||
    hasFuzzyToken(tokens, ['services', 'service'])
  ) {
    return {
      text: 'We offer Tax Prep (personal and business tax returns, deductions and credits reviewed, year-round filing support), Monthly Bookkeeping (bank and card reconciliation, monthly reports you can read, clean books ready for tax time), and Business Advisory (cash flow and budget planning, pricing and growth guidance, quarterly strategy check-ins). Book a free consultation to get started.',
      actions: [{ type: 'start-booking', label: 'Book free consultation' }],
    };
  }

  if (containsAnyPhrase(norm, ['tax prep', 'tax return', 'taxes', 'filing']) || tokens.includes('tax')) {
    return {
      text: 'Our Tax Prep service covers personal and business tax returns, deductions and credits reviewed, and year-round filing support. Would you like to book a free consultation?',
      actions: [{ type: 'start-booking', label: 'Book free consultation' }],
    };
  }

  if (
    containsAnyPhrase(norm, ['monthly bookkeeping', 'bookkeeping', 'reconciliation', 'clean books']) ||
    hasFuzzyToken(tokens, ['bookkeeping', 'bookeeping'])
  ) {
    return {
      text: 'Monthly Bookkeeping includes bank and card reconciliation, monthly reports you can read, and clean books ready for tax time. Would you like to book a free consultation?',
      actions: [{ type: 'start-booking', label: 'Book free consultation' }],
    };
  }

  if (
    containsAnyPhrase(norm, ['business advisory', 'advisory', 'cash flow', 'budget planning', 'strategy']) ||
    hasFuzzyToken(tokens, ['advisory', 'advisry'])
  ) {
    return {
      text: 'Business Advisory provides cash flow and budget planning, pricing and growth guidance, and quarterly strategy check-ins. Would you like to book a free consultation?',
      actions: [{ type: 'start-booking', label: 'Book free consultation' }],
    };
  }

  // 8. Process / How it works / Steps / FAQ: How do we get started
  if (
    containsAnyPhrase(norm, [
      'how it works',
      'how does it work',
      'how do we get started',
      'how to get started',
      'how do i get started',
      'our process',
    ]) ||
    hasFuzzyToken(tokens, ['process', 'steps'])
  ) {
    return {
      text: 'Our process has three steps: (01) Book a Call for a short, free chat, (02) We Review Your Books to spot gaps and create a clear plan, and (03) Relax & Grow while we handle the work every month. Ready to book a free consultation?',
      actions: [{ type: 'start-booking', label: 'Book free consultation' }],
    };
  }

  // 9. Trust / Badges / Certified / QuickBooks / Xero / CPA / ICAN / Reviews
  if (
    containsAnyPhrase(norm, ['quickbooks', 'xero', 'cpa', 'ican', 'certified', 'badges', 'reviews', 'google', 'trust']) ||
    hasFuzzyToken(tokens, ['quickbooks', 'certified', 'reviews'])
  ) {
    return {
      text: 'The badges listed on our site are QuickBooks Certified, Xero Partner, CPA / ICAN, and 4.9★ Google Reviews. Book a free consultation to speak with our team.',
      actions: [{ type: 'start-booking', label: 'Book free consultation' }],
    };
  }

  // 10. FAQ: Who we help / Businesses like mine
  if (
    containsAnyPhrase(norm, ['who do you help', 'businesses like mine', 'sole proprietor', 'startup', 'small business', 'industries', 'work with'])
  ) {
    return {
      text: 'We work with sole proprietors, startups and small businesses across a range of industries. Book a free consultation to discuss your business needs.',
      actions: [{ type: 'start-booking', label: 'Book free consultation' }],
    };
  }

  // 11. FAQ: Security / Data privacy
  if (containsAnyPhrase(norm, ['secure', 'security', 'safe', 'encrypt', 'privacy', 'data'])) {
    return {
      text: 'Yes. We use encrypted cloud tools and strict access controls, and we never share your data without your permission. Let us know if you would like to book a free consultation.',
      actions: [{ type: 'start-booking', label: 'Book free consultation' }],
    };
  }

  // 12. Firm background / Est
  if (containsAnyPhrase(norm, ['established', 'when did you start', 'about you', 'who are you', 'founded', 'history'])) {
    return {
      text: `${FIRM.name} was established in ${FIRM.est} and supports sole proprietors, startups, and small businesses with tax prep, monthly bookkeeping, and business advisory. Would you like to book a free consultation?`,
      actions: [{ type: 'start-booking', label: 'Book free consultation' }],
    };
  }

  // 13. Greeting
  if (
    ['hi', 'hello', 'hey', 'good morning', 'good afternoon', 'good evening', 'greetings'].some(
      (g) => norm === g || norm.startsWith(`${g} `)
    )
  ) {
    return {
      text: `Hello! I'm the ${FIRM.name} assistant. I can help with our services, pricing, contact details, or booking a free consultation.`,
      quickReplies: INITIAL_QUICK_REPLIES,
    };
  }

  // 14. Thanks
  if (containsAnyPhrase(norm, ['thank', 'thanks', 'appreciate'])) {
    return {
      text: "You're welcome. Let me know if you have any other questions or would like to book a free consultation.",
    };
  }

  // 15. Goodbye
  if (containsAnyPhrase(norm, ['bye', 'goodbye', 'see you', 'thats all', 'all set'])) {
    return {
      text: `Thanks for reaching out to ${FIRM.name}. Feel free to book a free consultation anytime or call us at ${FIRM.phone}.`,
    };
  }

  // 16. Booking intent
  if (isBookingIntent(raw)) {
    return {
      text: 'Happy to set that up. I just need a few quick details.',
      startBooking: true,
    };
  }

  // 17. Clearly off-topic questions
  if (
    containsAnyPhrase(norm, [
      'weather',
      'recipe',
      'movie',
      'sports',
      'football',
      'basketball',
      'music',
      'song',
      'joke',
      'capital of',
      'president',
      'code',
      'javascript',
      'python',
    ])
  ) {
    return {
      text: `I can help with ${FIRM.name}'s services, pricing, location, or booking a free consultation.`,
      quickReplies: INITIAL_QUICK_REPLIES,
    };
  }

  // 18. Unknown / Unlisted firm question
  return {
    text: `I don't have that information. The best next step is a free consultation, or you can call ${FIRM.phone}.`,
    actions: [
      { type: 'start-booking', label: 'Book free consultation' },
      { type: 'call', label: `Call ${FIRM.phone}`, href: getTelHref() },
    ],
    isUnknown: true,
  };
}
