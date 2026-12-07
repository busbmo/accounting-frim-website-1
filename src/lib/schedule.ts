import type { ConsultationRecord } from './firebase';

export type SlotBucket = 'morning' | 'afternoon';

export interface ResolvedSchedule {
  date: Date;
  dateKey: string;
  shortDateLabel: string;
  fullDateLabel: string;
  slotBucket: SlotBucket;
  timeDisplay: string;
  shortTimeLabel: string;
  isEstimatedDate: boolean;
}

const WEEKDAY_INDEX: Record<string, number> = {
  sunday: 0,
  sun: 0,
  monday: 1,
  mon: 1,
  tuesday: 2,
  tue: 2,
  tues: 2,
  wednesday: 3,
  wed: 3,
  thursday: 4,
  thu: 4,
  thur: 4,
  thurs: 4,
  friday: 5,
  fri: 5,
  saturday: 6,
  sat: 6,
};

export function toDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function parseDateKey(dateKey: string): Date {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0, 0);
}

function nextWeekdayFromBase(base: Date, targetWeekday: number): Date {
  const result = new Date(
    base.getFullYear(),
    base.getMonth(),
    base.getDate(),
    12,
    0,
    0,
    0
  );
  const diff = (targetWeekday - result.getDay() + 7) % 7;
  result.setDate(result.getDate() + diff);
  return result;
}

function nextBusinessDayFromBase(base: Date): Date {
  const result = new Date(
    base.getFullYear(),
    base.getMonth(),
    base.getDate(),
    12,
    0,
    0,
    0
  );
  const dow = result.getDay();
  if (dow === 6) {
    result.setDate(result.getDate() + 2);
  } else if (dow === 0) {
    result.setDate(result.getDate() + 1);
  }
  return result;
}

function resolveDateFromDayField(
  dayRaw: string,
  createdAtMs: number
): { date: Date; isEstimatedDate: boolean } {
  const baseDate = new Date(createdAtMs || Date.now());
  const baseNoon = new Date(
    baseDate.getFullYear(),
    baseDate.getMonth(),
    baseDate.getDate(),
    12,
    0,
    0,
    0
  );
  const cleaned = dayRaw.trim().toLowerCase();

  if (!cleaned || cleaned === 'not specified' || cleaned.includes('any')) {
    return {
      date: nextBusinessDayFromBase(baseNoon),
      isEstimatedDate: true,
    };
  }

  if (cleaned === 'today') {
    return { date: baseNoon, isEstimatedDate: false };
  }

  if (cleaned === 'tomorrow') {
    const tmr = new Date(baseNoon);
    tmr.setDate(tmr.getDate() + 1);
    return { date: tmr, isEstimatedDate: false };
  }

  for (const [token, idx] of Object.entries(WEEKDAY_INDEX)) {
    const re = new RegExp(`\\b${token}\\b`, 'i');
    if (re.test(cleaned)) {
      return {
        date: nextWeekdayFromBase(baseNoon, idx),
        isEstimatedDate: false,
      };
    }
  }

  // Try parsing ISO or explicit calendar dates (e.g. "2026-12-10" or "Dec 10")
  const isoMatch = cleaned.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (isoMatch) {
    const parsed = new Date(
      Number(isoMatch[1]),
      Number(isoMatch[2]) - 1,
      Number(isoMatch[3]),
      12,
      0,
      0,
      0
    );
    if (!Number.isNaN(parsed.getTime())) {
      return { date: parsed, isEstimatedDate: false };
    }
  }

  const parsedTimestamp = Date.parse(dayRaw);
  if (!Number.isNaN(parsedTimestamp)) {
    const d = new Date(parsedTimestamp);
    if (d.getFullYear() < 2015) {
      d.setFullYear(baseNoon.getFullYear());
    }
    return {
      date: new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12, 0, 0, 0),
      isEstimatedDate: false,
    };
  }

  return {
    date: nextBusinessDayFromBase(baseNoon),
    isEstimatedDate: true,
  };
}

function resolveTimeField(timeRaw: string): {
  slotBucket: SlotBucket;
  timeDisplay: string;
  shortTimeLabel: string;
} {
  const trimmed = timeRaw.trim();
  const lower = trimmed.toLowerCase();

  if (lower.includes('afternoon') || lower.includes('evening')) {
    return {
      slotBucket: 'afternoon',
      timeDisplay: 'Afternoon (12:00 PM – 5:00 PM)',
      shortTimeLabel: 'Afternoon',
    };
  }

  if (lower.includes('morning')) {
    return {
      slotBucket: 'morning',
      timeDisplay: 'Morning (9:00 AM – 12:00 PM)',
      shortTimeLabel: 'Morning',
    };
  }

  const amPmMatch = lower.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/);
  if (amPmMatch) {
    let hour = Number(amPmMatch[1]);
    const period = amPmMatch[3];
    if (period === 'pm' && hour < 12) hour += 12;
    if (period === 'am' && hour === 12) hour = 0;
    const isMorning = hour < 12;
    return {
      slotBucket: isMorning ? 'morning' : 'afternoon',
      timeDisplay: trimmed,
      shortTimeLabel: trimmed,
    };
  }

  const twentyFourMatch = lower.match(/\b(\d{1,2}):(\d{2})\b/);
  if (twentyFourMatch) {
    const hour = Number(twentyFourMatch[1]);
    const isMorning = hour < 12;
    return {
      slotBucket: isMorning ? 'morning' : 'afternoon',
      timeDisplay: trimmed,
      shortTimeLabel: trimmed,
    };
  }

  return {
    slotBucket: 'morning',
    timeDisplay: 'Morning (9:00 AM – 12:00 PM)',
    shortTimeLabel: 'Morning',
  };
}

export function resolveConsultationSchedule(
  record: ConsultationRecord
): ResolvedSchedule {
  const { date, isEstimatedDate } = resolveDateFromDayField(
    record.day,
    record.createdAtMs
  );
  const { slotBucket, timeDisplay, shortTimeLabel } = resolveTimeField(
    record.time
  );

  const shortDateLabel = date.toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
  const fullDateLabel = date.toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });

  return {
    date,
    dateKey: toDateKey(date),
    shortDateLabel,
    fullDateLabel,
    slotBucket,
    timeDisplay,
    shortTimeLabel,
    isEstimatedDate,
  };
}
