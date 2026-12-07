export const FIRM = {
  name: 'Ledgerline Accounting' /* PLACEHOLDER */,
  est: '2012' /* PLACEHOLDER */,
  email: 'hello@example.com' /* PLACEHOLDER */,
  phone: '(000) 000-0000' /* PLACEHOLDER */,
  address: ['12 Example Street,', 'Your City, 00000'] /* PLACEHOLDER */,
  portalUrl: '#' /* PLACEHOLDER */,
  bookingUrl: '#contact' /* PLACEHOLDER */,
  hours: null as string | null /* PLACEHOLDER */,
  pricing: null as string | null /* PLACEHOLDER */,
};

export const HERO_VISUAL: 'A' | 'B' | 'C' = 'A'; // A = photo, B = stat box, C = mini form
export const SERVICES_STYLE: 'A' | 'B' = 'A'; // A = 3 service cards, B = 3 pricing packages
export const BOT_IDLE_POSITION: 'bottom-center' | 'middle-center' = 'bottom-center';

export const STAT = {
  value: '$2M+' /* PLACEHOLDER */,
  label: 'saved in client taxes' /* PLACEHOLDER */,
  caption: 'Across our small-business clients' /* PLACEHOLDER */,
};

export const HERO_CONTENT = {
  headlineLines: [
    'STRESS-FREE TAX &',
    'BOOKKEEPING FOR',
    'SMALL BUSINESSES',
  ] /* PLACEHOLDER */,
  sentence:
    'We handle your taxes, books and compliance so you can focus on running your business.' /* PLACEHOLDER */,
  ctaLabel: 'Book a Free Consultation' /* PLACEHOLDER */,
  imageAlt: 'Accountant reviewing small business financial statements' /* PLACEHOLDER */,
  miniForm: {
    heading: 'What do you need help with?' /* PLACEHOLDER */,
    options: [
      { id: 'tax', index: '(01)', label: 'Tax' } /* PLACEHOLDER */,
      { id: 'bookkeeping', index: '(02)', label: 'Bookkeeping' } /* PLACEHOLDER */,
      { id: 'audit', index: '(03)', label: 'Audit' } /* PLACEHOLDER */,
    ],
    emailPlaceholder: 'you@company.com' /* PLACEHOLDER */,
    submitLabel: 'Get My Free Quote' /* PLACEHOLDER */,
    successMessage: "Thank you. We'll be in touch soon." /* PLACEHOLDER */,
  },
};

export const TRUST_LABELS: string[] = [
  'QUICKBOOKS CERTIFIED' /* PLACEHOLDER */,
  'XERO PARTNER' /* PLACEHOLDER */,
  'CPA / ICAN' /* PLACEHOLDER */,
  '4.9★ GOOGLE REVIEWS' /* PLACEHOLDER */,
];

export const SERVICES_HEADER = {
  eyebrow: 'WHAT WE DO' /* PLACEHOLDER */,
  headlineLines: ['Your Numbers,', 'Handled.'] /* PLACEHOLDER */,
  description:
    'From tax season to month-end close, we take care of the work behind your numbers so you always know where your business stands.' /* PLACEHOLDER */,
  footerCta: 'View All Services' /* PLACEHOLDER */,
};

export interface ServiceCardItem {
  id: string;
  title: string;
  image: string;
  imageAlt: string;
  bullets: string[];
  ctaLabel: string;
}

export const SERVICE_CARDS: ServiceCardItem[] = [
  {
    id: 'tax-prep',
    title: 'Tax Prep' /* PLACEHOLDER */,
    image: '/src/assets/images/card_tax_prep_1796503316503.jpg' /* PLACEHOLDER */,
    imageAlt: 'Tax preparation documents and calculator' /* PLACEHOLDER */,
    bullets: [
      'Personal and business tax returns' /* PLACEHOLDER */,
      'Deductions and credits reviewed' /* PLACEHOLDER */,
      'Year-round filing support' /* PLACEHOLDER */,
    ],
    ctaLabel: 'Get Started' /* PLACEHOLDER */,
  },
  {
    id: 'monthly-bookkeeping',
    title: 'Monthly Bookkeeping' /* PLACEHOLDER */,
    image: '/src/assets/images/card_bookkeeping_1796503316063.jpg' /* PLACEHOLDER */,
    imageAlt: 'Monthly bookkeeping financial dashboard' /* PLACEHOLDER */,
    bullets: [
      'Bank and card reconciliation' /* PLACEHOLDER */,
      'Monthly reports you can read' /* PLACEHOLDER */,
      'Clean books, ready for tax time' /* PLACEHOLDER */,
    ],
    ctaLabel: 'Get Started' /* PLACEHOLDER */,
  },
  {
    id: 'business-advisory',
    title: 'Business Advisory' /* PLACEHOLDER */,
    image: '/src/assets/images/card_business_advisory_1796503316706.jpg' /* PLACEHOLDER */,
    imageAlt: 'Business advisory planning notebook' /* PLACEHOLDER */,
    bullets: [
      'Cash flow and budget planning' /* PLACEHOLDER */,
      'Pricing and growth guidance' /* PLACEHOLDER */,
      'Quarterly strategy check-ins' /* PLACEHOLDER */,
    ],
    ctaLabel: 'Get Started' /* PLACEHOLDER */,
  },
];

export interface PricingPlanItem {
  id: string;
  name: string;
  price: string;
  period: string;
  featured: boolean;
  eyebrow: string;
  bullets: string[];
  ctaLabel: string;
}

export const PRICING_PLANS: PricingPlanItem[] = [
  {
    id: 'starter',
    name: 'Starter' /* PLACEHOLDER */,
    price: '$199' /* PLACEHOLDER */,
    period: '/month' /* PLACEHOLDER */,
    featured: false,
    eyebrow: "WHAT'S INCLUDED" /* PLACEHOLDER */,
    bullets: [
      'Monthly bookkeeping (up to 100 transactions)' /* PLACEHOLDER */,
      'Bank and card reconciliation' /* PLACEHOLDER */,
      'Monthly financial summary' /* PLACEHOLDER */,
      'Annual tax filing' /* PLACEHOLDER */,
      'Email support' /* PLACEHOLDER */,
    ],
    ctaLabel: 'Choose Starter' /* PLACEHOLDER */,
  },
  {
    id: 'growth',
    name: 'Growth' /* PLACEHOLDER */,
    price: '$399' /* PLACEHOLDER */,
    period: '/month' /* PLACEHOLDER */,
    featured: true,
    eyebrow: "WHAT'S INCLUDED" /* PLACEHOLDER */,
    bullets: [
      'Everything in Starter' /* PLACEHOLDER */,
      'Up to 300 transactions' /* PLACEHOLDER */,
      'Payroll for up to 5 staff' /* PLACEHOLDER */,
      'Quarterly tax planning call' /* PLACEHOLDER */,
      'Priority support' /* PLACEHOLDER */,
    ],
    ctaLabel: 'Choose Growth' /* PLACEHOLDER */,
  },
  {
    id: 'pro',
    name: 'Pro' /* PLACEHOLDER */,
    price: '$799' /* PLACEHOLDER */,
    period: '/month' /* PLACEHOLDER */,
    featured: false,
    eyebrow: "WHAT'S INCLUDED" /* PLACEHOLDER */,
    bullets: [
      'Everything in Growth' /* PLACEHOLDER */,
      'Unlimited transactions' /* PLACEHOLDER */,
      'A dedicated accountant' /* PLACEHOLDER */,
      'Monthly advisory meeting' /* PLACEHOLDER */,
      'Year-end review support' /* PLACEHOLDER */,
    ],
    ctaLabel: 'Choose Pro' /* PLACEHOLDER */,
  },
];

export const PROCESS_HEADER = {
  eyebrow: 'WHY TRUST US' /* PLACEHOLDER */,
  headlineLines: ['Simple Steps,', 'Real Results'] /* PLACEHOLDER */,
};

export interface ProcessStepItem {
  index: string;
  title: string;
  description: string;
}

export const PROCESS_STEPS: ProcessStepItem[] = [
  {
    index: '(01)' /* PLACEHOLDER */,
    title: 'Book a Call' /* PLACEHOLDER */,
    description:
      'Tell us about your business in a short, free call. No pressure, no jargon.' /* PLACEHOLDER */,
  },
  {
    index: '(02)' /* PLACEHOLDER */,
    title: 'We Review Your Books' /* PLACEHOLDER */,
    description:
      'We go through your records, spot gaps and savings, and give you a clear plan.' /* PLACEHOLDER */,
  },
  {
    index: '(03)' /* PLACEHOLDER */,
    title: 'Relax & Grow' /* PLACEHOLDER */,
    description:
      'We handle the work every month while you focus on running and growing your business.' /* PLACEHOLDER */,
  },
];

export const WHO_WE_ARE = {
  eyebrow: 'WHO WE ARE' /* PLACEHOLDER */,
  headlineLines: ['Beyond the', 'Balance Sheet'] /* PLACEHOLDER */,
  description:
    "We're a team of dedicated experts passionate about helping you succeed, translating complex metrics into actionable clarity." /* PLACEHOLDER */,
  ctaLabel: 'More About Us' /* PLACEHOLDER */,
  image: '/src/assets/images/who_we_are_desk_1796504157422.jpg' /* PLACEHOLDER */,
  imageAlt: 'Financial report clipboard, laptop, and plant on an sunlit oak office desk' /* PLACEHOLDER */,
};

export const REVIEWS_HEADER = {
  eyebrow: 'VOICES OF TRUST' /* PLACEHOLDER */,
  headlineLines: ['Words from', 'Our Clients'] /* PLACEHOLDER */,
};

export interface ReviewItem {
  number: string;
  beforeHighlight: string;
  highlight: string;
  afterHighlight: string;
  author: string;
}

export const REVIEWS: ReviewItem[] = [
  {
    number: '01' /* PLACEHOLDER */,
    beforeHighlight:
      'Tax season used to stress me out for weeks. They filed early, found deductions I never knew about, and ' /* PLACEHOLDER */,
    highlight: 'saved us real money' /* PLACEHOLDER */,
    afterHighlight: '.' /* PLACEHOLDER */,
    author: 'Daniel Reyes, Café Owner' /* PLACEHOLDER */,
  },
  {
    number: '02' /* PLACEHOLDER */,
    beforeHighlight: 'Clear answers and ' /* PLACEHOLDER */,
    highlight: 'zero jargon' /* PLACEHOLDER */,
    afterHighlight:
      '. Finally, an accountant who explains what the numbers mean for my business.' /* PLACEHOLDER */,
    author: 'Priya Nair, Design Studio Founder' /* PLACEHOLDER */,
  },
  {
    number: '03' /* PLACEHOLDER */,
    beforeHighlight: 'Monthly bookkeeping on autopilot. Their ' /* PLACEHOLDER */,
    highlight: 'tech-driven process' /* PLACEHOLDER */,
    afterHighlight:
      ' saves me hours every week, so I can focus on my clients.' /* PLACEHOLDER */,
    author: 'Tunde Bello, Independent Consultant' /* PLACEHOLDER */,
  },
];

export const FAQ_HEADER = {
  eyebrow: 'FAQ' /* PLACEHOLDER */,
  headlineLines: ['Questions,', 'Answered.'] /* PLACEHOLDER */,
};

export interface FaqItem {
  index: string;
  question: string;
  answer: string;
}

export const FAQ_ITEMS: FaqItem[] = [
  {
    index: '(01)' /* PLACEHOLDER */,
    question: 'How much does it cost?' /* PLACEHOLDER */,
    answer:
      'Our fees depend on the services you need and the size of your business. We give a fixed, written quote after a free consultation, so there are no surprise bills.' /* PLACEHOLDER */,
  },
  {
    index: '(02)' /* PLACEHOLDER */,
    question: 'Do you work with businesses like mine?' /* PLACEHOLDER */,
    answer:
      'We work with sole proprietors, startups and small businesses across a range of industries.' /* PLACEHOLDER */,
  },
  {
    index: '(03)' /* PLACEHOLDER */,
    question: 'How do we get started?' /* PLACEHOLDER */,
    answer:
      'Book a free consultation. We review your current books and recommend a plan, then handle the setup with you.' /* PLACEHOLDER */,
  },
  {
    index: '(04)' /* PLACEHOLDER */,
    question: 'Is my financial information secure?' /* PLACEHOLDER */,
    answer:
      'Yes. We use encrypted cloud tools and strict access controls, and we never share your data without your permission.' /* PLACEHOLDER */,
  },
];

export const CONTACT_FORM_CONTENT = {
  eyebrow: 'GET IN TOUCH' /* PLACEHOLDER */,
  businessTypes: [
    'Sole proprietor' /* PLACEHOLDER */,
    'Small business' /* PLACEHOLDER */,
    'Startup' /* PLACEHOLDER */,
    'Non-profit' /* PLACEHOLDER */,
    'Other' /* PLACEHOLDER */,
  ],
  submitLabel: 'Send Message' /* PLACEHOLDER */,
  successMessage: "Thank you. We'll be in touch soon." /* PLACEHOLDER */,
};

export const FOOTER_CONTENT = {
  privacyLabel: 'Privacy Policy' /* PLACEHOLDER */,
  accessibilityLabel: 'Accessibility Statement' /* PLACEHOLDER */,
  copyrightYear: '2026' /* PLACEHOLDER */,
};
