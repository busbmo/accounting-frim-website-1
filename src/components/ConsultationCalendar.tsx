import React, { useMemo } from 'react';
import {
  Calendar as CalendarIcon,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Pencil,
} from 'lucide-react';
import type { ConsultationRecord, ConsultationStatus } from '../lib/firebase';
import {
  parseDateKey,
  resolveConsultationSchedule,
  type ResolvedSchedule,
  type SlotBucket,
  toDateKey,
} from '../lib/schedule';

interface ScheduledBooking {
  record: ConsultationRecord;
  schedule: ResolvedSchedule;
}

interface ConsultationCalendarProps {
  records: ConsultationRecord[];
  viewYear: number;
  viewMonth: number;
  selectedDateKey: string;
  highlightedRecordId: string | null;
  pendingId: string | null;
  onChangeMonth: (year: number, month: number) => void;
  onSelectDateKey: (dateKey: string) => void;
  onSelectRecord: (recordId: string) => void;
  onToggleStatus: (id: string, nextStatus: ConsultationStatus) => void;
}

const WEEKDAY_HEADERS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const SLOT_SECTIONS: {
  bucket: SlotBucket;
  title: string;
  windowLabel: string;
}[] = [
  {
    bucket: 'morning',
    title: 'Morning Slots',
    windowLabel: '9:00 AM – 12:00 PM',
  },
  {
    bucket: 'afternoon',
    title: 'Afternoon Slots',
    windowLabel: '12:00 PM – 5:00 PM',
  },
];

export const ConsultationCalendar: React.FC<ConsultationCalendarProps> = ({
  records,
  viewYear,
  viewMonth,
  selectedDateKey,
  highlightedRecordId,
  pendingId,
  onChangeMonth,
  onSelectDateKey,
  onSelectRecord,
  onToggleStatus,
}) => {
  const todayKey = toDateKey(new Date());

  const { bookingsByDate, sortedDateKeys } = useMemo(() => {
    const map = new Map<string, ScheduledBooking[]>();
    for (const record of records) {
      const schedule = resolveConsultationSchedule(record);
      const list = map.get(schedule.dateKey) || [];
      list.push({ record, schedule });
      map.set(schedule.dateKey, list);
    }

    const bucketOrder: Record<SlotBucket, number> = {
      morning: 0,
      afternoon: 1,
    };

    for (const [key, list] of map.entries()) {
      list.sort((a, b) => {
        const diff =
          bucketOrder[a.schedule.slotBucket] -
          bucketOrder[b.schedule.slotBucket];
        if (diff !== 0) return diff;
        return a.record.createdAtMs - b.record.createdAtMs;
      });
      map.set(key, list);
    }

    const keys = Array.from(map.keys()).sort();
    return { bookingsByDate: map, sortedDateKeys: keys };
  }, [records]);

  const monthCells = useMemo(() => {
    const firstOfMonth = new Date(viewYear, viewMonth, 1, 12, 0, 0, 0);
    const startDow = firstOfMonth.getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const totalNeeded = startDow + daysInMonth;
    const totalCells = totalNeeded <= 35 ? 35 : 42;

    const cells: {
      date: Date;
      dateKey: string;
      inCurrentMonth: boolean;
    }[] = [];

    for (let i = 0; i < totalCells; i++) {
      const offset = i - startDow + 1;
      const cellDate = new Date(viewYear, viewMonth, offset, 12, 0, 0, 0);
      cells.push({
        date: cellDate,
        dateKey: toDateKey(cellDate),
        inCurrentMonth: cellDate.getMonth() === viewMonth,
      });
    }
    return cells;
  }, [viewYear, viewMonth]);

  const monthLabel = new Date(viewYear, viewMonth, 1, 12).toLocaleDateString(
    undefined,
    { month: 'long', year: 'numeric' }
  );

  const selectedDateObj = parseDateKey(selectedDateKey);
  const selectedFullDateLabel = selectedDateObj.toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });

  const selectedBookings = bookingsByDate.get(selectedDateKey) || [];

  const handlePrevMonth = () => {
    const prev = new Date(viewYear, viewMonth - 1, 1, 12);
    onChangeMonth(prev.getFullYear(), prev.getMonth());
  };

  const handleNextMonth = () => {
    const next = new Date(viewYear, viewMonth + 1, 1, 12);
    onChangeMonth(next.getFullYear(), next.getMonth());
  };

  const handleJumpToday = () => {
    const now = new Date();
    onChangeMonth(now.getFullYear(), now.getMonth());
    onSelectDateKey(toDateKey(now));
  };

  const nextScheduledDateKey = useMemo(() => {
    if (sortedDateKeys.length === 0) return null;
    const afterSelected = sortedDateKeys.find((k) => k > selectedDateKey);
    return afterSelected || sortedDateKeys[0];
  }, [sortedDateKeys, selectedDateKey]);

  const handleJumpNextBooked = () => {
    if (!nextScheduledDateKey) return;
    const d = parseDateKey(nextScheduledDateKey);
    onChangeMonth(d.getFullYear(), d.getMonth());
    onSelectDateKey(nextScheduledDateKey);
  };

  return (
    <div className="bg-[#FFFFFF] border border-[#091326] mb-[clamp(24px,2.0833vw,40px)]">
      {/* Calendar Header Bar */}
      <div className="px-5 py-4 bg-[#F8F9FA] border-b border-[#E2E5EA] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <p className="text-[11px] uppercase tracking-[0.2em] text-[#5F6672] mb-1">
            CONSULTATION CALENDAR · DATE &amp; TIME SLOTS
          </p>
          <h2 className="text-[22px] leading-[1.2] font-bold text-[#091326] flex items-center gap-2">
            <CalendarIcon className="w-5 h-5 text-[#1E2947] shrink-0" />
            <span>{monthLabel}</span>
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handlePrevMonth}
            aria-label="Previous month"
            className="h-[38px] w-[38px] border border-[#091326] bg-[#FFFFFF] text-[#091326] hover:bg-[#1E2947] hover:text-[#FFFFFF] hover:border-[#1E2947] inline-flex items-center justify-center cursor-pointer transition-colors duration-200"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleJumpToday}
            className="h-[38px] px-3.5 border border-[#091326] bg-[#FFFFFF] text-[#091326] hover:bg-[#1E2947] hover:text-[#FFFFFF] hover:border-[#1E2947] text-[13px] font-medium cursor-pointer transition-colors duration-200"
          >
            Today
          </button>
          <button
            type="button"
            onClick={handleNextMonth}
            aria-label="Next month"
            className="h-[38px] w-[38px] border border-[#091326] bg-[#FFFFFF] text-[#091326] hover:bg-[#1E2947] hover:text-[#FFFFFF] hover:border-[#1E2947] inline-flex items-center justify-center cursor-pointer transition-colors duration-200"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Main Split: Month Grid + Selected Day Time-Slot Agenda */}
      <div className="grid grid-cols-1 xl:grid-cols-[1.45fr_1fr]">
        {/* Left: Monthly Calendar Grid */}
        <div className="overflow-x-auto border-b xl:border-b-0 xl:border-r border-[#E2E5EA]">
          <div className="min-w-[600px]">
            <div className="grid grid-cols-7 bg-[#F8F9FA] border-b border-[#E2E5EA]">
              {WEEKDAY_HEADERS.map((dayName) => (
                <div
                  key={dayName}
                  className="px-2.5 py-2.5 text-[12px] uppercase tracking-[0.12em] font-medium text-[#5F6672] border-r border-[#E2E5EA] last:border-r-0 text-center"
                >
                  {dayName}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7">
              {monthCells.map((cell, idx) => {
                const dayBookings = bookingsByDate.get(cell.dateKey) || [];
                const isSelected = cell.dateKey === selectedDateKey;
                const isToday = cell.dateKey === todayKey;
                const isRightEdge = (idx + 1) % 7 === 0;
                const isLastRow = idx >= monthCells.length - 7;

                return (
                  <div
                    key={cell.dateKey}
                    role="button"
                    tabIndex={0}
                    onClick={() => {
                      if (!cell.inCurrentMonth) {
                        onChangeMonth(
                          cell.date.getFullYear(),
                          cell.date.getMonth()
                        );
                      }
                      onSelectDateKey(cell.dateKey);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        if (!cell.inCurrentMonth) {
                          onChangeMonth(
                            cell.date.getFullYear(),
                            cell.date.getMonth()
                          );
                        }
                        onSelectDateKey(cell.dateKey);
                      }
                    }}
                    aria-pressed={isSelected}
                    aria-label={`${cell.date.toDateString()}, ${dayBookings.length} scheduled slots`}
                    className={`min-h-[104px] p-2 text-left cursor-pointer transition-colors flex flex-col gap-1.5 ${
                      !isRightEdge ? 'border-r border-[#E2E5EA]' : ''
                    } ${!isLastRow ? 'border-b border-[#E2E5EA]' : ''} ${
                      isSelected
                        ? 'bg-[#EEF2F6] outline outline-2 -outline-offset-2 outline-[#1E2947]'
                        : cell.inCurrentMonth
                          ? 'bg-[#FFFFFF] hover:bg-[#F8F9FB]'
                          : 'bg-[#F8F9FA] text-[#9CA3AF] hover:bg-[#F1F3F5]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span
                        className={`inline-flex items-center justify-center min-w-[24px] h-[24px] px-1 text-[13px] font-medium ${
                          isSelected
                            ? 'bg-[#1E2947] text-[#FFFFFF] font-bold'
                            : isToday
                              ? 'border border-[#091326] text-[#091326] font-bold'
                              : cell.inCurrentMonth
                                ? 'text-[#091326]'
                                : 'text-[#9CA3AF]'
                        }`}
                      >
                        {cell.date.getDate()}
                      </span>

                      {dayBookings.length > 0 && (
                        <span className="text-[11px] font-medium text-[#1E2947] bg-[#E6E7E9] px-1.5 py-0.5">
                          {dayBookings.length}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-col gap-1">
                      {dayBookings.slice(0, 2).map(({ record, schedule }) => {
                        const firstName =
                          record.name.trim().split(/\s+/)[0] || record.name;
                        const isHighlighted = highlightedRecordId === record.id;
                        return (
                          <button
                            key={record.id}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onSelectDateKey(cell.dateKey);
                              onSelectRecord(record.id);
                            }}
                            title={`${schedule.shortTimeLabel} — ${record.name} (${record.service})`}
                            className={`w-full text-left px-1.5 py-1 text-[11px] leading-tight border flex items-center gap-1.5 truncate cursor-pointer transition-colors ${
                              isHighlighted
                                ? 'bg-[#1E2947] text-[#FFFFFF] border-[#1E2947]'
                                : 'bg-[#FFFFFF] text-[#091326] border-[#D1D5DB] hover:border-[#1E2947]'
                            }`}
                          >
                            <span
                              aria-hidden="true"
                              className={`w-1.5 h-1.5 shrink-0 ${
                                record.status === 'new'
                                  ? 'bg-[#16A34A]'
                                  : 'bg-[#6B7280]'
                              }`}
                            />
                            <span className="truncate">
                              <strong>{schedule.shortTimeLabel}</strong> ·{' '}
                              {firstName}
                            </span>
                          </button>
                        );
                      })}

                      {dayBookings.length > 2 && (
                        <span className="text-[11px] font-medium text-[#5F6672] pl-0.5">
                          +{dayBookings.length - 2} more
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right: Selected Date Time-Slot Agenda */}
        <div className="p-5 flex flex-col bg-[#FFFFFF]">
          <div className="pb-4 border-b border-[#E2E5EA] flex items-start justify-between gap-3">
            <div>
              <p className="text-[11px] uppercase tracking-[0.18em] text-[#5F6672] mb-1">
                SELECTED DATE SCHEDULE
              </p>
              <h3 className="text-[19px] leading-[1.25] font-bold text-[#091326]">
                {selectedFullDateLabel}
              </h3>
            </div>

            <span className="text-[12px] font-medium px-2.5 py-1 border border-[#D1D5DB] bg-[#F8F9FA] text-[#091326] whitespace-nowrap">
              {selectedBookings.length === 1
                ? '1 slot'
                : `${selectedBookings.length} slots`}
            </span>
          </div>

          {selectedBookings.length === 0 ? (
            <div className="py-10 flex-1 flex flex-col items-start justify-center gap-4">
              <p className="text-[15px] text-[#5F6672]">
                No consultation slots booked for this date.
              </p>
              {nextScheduledDateKey && (
                <button
                  type="button"
                  onClick={handleJumpNextBooked}
                  className="btn-base btn-secondary h-[40px] px-4 text-[14px]"
                >
                  Jump to Next Booked Date →
                </button>
              )}
            </div>
          ) : (
            <div className="pt-4 flex flex-col gap-5 max-h-[540px] overflow-y-auto">
              {SLOT_SECTIONS.map((section) => {
                const items = selectedBookings.filter(
                  (b) => b.schedule.slotBucket === section.bucket
                );
                if (items.length === 0) return null;

                return (
                  <div key={section.bucket}>
                    <div className="flex items-center justify-between gap-2 mb-2.5">
                      <span className="text-[12px] uppercase tracking-[0.14em] font-bold text-[#1E2947] flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5" />
                        {section.title}
                      </span>
                      <span className="text-[12px] text-[#5F6672]">
                        {section.windowLabel}
                      </span>
                    </div>

                    <div className="flex flex-col gap-2.5">
                      {items.map(({ record, schedule }) => {
                        const isHighlighted = highlightedRecordId === record.id;
                        const isBusy = pendingId === record.id;
                        const nextStatus: ConsultationStatus =
                          record.status === 'new' ? 'contacted' : 'new';

                        return (
                          <div
                            key={record.id}
                            onClick={() => onSelectRecord(record.id)}
                            className={`p-3.5 border transition-colors cursor-pointer ${
                              isHighlighted
                                ? 'border-[#1E2947] bg-[#F3F5F8]'
                                : 'border-[#D1D5DB] bg-[#FFFFFF] hover:border-[#091326]'
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                              <span className="inline-block px-2 py-0.5 bg-[#FEF3C7] text-[#92400E] text-[12px] font-medium">
                                {schedule.shortDateLabel} ·{' '}
                                {schedule.timeDisplay}
                              </span>

                              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 border border-[#D1D5DB] bg-[#FFFFFF] text-[12px] font-medium text-[#091326]">
                                <span
                                  aria-hidden="true"
                                  className={`w-1.5 h-1.5 inline-block ${
                                    record.status === 'new'
                                      ? 'bg-[#16A34A]'
                                      : 'bg-[#6B7280]'
                                  }`}
                                />
                                {record.status === 'contacted'
                                  ? 'Contacted'
                                  : 'New'}
                              </span>
                            </div>

                            <div className="text-[16px] font-bold text-[#091326]">
                              {record.name}
                            </div>
                            <div className="text-[13px] text-[#5F6672] mt-0.5">
                              {record.service} · {record.businessType}
                            </div>
                            {schedule.isEstimatedDate && (
                              <div className="text-[12px] text-[#5F6672] mt-1">
                                Requested day: {record.day}
                              </div>
                            )}

                            <div className="mt-3 pt-2.5 border-t border-[#E2E5EA] flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-3 text-[13px]">
                                <a
                                  href={`tel:${record.phone.replace(/[^+\d]/g, '')}`}
                                  onClick={(e) => e.stopPropagation()}
                                  className="text-[#091326] no-underline hover:underline"
                                >
                                  {record.phone}
                                </a>
                                <a
                                  href={`mailto:${record.email}`}
                                  onClick={(e) => e.stopPropagation()}
                                  className="text-[#091326] underline underline-offset-2"
                                >
                                  {record.email}
                                </a>
                              </div>

                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onToggleStatus(record.id, nextStatus);
                                }}
                                className="h-[30px] px-2.5 border border-[#D1D5DB] bg-[#FFFFFF] text-[#091326] hover:bg-[#1E2947] hover:text-[#FFFFFF] hover:border-[#1E2947] text-[12px] font-medium inline-flex items-center gap-1 cursor-pointer transition-colors"
                              >
                                {record.status === 'new' ? (
                                  <>
                                    <Check className="w-3 h-3" />
                                    Mark Contacted
                                  </>
                                ) : (
                                  <>
                                    <Pencil className="w-3 h-3" />
                                    Mark New
                                  </>
                                )}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
