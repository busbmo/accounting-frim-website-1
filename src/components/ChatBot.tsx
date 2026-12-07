import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BOT_IDLE_POSITION, FIRM } from '../config';
import { useReducedMotion } from '../hooks/useMotion';
import {
  BOOKING_CHIPS,
  BookingDraft,
  BookingStep,
  BotAction,
  containsSensitiveInfo,
  extractBookingSlots,
  getBookingQuestion,
  getTelHref,
  INITIAL_QUICK_REPLIES,
  isCancelIntent,
  matchKnowledgeIntent,
  normalizeText,
} from '../lib/botKnowledge';
import { createConsultationRecord } from '../lib/firebase';

export interface ContactPrefillPayload {
  id: number;
  name: string;
  email: string;
  phone: string;
  businessType: string;
  notes: string;
}

interface ChatMessage {
  id: string;
  sender: 'bot' | 'user';
  text: string;
  quickReplies?: string[];
  actions?: BotAction[];
  summary?: BookingDraft;
  showEditLink?: boolean;
}

interface ChatBotProps {
  onOpenBookingForm: (prefill: ContactPrefillPayload) => void;
}

type PendingBotMessage = Omit<ChatMessage, 'id' | 'sender'>;

const VALID_BUSINESS_TYPES = new Set([
  'Sole proprietor',
  'Small business',
  'Startup',
  'Non-profit',
  'Other',
]);

const IDLE_PLACEHOLDERS = [
  'Ask about our services...',
  'Ask about pricing...',
  'Book a free consultation...',
];

const WELCOME_SUGGESTIONS = [
  '(01) What services do you offer?',
  '(02) How much does it cost?',
  '(03) Where are you located?',
  '(04) Book a free consultation',
];

const BOOKING_STEP_LABELS: Record<BookingStep, string> = {
  1: 'First name',
  2: 'Service needed',
  3: 'Business type',
  4: 'Preferred day',
  5: 'Preferred time',
  6: 'Email address',
  7: 'Phone number',
};

export const ChatBot: React.FC<ChatBotProps> = ({ onOpenBookingForm }) => {
  const reducedMotion = useReducedMotion();

  const [mode, setMode] = useState<'idle' | 'open'>('idle');
  const [entered, setEntered] = useState<boolean>(reducedMotion);
  const [placeholderIndex, setPlaceholderIndex] = useState(0);
  const [placeholderVisible, setPlaceholderVisible] = useState(true);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputValue, setInputValue] = useState('');
  const [isTyping, setIsTyping] = useState(false);

  // Word-chunk typewriter streaming state
  const [streamingMsgId, setStreamingMsgId] = useState<string | null>(null);
  const [revealedCount, setRevealedCount] = useState(0);
  const [queuedBotMsgs, setQueuedBotMsgs] = useState<PendingBotMessage[]>([]);

  // Scroll-to-latest state
  const [showScrollLatest, setShowScrollLatest] = useState(false);

  // Booking flow state (preserved in memory across minimize/close)
  const [bookingActive, setBookingActive] = useState(false);
  const [bookingStep, setBookingStep] = useState<BookingStep>(1);
  const [bookingDraft, setBookingDraft] = useState<BookingDraft>({});
  const [retryCount, setRetryCount] = useState(0);
  const [isEditing, setIsEditing] = useState(false);
  const [awaitingOtherDescription, setAwaitingOtherDescription] = useState(false);

  const shellRef = useRef<HTMLDivElement | null>(null);
  const idleButtonRef = useRef<HTMLButtonElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const scrollAreaRef = useRef<HTMLDivElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const wasOpenRef = useRef(false);
  const typingTimerRef = useRef<number | null>(null);
  const streamTimerRef = useRef<number | null>(null);
  const prefillSeqRef = useRef(0);
  const userScrolledUpRef = useRef(false);

  const isOpen = mode === 'open';
  const isStreaming = streamingMsgId !== null || queuedBotMsgs.length > 0;

  // 1. Entrance fade + slide-up 24px after 1.5s delay
  useEffect(() => {
    if (reducedMotion) {
      setEntered(true);
      return;
    }
    const timer = window.setTimeout(() => {
      setEntered(true);
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [reducedMotion]);

  // 2. Rotating idle placeholder every 4s with 0.3s cross-fade (disabled under reduced motion)
  useEffect(() => {
    if (reducedMotion || isOpen) {
      setPlaceholderIndex(0);
      setPlaceholderVisible(true);
      return;
    }

    let fadeTimer: number | null = null;
    const interval = window.setInterval(() => {
      setPlaceholderVisible(false);
      fadeTimer = window.setTimeout(() => {
        setPlaceholderIndex((prev) => (prev + 1) % IDLE_PLACEHOLDERS.length);
        setPlaceholderVisible(true);
      }, 300);
    }, 4000);

    return () => {
      window.clearInterval(interval);
      if (fadeTimer !== null) window.clearTimeout(fadeTimer);
    };
  }, [reducedMotion, isOpen]);

  // 3. Body scroll lock while open
  useEffect(() => {
    if (!isOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [isOpen]);

  // 4. Focus management between idle bar and composer
  useEffect(() => {
    if (isOpen) {
      wasOpenRef.current = true;
      const raf = requestAnimationFrame(() => {
        const el = textareaRef.current;
        if (el) {
          el.focus();
          const len = el.value.length;
          el.setSelectionRange(len, len);
        }
      });
      return () => cancelAnimationFrame(raf);
    } else if (wasOpenRef.current) {
      wasOpenRef.current = false;
      const raf = requestAnimationFrame(() => {
        idleButtonRef.current?.focus();
      });
      return () => cancelAnimationFrame(raf);
    }
  }, [isOpen]);

  // 5. Auto-grow textarea between 1 row and 6 rows (18px/26px + 18px top/bottom padding)
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    const maxHeight = 26 * 6 + 36; // 192px (6 rows + 36px vertical padding)
    const nextHeight = Math.min(el.scrollHeight, maxHeight);
    el.style.height = `${Math.max(nextHeight, 62)}px`;
    el.style.overflowY = el.scrollHeight > maxHeight ? 'auto' : 'hidden';
  }, [inputValue, isOpen]);

  // 6. Escape key & Tab focus trap while open
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setMode('idle');
        return;
      }

      if (e.key === 'Tab' && shellRef.current) {
        const focusable = Array.from(
          shellRef.current.querySelectorAll<HTMLElement>(
            'button:not([disabled]):not([tabindex="-1"]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        ).filter((el) => el.offsetParent !== null);

        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];

        if (e.shiftKey) {
          if (
            document.activeElement === first ||
            !shellRef.current.contains(document.activeElement)
          ) {
            e.preventDefault();
            last.focus();
          }
        } else {
          if (
            document.activeElement === last ||
            !shellRef.current.contains(document.activeElement)
          ) {
            e.preventDefault();
            first.focus();
          }
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  // 7. Clean up timers on unmount
  useEffect(() => {
    return () => {
      if (typingTimerRef.current !== null) window.clearTimeout(typingTimerRef.current);
      if (streamTimerRef.current !== null) window.clearTimeout(streamTimerRef.current);
    };
  }, []);

  // 8. Progressive word-chunk typewriter (~14ms/char)
  useEffect(() => {
    if (!streamingMsgId) return;
    const currentMsg = messages.find((m) => m.id === streamingMsgId);
    if (!currentMsg) {
      setStreamingMsgId(null);
      return;
    }

    const fullText = currentMsg.text;
    if (reducedMotion || revealedCount >= fullText.length) {
      setRevealedCount(fullText.length);
      if (queuedBotMsgs.length > 0) {
        const [nextPending, ...rest] = queuedBotMsgs;
        const nextId = `bot-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        setQueuedBotMsgs(rest);
        setMessages((prev) => [
          ...prev,
          { ...nextPending, id: nextId, sender: 'bot' },
        ]);
        if (reducedMotion) {
          setStreamingMsgId(null);
        } else {
          setStreamingMsgId(nextId);
          setRevealedCount(0);
        }
      } else {
        setStreamingMsgId(null);
      }
      return;
    }

    const remaining = fullText.slice(revealedCount);
    const wordChunkMatch = remaining.match(/^\s*\S+\s*/);
    const chunkLen = wordChunkMatch ? wordChunkMatch[0].length : 1;
    const delay = Math.max(14, Math.min(chunkLen * 14, 95));

    streamTimerRef.current = window.setTimeout(() => {
      setRevealedCount((prev) => Math.min(prev + chunkLen, fullText.length));
    }, delay);

    return () => {
      if (streamTimerRef.current !== null) {
        window.clearTimeout(streamTimerRef.current);
      }
    };
  }, [streamingMsgId, revealedCount, messages, queuedBotMsgs, reducedMotion]);

  // 9. Auto-scroll to newest message unless user scrolled up
  const scrollToLatest = useCallback(
    (force = false) => {
      if (!isOpen) return;
      if (!force && userScrolledUpRef.current) return;
      messagesEndRef.current?.scrollIntoView({
        behavior: reducedMotion ? 'auto' : 'smooth',
      });
    },
    [isOpen, reducedMotion]
  );

  useEffect(() => {
    scrollToLatest(false);
  }, [messages, isTyping, revealedCount, isOpen, scrollToLatest]);

  const handleScrollAreaScroll = () => {
    const el = scrollAreaRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const scrolledUp = distanceFromBottom > 64;
    userScrolledUpRef.current = scrolledUp;
    setShowScrollLatest(scrolledUp);
  };

  const finishStreamingImmediately = useCallback(() => {
    if (typingTimerRef.current !== null) {
      window.clearTimeout(typingTimerRef.current);
      typingTimerRef.current = null;
    }
    if (streamTimerRef.current !== null) {
      window.clearTimeout(streamTimerRef.current);
      streamTimerRef.current = null;
    }
    setIsTyping(false);

    if (queuedBotMsgs.length > 0) {
      const additions = queuedBotMsgs.map((m, i) => ({
        ...m,
        id: `bot-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
        sender: 'bot' as const,
      }));
      setMessages((prev) => [...prev, ...additions]);
      setQueuedBotMsgs([]);
    }

    setStreamingMsgId(null);
    setRevealedCount(Number.MAX_SAFE_INTEGER);
  }, [queuedBotMsgs]);

  const appendBotMessages = (newMsgs: PendingBotMessage[]) => {
    if (newMsgs.length === 0) return;

    if (typingTimerRef.current !== null) {
      window.clearTimeout(typingTimerRef.current);
    }
    if (streamTimerRef.current !== null) {
      window.clearTimeout(streamTimerRef.current);
    }

    userScrolledUpRef.current = false;
    setShowScrollLatest(false);

    if (reducedMotion) {
      setIsTyping(false);
      setStreamingMsgId(null);
      setQueuedBotMsgs([]);
      setMessages((prev) => [
        ...prev,
        ...newMsgs.map((m, i) => ({
          ...m,
          id: `bot-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
          sender: 'bot' as const,
        })),
      ]);
      return;
    }

    setIsTyping(true);
    const delay = 520; // within 400-800ms typing indicator spec
    typingTimerRef.current = window.setTimeout(() => {
      setIsTyping(false);
      const [first, ...rest] = newMsgs;
      const firstId = `bot-${Date.now()}-0-${Math.random().toString(36).slice(2, 6)}`;
      setMessages((prev) => [...prev, { ...first, id: firstId, sender: 'bot' }]);
      setQueuedBotMsgs(rest);
      setStreamingMsgId(firstId);
      setRevealedCount(0);
    }, delay);
  };

  const getNextMissingStep = (draft: BookingDraft): BookingStep | null => {
    if (!draft.name) return 1;
    if (!draft.service) return 2;
    if (!draft.businessType) return 3;
    if (!draft.day) return 4;
    if (!draft.time) return 5;
    if (!draft.email) return 6;
    if (!draft.phone) return 7;
    return null;
  };

  const getChipsForStep = (step: BookingStep, draft: BookingDraft): string[] => {
    const base = BOOKING_CHIPS[step];
    if (step === 1 && draft.name && draft.name !== 'Not specified') {
      return [`Keep "${draft.name}"`];
    }
    if (step === 3 && draft.businessType && draft.businessType !== 'Not specified') {
      return [`Keep "${draft.businessType}"`, ...base];
    }
    if (step === 6 && draft.email && draft.email !== 'Not specified') {
      return [`Keep "${draft.email}"`, ...base];
    }
    if (step === 7 && draft.phone && draft.phone !== 'Not specified') {
      return [`Keep "${draft.phone}"`, ...base];
    }
    return base;
  };

  const buildCompletionMessage = (draft: BookingDraft): PendingBotMessage => {
    const safeName = draft.name && draft.name !== 'Not specified' ? draft.name : 'there';
    return {
      text: `Thanks, ${safeName}! Your details have been received. Please call us at ${FIRM.phone} to confirm your consultation.`,
      summary: {
        name: draft.name || 'Not specified',
        service: draft.service || 'Not specified',
        businessType: draft.businessType || 'Not specified',
        day: draft.day || 'Not specified',
        time: draft.time || 'Not specified',
        email: draft.email || 'Not specified',
        phone: draft.phone || 'Not specified',
      },
      actions: [
        { type: 'call', label: `Call ${FIRM.phone}`, href: getTelHref() },
      ],
      showEditLink: true,
    };
  };

  const finalizeBookingCompletion = (draft: BookingDraft): PendingBotMessage => {
    void createConsultationRecord({
      name: draft.name || 'Not specified',
      email: draft.email || 'Not specified',
      phone: draft.phone || 'Not specified',
      service: draft.service || 'Not specified',
      businessType: draft.businessType || 'Not specified',
      day: draft.day || 'Not specified',
      time: draft.time || 'Not specified',
      source: 'chatbot',
    }).catch((err) => {
      console.error('Failed to store consultation in Firestore:', err);
    });

    return buildCompletionMessage(draft);
  };

  const startBookingFlow = (
    initialUserText?: string,
    preserveDraft?: BookingDraft
  ) => {
    const baseDraft: BookingDraft = preserveDraft ? { ...preserveDraft } : {};
    const extracted = initialUserText
      ? extractBookingSlots(initialUserText, null)
      : {};
    const merged: BookingDraft = {
      name: extracted.name ?? baseDraft.name,
      service: extracted.service ?? baseDraft.service,
      businessType: extracted.businessType ?? baseDraft.businessType,
      day: extracted.day ?? baseDraft.day,
      time: extracted.time ?? baseDraft.time,
      email: extracted.email ?? baseDraft.email,
      phone: extracted.phone ?? baseDraft.phone,
    };

    const nextStep: BookingStep = preserveDraft
      ? 1
      : getNextMissingStep(merged) || 1;

    setBookingActive(true);
    setBookingDraft(merged);
    setBookingStep(nextStep);
    setRetryCount(0);
    setIsEditing(Boolean(preserveDraft));
    setAwaitingOtherDescription(false);

    if (!preserveDraft && getNextMissingStep(merged) === null) {
      setBookingActive(false);
      appendBotMessages([
        { text: 'Happy to set that up. I just need a few quick details.' },
        finalizeBookingCompletion(merged),
      ]);
      return;
    }

    const intro = preserveDraft
      ? 'Sure, let us review your booking details.'
      : 'Happy to set that up. I just need a few quick details.';

    appendBotMessages([
      { text: intro },
      {
        text: getBookingQuestion(nextStep, merged.name),
        quickReplies: getChipsForStep(nextStep, merged),
      },
    ]);
  };

  const handleBookingTurn = (rawText: string) => {
    // 1. Cancel/stop check
    if (isCancelIntent(rawText)) {
      setBookingActive(false);
      setIsEditing(false);
      setAwaitingOtherDescription(false);
      setBookingStep(1);
      setRetryCount(0);
      appendBotMessages([
        {
          text: `No problem, I have cancelled the booking setup. Let me know if you have another question or call us at ${FIRM.phone}.`,
          actions: [{ type: 'call', label: `Call ${FIRM.phone}`, href: getTelHref() }],
          quickReplies: INITIAL_QUICK_REPLIES,
        },
      ]);
      return;
    }

    // 2. Privacy/sensitive info guard (SSN & financial figures remain blocked; email/phone allowed during booking)
    if (containsSensitiveInfo(rawText, true)) {
      appendBotMessages([
        {
          text: awaitingOtherDescription
            ? 'For your privacy, please do not share SSNs or financial account numbers in chat. Back to your booking: Please write a short note describing you or your business.'
            : `For your privacy, please do not share SSNs or financial account numbers in chat. Back to your booking: ${getBookingQuestion(
                bookingStep,
                bookingDraft.name
              )}`,
          quickReplies: awaitingOtherDescription
            ? []
            : getChipsForStep(bookingStep, bookingDraft),
        },
      ]);
      return;
    }

    // "Keep ..." chip when editing existing details
    const keepMatch = rawText.match(/^Keep\s+"(.+)"$/i);
    if (keepMatch) {
      if (bookingStep === 1 && bookingDraft.name) {
        const nextStep: BookingStep = 2;
        setBookingStep(nextStep);
        setRetryCount(0);
        appendBotMessages([
          {
            text: getBookingQuestion(nextStep, bookingDraft.name),
            quickReplies: getChipsForStep(nextStep, bookingDraft),
          },
        ]);
        return;
      }
      if (bookingStep === 3 && bookingDraft.businessType) {
        const nextStep: BookingStep = 4;
        setAwaitingOtherDescription(false);
        setBookingStep(nextStep);
        setRetryCount(0);
        appendBotMessages([
          {
            text: getBookingQuestion(nextStep, bookingDraft.name),
            quickReplies: getChipsForStep(nextStep, bookingDraft),
          },
        ]);
        return;
      }
      if (bookingStep === 6 && bookingDraft.email) {
        const nextStep: BookingStep = 7;
        setBookingStep(nextStep);
        setRetryCount(0);
        appendBotMessages([
          {
            text: getBookingQuestion(nextStep, bookingDraft.name),
            quickReplies: getChipsForStep(nextStep, bookingDraft),
          },
        ]);
        return;
      }
      if (bookingStep === 7 && bookingDraft.phone) {
        setBookingActive(false);
        setIsEditing(false);
        setRetryCount(0);
        appendBotMessages([finalizeBookingCompletion(bookingDraft)]);
        return;
      }
    }

    // 2b. Step 3 "Other" follow-up short note capture
    if (awaitingOtherDescription && bookingStep === 3) {
      const norm = normalizeText(rawText);
      const cleanNote = rawText.trim().replace(/\s+/g, ' ');

      if (
        rawText.includes('?') &&
        !matchKnowledgeIntent(rawText).isUnknown &&
        !matchKnowledgeIntent(rawText).startBooking
      ) {
        const knowledge = matchKnowledgeIntent(rawText);
        const filteredActions = knowledge.actions?.filter(
          (a) => a.type !== 'open-form'
        );
        appendBotMessages([
          {
            text: `${knowledge.text} Back to your booking: Please write a short note describing you or your business.`,
            actions:
              filteredActions && filteredActions.length > 0
                ? filteredActions
                : undefined,
            quickReplies: [],
          },
        ]);
        return;
      }

      const isSkipNote =
        norm === 'skip' ||
        norm === 'skip for now' ||
        norm === 'other' ||
        norm === 'none' ||
        norm === 'na';

      const formattedBusinessType =
        isSkipNote || !cleanNote
          ? 'Other'
          : /^other\b/i.test(cleanNote)
            ? cleanNote.charAt(0).toUpperCase() + cleanNote.slice(1)
            : `Other — ${cleanNote.charAt(0).toUpperCase() + cleanNote.slice(1)}`;

      const updatedDraft: BookingDraft = {
        ...bookingDraft,
        businessType: formattedBusinessType,
      };

      setAwaitingOtherDescription(false);
      setBookingDraft(updatedDraft);
      setRetryCount(0);

      const nextStep: BookingStep | null = isEditing
        ? 4
        : getNextMissingStep(updatedDraft);

      if (!nextStep) {
        setBookingActive(false);
        setIsEditing(false);
        appendBotMessages([finalizeBookingCompletion(updatedDraft)]);
        return;
      }

      setBookingStep(nextStep);
      appendBotMessages([
        {
          text: getBookingQuestion(nextStep, updatedDraft.name),
          quickReplies: getChipsForStep(nextStep, updatedDraft),
        },
      ]);
      return;
    }

    if (bookingStep === 3 && normalizeText(rawText) === 'other') {
      setAwaitingOtherDescription(true);
      setRetryCount(0);
      appendBotMessages([
        {
          text: 'Please write a short note describing you or your business.',
          quickReplies: [],
        },
      ]);
      return;
    }

    if (bookingStep === 3 && /^other[\s:—–-]+.+$/i.test(rawText.trim())) {
      const detail = rawText.trim().replace(/^other[\s:—–-]+/i, '').trim();
      const updatedDraft: BookingDraft = {
        ...bookingDraft,
        businessType: `Other — ${detail.charAt(0).toUpperCase() + detail.slice(1)}`,
      };
      setAwaitingOtherDescription(false);
      setBookingDraft(updatedDraft);
      setRetryCount(0);
      const nextStep: BookingStep | null = isEditing
        ? 4
        : getNextMissingStep(updatedDraft);
      if (!nextStep) {
        setBookingActive(false);
        setIsEditing(false);
        appendBotMessages([finalizeBookingCompletion(updatedDraft)]);
        return;
      }
      setBookingStep(nextStep);
      appendBotMessages([
        {
          text: getBookingQuestion(nextStep, updatedDraft.name),
          quickReplies: getChipsForStep(nextStep, updatedDraft),
        },
      ]);
      return;
    }

    // 3. Extract slots from message
    const extracted = extractBookingSlots(rawText, bookingStep);
    const hasCurrentSlotAnswer =
      (bookingStep === 1 && Boolean(extracted.name)) ||
      (bookingStep === 2 && Boolean(extracted.service)) ||
      (bookingStep === 3 && Boolean(extracted.businessType)) ||
      (bookingStep === 4 && Boolean(extracted.day)) ||
      (bookingStep === 5 && Boolean(extracted.time)) ||
      (bookingStep === 6 && Boolean(extracted.email)) ||
      (bookingStep === 7 && Boolean(extracted.phone));

    const hasAnySlot =
      Boolean(extracted.name) ||
      Boolean(extracted.service) ||
      Boolean(extracted.businessType) ||
      Boolean(extracted.day) ||
      Boolean(extracted.time) ||
      Boolean(extracted.email) ||
      Boolean(extracted.phone);

    // 4. Mid-flow unrelated question or unclear fallback
    if (!hasCurrentSlotAnswer && !hasAnySlot) {
      const knowledge = matchKnowledgeIntent(rawText);
      if (!knowledge.isUnknown && !knowledge.startBooking) {
        const filteredActions = knowledge.actions?.filter(
          (a) => a.type !== 'open-form'
        );
        appendBotMessages([
          {
            text: `${knowledge.text} Back to your booking: ${getBookingQuestion(
              bookingStep,
              bookingDraft.name
            )}`,
            actions:
              filteredActions && filteredActions.length > 0
                ? filteredActions
                : undefined,
            quickReplies: getChipsForStep(bookingStep, bookingDraft),
          },
        ]);
        return;
      }

      if (retryCount === 0) {
        setRetryCount(1);
        appendBotMessages([
          {
            text: `I didn't quite catch that. ${getBookingQuestion(
              bookingStep,
              bookingDraft.name
            )}`,
            quickReplies: getChipsForStep(bookingStep, bookingDraft),
          },
        ]);
        return;
      }

      const fallbackDraft: BookingDraft = { ...bookingDraft };
      if (bookingStep === 1) fallbackDraft.name = 'Not specified';
      if (bookingStep === 2) fallbackDraft.service = 'Not specified';
      if (bookingStep === 3) fallbackDraft.businessType = 'Not specified';
      if (bookingStep === 4) fallbackDraft.day = 'Not specified';
      if (bookingStep === 5) fallbackDraft.time = 'Not specified';
      if (bookingStep === 6) fallbackDraft.email = 'Not specified';
      if (bookingStep === 7) fallbackDraft.phone = 'Not specified';

      setBookingDraft(fallbackDraft);
      setRetryCount(0);

      const nextAfterFallback: BookingStep | null =
        isEditing && bookingStep < 7
          ? ((bookingStep + 1) as BookingStep)
          : getNextMissingStep(fallbackDraft);
      if (!nextAfterFallback) {
        setBookingActive(false);
        setIsEditing(false);
        appendBotMessages([finalizeBookingCompletion(fallbackDraft)]);
        return;
      }

      setBookingStep(nextAfterFallback);
      appendBotMessages([
        {
          text: getBookingQuestion(nextAfterFallback, fallbackDraft.name),
          quickReplies: getChipsForStep(nextAfterFallback, fallbackDraft),
        },
      ]);
      return;
    }

    // 5. Merge extracted slots
    const updatedDraft: BookingDraft = {
      name: extracted.name ?? bookingDraft.name,
      service: extracted.service ?? bookingDraft.service,
      businessType: extracted.businessType ?? bookingDraft.businessType,
      day: extracted.day ?? bookingDraft.day,
      time: extracted.time ?? bookingDraft.time,
      email: extracted.email ?? bookingDraft.email,
      phone: extracted.phone ?? bookingDraft.phone,
    };

    setBookingDraft(updatedDraft);
    setRetryCount(0);

    let nextStep: BookingStep | null = null;
    if (isEditing) {
      if (bookingStep === 7 || (bookingStep === 6 && Boolean(extracted.phone))) {
        nextStep = null;
      } else {
        nextStep = (bookingStep + 1) as BookingStep;
      }
    } else {
      nextStep = getNextMissingStep(updatedDraft);
    }

    if (!nextStep) {
      setBookingActive(false);
      setIsEditing(false);
      appendBotMessages([finalizeBookingCompletion(updatedDraft)]);
      return;
    }

    setBookingStep(nextStep);
    appendBotMessages([
      {
        text: getBookingQuestion(nextStep, updatedDraft.name),
        quickReplies: getChipsForStep(nextStep, updatedDraft),
      },
    ]);
  };

  const handleUserMessage = (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed) return;

    if (isStreaming) {
      finishStreamingImmediately();
    }

    const hasStrictSensitive = containsSensitiveInfo(trimmed, true);
    const hasContactOrSensitive = containsSensitiveInfo(trimmed, false);
    const pendingResponse = !bookingActive ? matchKnowledgeIntent(trimmed) : null;
    const allowContactInThisTurn =
      bookingActive || Boolean(pendingResponse?.startBooking);

    const displayUserText = hasStrictSensitive || (!allowContactInThisTurn && hasContactOrSensitive)
      ? '[Contact / financial details omitted for privacy]'
      : trimmed;

    userScrolledUpRef.current = false;
    setShowScrollLatest(false);

    setMessages((prev) => [
      ...prev,
      {
        id: `user-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        sender: 'user',
        text: displayUserText,
      },
    ]);
    setInputValue('');

    if (bookingActive) {
      handleBookingTurn(trimmed);
      return;
    }

    if (hasStrictSensitive || (!pendingResponse?.startBooking && hasContactOrSensitive)) {
      appendBotMessages([
        {
          text: 'For your privacy, please enter contact details in the secure form.',
          actions: [{ type: 'open-form', label: 'Open booking form' }],
        },
      ]);
      return;
    }

    const response = pendingResponse!;
    if (response.startBooking) {
      startBookingFlow(trimmed);
      return;
    }

    appendBotMessages([
      {
        text: response.text,
        actions: response.actions,
        quickReplies: response.quickReplies,
      },
    ]);
  };

  const handleOpenFormAction = (summaryDraft?: BookingDraft) => {
    const draft = summaryDraft || bookingDraft;
    prefillSeqRef.current += 1;

    const cleanName =
      draft.name && draft.name !== 'Not specified' ? draft.name : '';
    const cleanEmail =
      draft.email && draft.email !== 'Not specified' ? draft.email : '';
    const cleanPhone =
      draft.phone && draft.phone !== 'Not specified' ? draft.phone : '';
    const validType =
      draft.businessType && VALID_BUSINESS_TYPES.has(draft.businessType)
        ? draft.businessType
        : '';
    const servicePart = draft.service || 'Not specified';
    const dayPart = draft.day || 'Not specified';
    const timePart = draft.time || 'Not specified';

    onOpenBookingForm({
      id: prefillSeqRef.current,
      name: cleanName,
      email: cleanEmail,
      phone: cleanPhone,
      businessType: validType,
      notes: `Need: ${servicePart}. Preferred: ${dayPart}, ${timePart}. (Collected by chat assistant)`,
    });

    setMode('idle');
    const contactEl = document.getElementById('contact');
    if (contactEl) {
      contactEl.scrollIntoView({
        behavior: reducedMotion ? 'auto' : 'smooth',
      });
    }
  };

  const handleActionClick = (action: BotAction, summary?: BookingDraft) => {
    if (action.type === 'start-booking') {
      startBookingFlow();
    } else if (action.type === 'open-form') {
      handleOpenFormAction(summary);
    }
  };

  useEffect(() => {
    const handleOpenBooking = () => {
      setMode('open');
      if (!bookingActive && messages.length === 0) {
        handleUserMessage('(04) Book a free consultation');
      } else if (!bookingActive) {
        startBookingFlow();
      }
    };
    window.addEventListener('open-chatbot-booking', handleOpenBooking);
    return () =>
      window.removeEventListener('open-chatbot-booking', handleOpenBooking);
  });

  const handleNewChat = () => {
    if (typingTimerRef.current !== null) window.clearTimeout(typingTimerRef.current);
    if (streamTimerRef.current !== null) window.clearTimeout(streamTimerRef.current);
    setIsTyping(false);
    setStreamingMsgId(null);
    setQueuedBotMsgs([]);
    setRevealedCount(0);
    setMessages([]);
    setInputValue('');
    setBookingActive(false);
    setBookingStep(1);
    setBookingDraft({});
    setRetryCount(0);
    setIsEditing(false);
    setAwaitingOtherDescription(false);
    setShowScrollLatest(false);
    userScrolledUpRef.current = false;
    textareaRef.current?.focus();
  };

  const handleIdleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      setMode('open');
      return;
    }
    if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      setInputValue((prev) => prev + e.key);
      setMode('open');
    }
  };

  const handleTextareaKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      if (isStreaming) return;
      if (inputValue.trim()) {
        handleUserMessage(inputValue);
      }
    }
  };

  const handleComposerSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isStreaming) {
      finishStreamingImmediately();
      return;
    }
    if (!inputValue.trim()) return;
    handleUserMessage(inputValue);
  };

  // Latest bot message index for quick-reply chips
  let latestBotIdx = -1;
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i].sender === 'bot') {
      latestBotIdx = i;
      break;
    }
  }

  const isMiddleIdle = BOT_IDLE_POSITION === 'middle-center';
  const showWelcome = messages.length === 0;

  return (
    <>
      <style>{`
        .chatbot-morph-shell {
          position: fixed;
          left: 50%;
          background-color: #FFFFFF;
          border: 1px solid #091326;
          border-radius: 0 !important;
          box-shadow: 0 12px 40px rgba(9, 19, 38, 0.18) !important;
          font-family: 'DM Sans', sans-serif;
          overflow: hidden;
          transition:
            width 0.5s cubic-bezier(0.22, 1, 0.36, 1),
            height 0.5s cubic-bezier(0.22, 1, 0.36, 1),
            top 0.5s cubic-bezier(0.22, 1, 0.36, 1),
            opacity 0.6s cubic-bezier(0.22, 1, 0.36, 1),
            transform 0.6s cubic-bezier(0.22, 1, 0.36, 1);
        }

        .chatbot-morph-shell[data-mode="idle"] {
          z-index: 60;
          width: calc(100vw - 32px);
          height: 56px;
          top: ${isMiddleIdle ? '50dvh' : 'calc(100dvh - 44px)'};
        }

        .chatbot-morph-shell[data-mode="open"] {
          z-index: 70;
          width: 100vw;
          height: 100dvh;
          top: 50dvh;
          border-width: 0;
          box-shadow: none !important;
        }

        @media (min-width: 768px) {
          .chatbot-morph-shell[data-mode="idle"] {
            width: 360px;
            height: 60px;
            top: ${isMiddleIdle ? '50dvh' : 'calc(100dvh - 62px)'};
          }

          .chatbot-morph-shell[data-mode="open"] {
            width: min(880px, 94vw);
            height: min(82vh, 780px);
            top: 50dvh;
            border-width: 1px;
            box-shadow: 0 12px 40px rgba(9, 19, 38, 0.18) !important;
          }
        }

        .chatbot-backdrop {
          background-color: rgba(9, 19, 38, 0.45);
          transition: opacity 0.4s cubic-bezier(0.22, 1, 0.36, 1);
        }

        .chatbot-idle-layer {
          transition: opacity 0.15s ease;
        }
        .chatbot-morph-shell[data-mode="idle"] .chatbot-idle-layer {
          opacity: 1;
          pointer-events: auto;
          transition: opacity 0.2s ease 0.25s;
        }
        .chatbot-morph-shell[data-mode="open"] .chatbot-idle-layer {
          opacity: 0;
          pointer-events: none;
          transition: opacity 0.15s ease;
        }

        .chatbot-open-layer {
          transition: opacity 0.15s ease;
        }
        .chatbot-morph-shell[data-mode="open"] .chatbot-open-layer {
          opacity: 1;
          pointer-events: auto;
          transition: opacity 0.25s ease 0.25s;
        }
        .chatbot-morph-shell[data-mode="idle"] .chatbot-open-layer {
          opacity: 0;
          pointer-events: none;
          transition: opacity 0.15s ease;
        }

        .chatbot-idle-arrow {
          background-color: #1E2947;
          transition: background-color 0.3s cubic-bezier(0.22, 1, 0.36, 1);
        }
        .chatbot-idle-btn:hover .chatbot-idle-arrow {
          background-color: #091326;
        }

        .chatbot-placeholder-text {
          transition: opacity 0.3s ease;
        }

        @keyframes chatbotSquarePulse {
          0%, 80%, 100% { opacity: 0.25; }
          40% { opacity: 1; }
        }
        .chatbot-square-pulse {
          animation: chatbotSquarePulse 1s infinite ease-in-out;
        }

        @media (prefers-reduced-motion: reduce) {
          .chatbot-morph-shell,
          .chatbot-backdrop,
          .chatbot-idle-layer,
          .chatbot-open-layer,
          .chatbot-idle-arrow,
          .chatbot-placeholder-text,
          .chatbot-square-pulse {
            transition: none !important;
            animation: none !important;
          }
        }
      `}</style>

      {/* Dimmed Backdrop (Desktop only; mobile open window is full-screen with no backdrop) */}
      <div
        aria-hidden="true"
        onClick={() => setMode('idle')}
        className={`hidden md:block fixed inset-0 z-[65] chatbot-backdrop ${
          isOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
      />

      {/* Single Morphing Shell: grows from small idle bar -> large centered window */}
      <div
        ref={shellRef}
        data-mode={mode}
        role={isOpen ? 'dialog' : undefined}
        aria-modal={isOpen ? true : undefined}
        aria-label={isOpen ? `Chat with ${FIRM.name}` : undefined}
        className="chatbot-morph-shell"
        style={{
          opacity: entered ? 1 : 0,
          pointerEvents: entered ? 'auto' : 'none',
          transform: `translate(-50%, calc(-50% + ${entered ? '0px' : '24px'}))`,
        }}
      >
        {/* ═══ IDLE BAR LAYER ═══ */}
        <div
          aria-hidden={isOpen}
          className="chatbot-idle-layer absolute inset-0"
        >
          <button
            ref={idleButtonRef}
            type="button"
            tabIndex={isOpen ? -1 : 0}
            aria-expanded={false}
            aria-label={`Open chat with ${FIRM.name}`}
            onClick={() => setMode('open')}
            onKeyDown={handleIdleKeyDown}
            className="chatbot-idle-btn w-full h-full bg-transparent border-0 pl-[20px] pr-[6px] md:pr-[7px] flex items-center gap-[12px] cursor-pointer text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#091326]"
          >
            {/* 20px thin-line speech bubble icon */}
            <svg
              width="20"
              height="20"
              viewBox="0 0 20 20"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              className="shrink-0"
              aria-hidden="true"
            >
              <path
                d="M2.5 3.5H17.5V14H7.5L3.5 17.5V14H2.5V3.5Z"
                stroke="#091326"
                strokeWidth="1.5"
              />
            </svg>

            {/* Rotating placeholder */}
            <span
              className="chatbot-placeholder-text flex-1 text-[17px] leading-none font-normal text-[#5F6672] truncate"
              style={{ opacity: placeholderVisible ? 1 : 0 }}
            >
              {IDLE_PLACEHOLDERS[placeholderIndex]}
            </span>

            {/* 44x44 navy square with thin white arrow-up */}
            <span
              aria-hidden="true"
              className="chatbot-idle-arrow w-[44px] h-[44px] shrink-0 flex items-center justify-center"
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 18 18"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
              >
                <line
                  x1="9"
                  y1="14.5"
                  x2="9"
                  y2="3.5"
                  stroke="#FFFFFF"
                  strokeWidth="1.5"
                />
                <polyline
                  points="4,8.5 9,3.5 14,8.5"
                  fill="none"
                  stroke="#FFFFFF"
                  strokeWidth="1.5"
                />
              </svg>
            </span>
          </button>
        </div>

        {/* ═══ OPEN WINDOW LAYER ═══ */}
        <div
          aria-hidden={!isOpen}
          className="chatbot-open-layer absolute inset-0 flex flex-col bg-[#FFFFFF] pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] md:pt-0 md:pb-0"
        >
          {/* TOP BAR: 72px, 1px bottom rule #091326 */}
          <header className="h-[72px] shrink-0 bg-[#FFFFFF] border-b border-[#091326] px-[20px] md:px-[28px] flex items-center justify-between">
            <div className="min-w-0">
              <div className="text-[20px] leading-[1.15] font-bold text-[#091326] truncate">
                {FIRM.name}
              </div>
              <div className="uppercase text-[11px] leading-none tracking-[0.2em] font-normal text-[#5F6672] mt-[5px]">
                AI ASSISTANT
              </div>
            </div>

            <div className="flex items-center gap-[4px] shrink-0">
              {/* New chat (plus) */}
              <button
                type="button"
                tabIndex={isOpen ? 0 : -1}
                onClick={handleNewChat}
                aria-label="New chat"
                title="New chat"
                className="w-[44px] h-[44px] flex items-center justify-center bg-transparent hover:bg-[#E6E7E9] border-0 text-[#091326] cursor-pointer transition-colors duration-200"
              >
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 18 18"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                  aria-hidden="true"
                >
                  <line x1="9" y1="3" x2="9" y2="15" stroke="#091326" strokeWidth="1.5" />
                  <line x1="3" y1="9" x2="15" y2="9" stroke="#091326" strokeWidth="1.5" />
                </svg>
              </button>

              {/* Minimize (chevron-down) */}
              <button
                type="button"
                tabIndex={isOpen ? 0 : -1}
                onClick={() => setMode('idle')}
                aria-label="Minimize chat"
                title="Minimize"
                className="w-[44px] h-[44px] flex items-center justify-center bg-transparent hover:bg-[#E6E7E9] border-0 text-[#091326] cursor-pointer transition-colors duration-200"
              >
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 18 18"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                  aria-hidden="true"
                >
                  <polyline
                    points="4,6.5 9,11.5 14,6.5"
                    fill="none"
                    stroke="#091326"
                    strokeWidth="1.5"
                  />
                </svg>
              </button>

              {/* Close (X) */}
              <button
                type="button"
                tabIndex={isOpen ? 0 : -1}
                onClick={() => setMode('idle')}
                aria-label="Close chat"
                title="Close"
                className="w-[44px] h-[44px] -mr-[6px] flex items-center justify-center bg-transparent hover:bg-[#E6E7E9] border-0 text-[#091326] cursor-pointer transition-colors duration-200"
              >
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 18 18"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                  aria-hidden="true"
                >
                  <line x1="3.5" y1="3.5" x2="14.5" y2="14.5" stroke="#091326" strokeWidth="1.5" />
                  <line x1="14.5" y1="3.5" x2="3.5" y2="14.5" stroke="#091326" strokeWidth="1.5" />
                </svg>
              </button>
            </div>
          </header>

          {/* BOOKING STEP PROGRESS BAR (shown during active multi-step booking flow) */}
          {bookingActive && (
            <div
              role="progressbar"
              aria-valuemin={1}
              aria-valuemax={7}
              aria-valuenow={bookingStep}
              aria-valuetext={`Step ${bookingStep} of 7: ${
                awaitingOtherDescription
                  ? 'Describe your business'
                  : BOOKING_STEP_LABELS[bookingStep]
              }`}
              className="shrink-0 bg-[#FFFFFF] border-b border-[#091326] px-[20px] md:px-[28px] py-[12px]"
            >
              <div className="w-full max-w-[720px] mx-auto">
                <div className="flex items-center justify-between gap-3 mb-[8px]">
                  <span className="uppercase text-[11px] leading-none tracking-[0.2em] font-bold text-[#1E2947]">
                    STEP 0{bookingStep} OF 07 —{' '}
                    {awaitingOtherDescription
                      ? 'Describe your business'
                      : BOOKING_STEP_LABELS[bookingStep]}
                  </span>
                  <div
                    className="hidden sm:flex items-center gap-[10px]"
                    aria-hidden="true"
                  >
                    {([1, 2, 3, 4, 5, 6, 7] as BookingStep[]).map((step) => {
                      const isCurrent = step === bookingStep;
                      const isDone = step < bookingStep;
                      return (
                        <span
                          key={step}
                          className={`text-[11px] leading-none tracking-[0.15em] ${
                            isCurrent
                              ? 'font-bold text-[#091326]'
                              : isDone
                                ? 'font-medium text-[#1E2947]'
                                : 'font-normal text-[#5F6672]'
                          }`}
                        >
                          (0{step})
                        </span>
                      );
                    })}
                  </div>
                </div>

                <div
                  className="grid grid-cols-7 gap-[4px] w-full"
                  aria-hidden="true"
                >
                  {([1, 2, 3, 4, 5, 6, 7] as BookingStep[]).map((step) => {
                    const isFilled = step <= bookingStep;
                    return (
                      <span
                        key={step}
                        className={`h-[4px] block ${
                          reducedMotion ? '' : 'transition-colors duration-300'
                        } ${isFilled ? 'bg-[#1E2947]' : 'bg-[#E6E7E9]'}`}
                      />
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* BODY: Welcome Screen OR Conversation View */}
          <div className="relative flex-1 min-h-0 flex flex-col">
            <div
              ref={scrollAreaRef}
              onScroll={handleScrollAreaScroll}
              aria-live="polite"
              className="flex-1 overflow-y-auto px-[20px] md:px-[28px] py-[28px]"
            >
              {showWelcome ? (
                /* ═══ WELCOME SCREEN ═══ */
                <div className="min-h-full flex flex-col items-center justify-center py-[12px]">
                  <h2 className="m-0 text-center font-bold tracking-[-0.02em] text-[#091326] text-[36px] leading-[1.08] md:text-[56px] md:leading-[56px]">
                    How can we help?
                  </h2>

                  <p className="m-0 mt-[24px] text-center text-[19px] leading-[28px] font-normal text-[#5F6672] max-w-[580px]">
                    Ask about our services, pricing, or booking a free consultation.
                  </p>

                  <div className="mt-[40px] w-full max-w-[720px] grid grid-cols-1 md:grid-cols-2 gap-[14px]">
                    {WELCOME_SUGGESTIONS.map((prompt) => (
                      <button
                        key={prompt}
                        type="button"
                        tabIndex={isOpen ? 0 : -1}
                        onClick={() => handleUserMessage(prompt)}
                        className="group border border-[#091326] bg-[#FFFFFF] hover:bg-[#1E2947] hover:border-[#1E2947] text-[#091326] hover:text-[#FFFFFF] px-[24px] py-[20px] flex items-center justify-between gap-[16px] text-left cursor-pointer transition-colors duration-300"
                      >
                        <span className="text-[18px] leading-[26px] font-normal">
                          {prompt}
                        </span>
                        <svg
                          width="18"
                          height="18"
                          viewBox="0 0 18 18"
                          fill="none"
                          xmlns="http://www.w3.org/2000/svg"
                          className="shrink-0"
                          aria-hidden="true"
                        >
                          <line
                            x1="4.5"
                            y1="13.5"
                            x2="13.5"
                            y2="4.5"
                            stroke="currentColor"
                            strokeWidth="1.5"
                          />
                          <polyline
                            points="6.5,4.5 13.5,4.5 13.5,11.5"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.5"
                          />
                        </svg>
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                /* ═══ CONVERSATION VIEW ═══ */
                <div className="w-full max-w-[720px] mx-auto flex flex-col gap-[28px]">
                  {messages.map((msg, idx) => {
                    const isBot = msg.sender === 'bot';
                    const isThisStreaming = msg.id === streamingMsgId;
                    const visibleText = isThisStreaming
                      ? msg.text.slice(0, revealedCount)
                      : msg.text;
                    const isDoneRevealing = !isThisStreaming;
                    const showChips =
                      isBot && idx === latestBotIdx && isDoneRevealing && !isTyping;

                    if (!isBot) {
                      return (
                        <div key={msg.id} className="flex justify-end w-full">
                          <div className="max-w-[80%] bg-[#1E2947] text-[#FFFFFF] px-[20px] py-[14px] text-[18px] leading-[28px] font-normal whitespace-pre-wrap">
                            {msg.text}
                          </div>
                        </div>
                      );
                    }

                    return (
                      <div key={msg.id} className="w-full flex flex-col items-start">
                        <div className="w-full flex items-start gap-[8px]">
                          {/* 10px navy square marker */}
                          <span
                            aria-hidden="true"
                            className="w-[10px] h-[10px] bg-[#1E2947] shrink-0 mt-[9px] block"
                          />

                          <div className="flex-1 min-w-0 text-[18px] leading-[28px] font-normal text-[#091326]">
                            <p className="m-0 whitespace-pre-wrap">{visibleText}</p>

                            {/* Summary Card (existing look, revealed after text completes) */}
                            {isDoneRevealing && msg.summary && (
                              <div className="mt-4 bg-[#E6E7E9] border border-[#091326] border-l-[4px] border-l-[#091326] p-[14px] text-[16px] leading-[24px] text-[#091326]">
                                <div>
                                  <span className="font-bold">Name:</span>{' '}
                                  {msg.summary.name}
                                </div>
                                <div>
                                  <span className="font-bold">Email:</span>{' '}
                                  {msg.summary.email}
                                </div>
                                <div>
                                  <span className="font-bold">Phone:</span>{' '}
                                  {msg.summary.phone}
                                </div>
                                <div>
                                  <span className="font-bold">Looking for:</span>{' '}
                                  {msg.summary.service}
                                </div>
                                <div>
                                  <span className="font-bold">Client type:</span>{' '}
                                  {msg.summary.businessType}
                                </div>
                                <div>
                                  <span className="font-bold">Preferred day:</span>{' '}
                                  {msg.summary.day}
                                </div>
                                <div>
                                  <span className="font-bold">Preferred time:</span>{' '}
                                  {msg.summary.time}
                                </div>
                              </div>
                            )}

                            {/* Action Buttons (existing look, revealed after text completes) */}
                            {isDoneRevealing && msg.actions && msg.actions.length > 0 && (
                              <div className="mt-4 flex flex-wrap gap-2">
                                {msg.actions.map((action, aIdx) => {
                                  if (action.href) {
                                    return (
                                      <a
                                        key={aIdx}
                                        tabIndex={isOpen ? 0 : -1}
                                        href={action.href}
                                        target={action.external ? '_blank' : undefined}
                                        rel={
                                          action.external
                                            ? 'noopener noreferrer'
                                            : undefined
                                        }
                                        className="h-[60px] px-[20px] border border-[#091326] bg-transparent text-[#091326] hover:bg-[#1E2947] hover:text-[#FFFFFF] hover:border-[#1E2947] text-[16px] font-normal inline-flex items-center justify-center no-underline transition-colors duration-300"
                                      >
                                        {action.label}
                                      </a>
                                    );
                                  }

                                  const isPrimary =
                                    action.type === 'start-booking' ||
                                    action.type === 'open-form';

                                  return (
                                    <button
                                      key={aIdx}
                                      type="button"
                                      tabIndex={isOpen ? 0 : -1}
                                      onClick={() =>
                                        handleActionClick(action, msg.summary)
                                      }
                                      className={`h-[60px] px-[20px] text-[16px] font-normal inline-flex items-center justify-center cursor-pointer transition-colors duration-300 ${
                                        isPrimary
                                          ? 'bg-[#1E2947] text-[#FFFFFF] border border-[#1E2947] hover:bg-[#091326] hover:border-[#091326]'
                                          : 'bg-transparent text-[#091326] border border-[#091326] hover:bg-[#1E2947] hover:text-[#FFFFFF] hover:border-[#1E2947]'
                                      }`}
                                    >
                                      {action.label}
                                    </button>
                                  );
                                })}
                              </div>
                            )}

                            {/* Edit my details link */}
                            {isDoneRevealing && msg.showEditLink && msg.summary && (
                              <div className="mt-3">
                                <button
                                  type="button"
                                  tabIndex={isOpen ? 0 : -1}
                                  onClick={() => startBookingFlow(undefined, msg.summary)}
                                  className="bg-transparent border-0 p-0 text-[15px] text-[#091326] underline underline-offset-4 cursor-pointer hover:text-[#1E2947]"
                                >
                                  Edit my details
                                </button>
                              </div>
                            )}

                            {/* Quick-reply chips under latest completed bot message */}
                            {showChips &&
                              msg.quickReplies &&
                              msg.quickReplies.length > 0 && (
                                <div className="mt-4 flex flex-wrap gap-2 max-w-full">
                                  {msg.quickReplies.map((chip) => (
                                    <button
                                      key={chip}
                                      type="button"
                                      tabIndex={isOpen ? 0 : -1}
                                      onClick={() => handleUserMessage(chip)}
                                      className="border border-[#091326] bg-transparent text-[#091326] text-[16px] leading-[1.2] px-[16px] py-[10px] hover:bg-[#1E2947] hover:text-[#FFFFFF] hover:border-[#1E2947] transition-colors duration-300 cursor-pointer text-left"
                                    >
                                      {chip}
                                    </button>
                                  ))}
                                </div>
                              )}
                          </div>
                        </div>
                      </div>
                    );
                  })}

                  {/* Typing Indicator: three 6px ink squares pulsing in sequence */}
                  {isTyping && (
                    <div className="w-full flex items-center gap-[8px]">
                      <span
                        aria-hidden="true"
                        className="w-[10px] h-[10px] bg-[#1E2947] shrink-0 block"
                      />
                      <div className="py-[8px] flex items-center gap-[6px]">
                        <span
                          className="w-[6px] h-[6px] bg-[#091326] block chatbot-square-pulse"
                          style={{ animationDelay: '0ms' }}
                        />
                        <span
                          className="w-[6px] h-[6px] bg-[#091326] block chatbot-square-pulse"
                          style={{ animationDelay: '200ms' }}
                        />
                        <span
                          className="w-[6px] h-[6px] bg-[#091326] block chatbot-square-pulse"
                          style={{ animationDelay: '400ms' }}
                        />
                      </div>
                    </div>
                  )}

                  <div ref={messagesEndRef} />
                </div>
              )}
            </div>

            {/* Scroll-to-latest square button when scrolled up */}
            {showScrollLatest && !showWelcome && (
              <button
                type="button"
                tabIndex={isOpen ? 0 : -1}
                onClick={() => {
                  userScrolledUpRef.current = false;
                  setShowScrollLatest(false);
                  scrollToLatest(true);
                }}
                aria-label="Scroll to latest message"
                title="Scroll to latest"
                className="absolute bottom-[12px] right-[20px] md:right-[28px] w-[40px] h-[40px] bg-[#FFFFFF] border border-[#091326] hover:bg-[#1E2947] text-[#091326] hover:text-[#FFFFFF] flex items-center justify-center cursor-pointer transition-colors duration-200"
              >
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 16 16"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                  aria-hidden="true"
                >
                  <line
                    x1="8"
                    y1="2.5"
                    x2="8"
                    y2="13"
                    stroke="currentColor"
                    strokeWidth="1.5"
                  />
                  <polyline
                    points="3.5,8.5 8,13 12.5,8.5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.5"
                  />
                </svg>
              </button>
            )}
          </div>

          {/* COMPOSER: bottom of window */}
          <div className="shrink-0 w-full px-[20px] md:px-[28px] pt-[20px] pb-[16px]">
            <div className="w-full max-w-[720px] mx-auto">
              <form
                onSubmit={handleComposerSubmit}
                className="relative border border-[#091326] bg-[#FFFFFF]"
              >
                <label htmlFor="chatbot-composer" className="sr-only">
                  Ask us anything
                </label>
                <textarea
                  id="chatbot-composer"
                  ref={textareaRef}
                  tabIndex={isOpen ? 0 : -1}
                  rows={1}
                  value={inputValue}
                  onChange={(e) => setInputValue(e.target.value)}
                  onKeyDown={handleTextareaKeyDown}
                  placeholder={
                    awaitingOtherDescription
                      ? 'Write a short note describing you or your business'
                      : 'Ask us anything'
                  }
                  className="w-full block border-0 bg-transparent text-[#091326] placeholder:text-[#5F6672] text-[18px] leading-[26px] pt-[18px] pb-[18px] pl-[20px] pr-[72px] resize-none focus:outline-none"
                />

                {isStreaming ? (
                  <button
                    type="submit"
                    tabIndex={isOpen ? 0 : -1}
                    aria-label="Stop response"
                    title="Stop"
                    className="absolute right-[9px] bottom-[9px] w-[44px] h-[44px] bg-[#1E2947] hover:bg-[#091326] border-0 flex items-center justify-center cursor-pointer transition-colors duration-300"
                  >
                    <span className="w-[14px] h-[14px] bg-[#FFFFFF] block" />
                  </button>
                ) : (
                  <button
                    type="submit"
                    tabIndex={isOpen ? 0 : -1}
                    disabled={!inputValue.trim()}
                    aria-label="Send message"
                    className={`absolute right-[9px] bottom-[9px] w-[44px] h-[44px] border-0 flex items-center justify-center transition-colors duration-300 ${
                      inputValue.trim()
                        ? 'bg-[#1E2947] hover:bg-[#091326] cursor-pointer'
                        : 'bg-[#C9CCD3] cursor-not-allowed'
                    }`}
                  >
                    <svg
                      width="18"
                      height="18"
                      viewBox="0 0 18 18"
                      fill="none"
                      xmlns="http://www.w3.org/2000/svg"
                      aria-hidden="true"
                    >
                      <line
                        x1="9"
                        y1="14.5"
                        x2="9"
                        y2="3.5"
                        stroke="#FFFFFF"
                        strokeWidth="1.5"
                      />
                      <polyline
                        points="4,8.5 9,3.5 14,8.5"
                        fill="none"
                        stroke="#FFFFFF"
                        strokeWidth="1.5"
                      />
                    </svg>
                  </button>
                )}
              </form>
              <p className="m-0 mt-[8px] text-center text-[12px] leading-[1.3] text-[#5F6672]">
                AI assistant. For personal tax advice, speak with a CPA.
              </p>
            </div>
          </div>
        </div>
      </div>
    </>
  );
};
