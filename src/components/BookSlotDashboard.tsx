import React, { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  Clock,
  Car,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  CalendarX,
  ShieldAlert,
  Zap,
} from 'lucide-react';
import {
  useCampusStore,
  getDateStringOffset,
} from '../services/campusStore';
import { ParkingSlot, SlotVisualState } from '../types/parking';
import { ParkingLotSvgMap } from './ParkingLotSvgMap';
import {
  computeWindowCongestion,
  isSlotBlockedByEvent,
} from '../utils/congestionEngine';
import {
  recommendSlots,
  suggestOptimalTimings,
  TimingSuggestion,
} from '../utils/aiParkingAdvisor';

export const BookSlotDashboard: React.FC = () => {
  const {
    slots,
    bookings,
    events,
    congestionAwareEnabled,
    currentUser,
    now,
    createBooking,
  } = useCampusStore();
  const [selectedSlotId, setSelectedSlotId] = useState<string | null>(null);
  const [autoSelectSlot, setAutoSelectSlot] = useState<boolean>(false);

  const today = getDateStringOffset(0);
  const [date, setDate] = useState<string>(today);
  const [startTime, setStartTime] = useState<string>(() => {
    const h = new Date().getHours();
    return `${String(Math.min(h, 22)).padStart(2, '0')}:00`;
  });
  const [endTime, setEndTime] = useState<string>(() => {
    const h = new Date().getHours();
    const endH = h + 2;
    return endH >= 24 ? '23:59' : `${String(endH).padStart(2, '0')}:00`;
  });
  const [vehicleNumber, setVehicleNumber] = useState<string>(
    currentUser?.vehicleNumber || ''
  );

  const [errorMsg, setErrorMsg] = useState<string>('');
  const [successMsg, setSuccessMsg] = useState<string>('');

  const isTimeRangeValid = Boolean(startTime && endTime && startTime < endTime);

  const congestion = useMemo(
    () =>
      computeWindowCongestion({
        slots,
        bookings,
        events,
        date,
        startTime,
        endTime,
        congestionAwareEnabled,
      }),
    [slots, bookings, events, date, startTime, endTime, congestionAwareEnabled]
  );

  const slotRecommendation = useMemo(
    () =>
      recommendSlots({
        slots,
        bookings,
        events,
        date,
        startTime,
        endTime,
        congestionAwareEnabled,
        preference: 'balanced',
        userId: currentUser?.id,
      }),
    [
      slots,
      bookings,
      events,
      date,
      startTime,
      endTime,
      congestionAwareEnabled,
      currentUser?.id,
    ]
  );

  const suggestedTimings = useMemo(
    () =>
      suggestOptimalTimings({
        slots,
        bookings,
        events,
        date,
        startTime,
        endTime,
        congestionAwareEnabled,
        now,
      }),
    [slots, bookings, events, date, startTime, endTime, congestionAwareEnabled, now]
  );

  // Automatically keep the best open slot selected while Auto-Select Slot is ON
  useEffect(() => {
    if (!autoSelectSlot) return;
    if (!isTimeRangeValid) {
      setSelectedSlotId(null);
      return;
    }
    const bestId = slotRecommendation.bestSlot?.slot.id || null;
    if (selectedSlotId !== bestId) {
      setSelectedSlotId(bestId);
    }
  }, [
    autoSelectSlot,
    isTimeRangeValid,
    slotRecommendation.bestSlot,
    selectedSlotId,
  ]);

  const eventsOnDate = useMemo(
    () => events.filter((ev) => ev.date === date),
    [events, date]
  );

  const getSlotState = (slot: ParkingSlot): SlotVisualState => {
    if (
      congestion.adminBlockedSlotIds.has(slot.id) ||
      congestion.eventBlockedSlotIds.has(slot.id)
    ) {
      return 'disabled';
    }
    if (congestion.bookedSlotIds.has(slot.id)) return 'booked';
    if (congestion.holdsBySlotId.has(slot.id)) return 'auto-held';
    if (selectedSlotId === slot.id) return 'selected';
    return 'available';
  };

  const getSlotTooltip = (slot: ParkingSlot, state: SlotVisualState): string => {
    if (state === 'auto-held') {
      return 'Held to avoid blocking neighbouring cars.';
    }
    if (congestion.eventBlockedSlotIds.has(slot.id)) {
      const ev = isSlotBlockedByEvent(slot, congestion.overlappingEvents);
      return ev
        ? `Slot ${slot.id}: Blocked due to planned event "${ev.title}" (${ev.startTime}–${ev.endTime})`
        : `Slot ${slot.id}: Blocked for campus event`;
    }
    if (state === 'disabled') {
      return `Slot ${slot.id}: Blocked by admin / maintenance`;
    }
    if (state === 'booked') {
      return `Slot ${slot.id}: Already booked during ${startTime}–${endTime}`;
    }
    return `Slot ${slot.id} (Zone ${slot.zone}): Available`;
  };

  const counts = useMemo(() => {
    let totalActive = 0;
    let freeTotal = 0;
    let autoHeldTotal = congestion.holdsBySlotId.size;
    for (const slot of slots) {
      if (slot.status === 'disabled') continue;
      totalActive += 1;
      if (
        !congestion.eventBlockedSlotIds.has(slot.id) &&
        !congestion.bookedSlotIds.has(slot.id) &&
        !congestion.holdsBySlotId.has(slot.id)
      ) {
        freeTotal += 1;
      }
    }
    return { totalActive, freeTotal, autoHeldTotal };
  }, [slots, congestion]);

  const selectedSlot = useMemo(
    () => slots.find((s) => s.id === selectedSlotId) || null,
    [slots, selectedSlotId]
  );

  const selectedUnavailability = useMemo(() => {
    if (!selectedSlot) return null;
    if (congestion.adminBlockedSlotIds.has(selectedSlot.id)) {
      return {
        badge: 'Blocked by Admin',
        badgeClass: 'bg-slate-200 text-slate-800',
        reason: `Slot ${selectedSlot.id} is currently blocked by campus admin for maintenance.`,
      };
    }
    if (congestion.eventBlockedSlotIds.has(selectedSlot.id)) {
      const ev = isSlotBlockedByEvent(
        selectedSlot,
        congestion.overlappingEvents
      );
      return {
        badge: 'Blocked (Event)',
        badgeClass: 'bg-red-100 text-red-800',
        reason: ev
          ? `Parking is unavailable due to planned campus event "${ev.title}" (${ev.startTime}–${ev.endTime}).${ev.description ? ` ${ev.description}` : ''}`
          : `Slot ${selectedSlot.id} is closed for a planned campus event.`,
      };
    }
    if (congestion.bookedSlotIds.has(selectedSlot.id)) {
      const slotBks = congestion.bookingsBySlotId.get(selectedSlot.id) || [];
      const first = slotBks[0];
      return {
        badge: 'Booked',
        badgeClass: 'bg-red-100 text-red-700',
        reason: first
          ? `Slot ${selectedSlot.id} is already reserved from ${first.startTime} to ${first.endTime} on ${first.date}.`
          : `Slot ${selectedSlot.id} is already booked during this time window.`,
      };
    }
    const hold = congestion.holdsBySlotId.get(selectedSlot.id);
    if (hold) {
      return {
        badge: 'Auto-held (Congestion)',
        badgeClass: 'bg-amber-100 text-amber-800',
        reason:
          hold.reasonType === 'would_trap_existing' && hold.trappedSlotId
            ? `This slot would block in a car parked at ${hold.trappedSlotId} during this time. Please choose another slot.`
            : hold.reasonMessage,
      };
    }
    return null;
  }, [selectedSlot, congestion]);

  const handleSelectSlot = (slot: ParkingSlot) => {
    setErrorMsg('');
    setSuccessMsg('');
    setAutoSelectSlot(false);
    setSelectedSlotId((prev) => (prev === slot.id ? null : slot.id));
  };

  const handleToggleAutoSelectSlot = () => {
    setErrorMsg('');
    setSuccessMsg('');
    setAutoSelectSlot((prev) => {
      const next = !prev;
      if (next && slotRecommendation.bestSlot) {
        setSelectedSlotId(slotRecommendation.bestSlot.slot.id);
      }
      return next;
    });
  };

  const handleApplyTiming = (timing: TimingSuggestion) => {
    setErrorMsg('');
    setSuccessMsg('');
    setStartTime(timing.startTime);
    setEndTime(timing.endTime);
  };

  const handleAutoSelectTiming = () => {
    if (suggestedTimings.length === 0) return;
    handleApplyTiming(suggestedTimings[0]);
  };

  const handleConfirmBooking = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    if (!selectedSlot) {
      setErrorMsg('Please select a slot on the map first.');
      return;
    }

    try {
      const created = createBooking({
        slotId: selectedSlot.id,
        date,
        startTime,
        endTime,
        vehicleNumber,
        vehicleType: 'car',
      });
      setSuccessMsg(
        `Reserved! Slot ${created.slotId} booked for ${created.date} (${created.startTime}–${created.endTime}).`
      );
      setAutoSelectSlot(false);
      setSelectedSlotId(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Booking failed.');
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-24 pb-12">
      {/* Header + Live Free Count */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 mb-5">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white tracking-tight">
            Book Parking Slot
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
            Tap any available slot on the campus lot map, pick your time window, and confirm.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start">
          <div className="inline-flex items-center gap-2.5 px-4 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
            <span className="text-sm font-bold text-emerald-800 dark:text-emerald-300">
              {counts.freeTotal} / {counts.totalActive} Free
            </span>
          </div>

          {congestionAwareEnabled && counts.autoHeldTotal > 0 && (
            <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-800 text-xs font-semibold text-amber-800 dark:text-amber-300">
              <ShieldAlert className="w-4 h-4" />
              <span>{counts.autoHeldTotal} Auto-held (congestion)</span>
            </div>
          )}
        </div>
      </div>

      {/* Planned Campus Events Banner */}
      {eventsOnDate.length > 0 && (
        <div className="mb-5 rounded-xl border border-amber-300 dark:border-amber-700/70 bg-amber-50 dark:bg-amber-950/40 p-4 space-y-2">
          <div className="flex items-center gap-2 text-sm font-bold text-amber-900 dark:text-amber-200">
            <CalendarX className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
            <span>Planned Campus Event Notice for {date}</span>
          </div>
          <div className="space-y-1.5">
            {eventsOnDate.map((ev) => (
              <div
                key={ev.id}
                className="text-xs text-amber-900 dark:text-amber-200/90 flex flex-wrap items-center gap-x-2 gap-y-0.5"
              >
                <span className="font-semibold">{ev.title}</span>
                <span>
                  ({ev.startTime}–{ev.endTime}) —{' '}
                  {ev.scope === 'all'
                    ? 'Entire parking lot blocked / unavailable'
                    : `Zones ${ev.zones.join(', ')} blocked / unavailable`}
                </span>
                {ev.description && (
                  <span className="text-amber-700 dark:text-amber-300">
                    • {ev.description}
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Legend Bar */}
      <div className="flex flex-wrap items-center gap-5 mb-5 p-3.5 rounded-xl bg-white/90 dark:bg-slate-900/75 border border-slate-200 dark:border-slate-700/60 shadow-sm text-xs font-medium text-slate-700 dark:text-slate-200">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3.5 h-3.5 rounded bg-emerald-100 border-2 border-emerald-600" />
          Available
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3.5 h-3.5 rounded bg-red-100 border-2 border-red-600" />
          Booked
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3.5 h-3.5 rounded bg-gray-200 border-2 border-gray-500" />
          Blocked by Admin
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span
            className="w-3.5 h-3.5 rounded border-2 border-amber-600"
            style={{
              backgroundImage:
                'repeating-linear-gradient(45deg, #fef3c7, #fef3c7 3px, #f59e0b 3px, #f59e0b 5px)',
            }}
          />
          Auto-held for congestion
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3.5 h-3.5 rounded bg-blue-100 border-2 border-blue-600" />
          Selected
        </span>
      </div>

      {/* Main Layout: SVG Map + Booking Form */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8">
          <ParkingLotSvgMap
            slots={slots}
            selectedSlotId={selectedSlotId}
            getSlotState={getSlotState}
            getSlotTooltip={getSlotTooltip}
            onSelectSlot={handleSelectSlot}
            allowClickUnavailable={true}
            filterType="all"
          />
        </div>

        <div className="lg:col-span-4 space-y-4">
          <form
            onSubmit={handleConfirmBooking}
            className="p-5 rounded-2xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700/60 shadow-sm space-y-4"
          >
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              Reservation Details
            </h2>

            {/* Selected Slot Summary (no other users' details exposed) */}
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-2.5">
              {selectedSlot ? (
                <>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <Car className="w-5 h-5 text-blue-600" />
                      <div>
                        <div className="text-sm font-bold text-slate-900 dark:text-white">
                          Slot {selectedSlot.id}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          Zone {selectedSlot.zone} • Row {selectedSlot.row}, Col{' '}
                          {selectedSlot.col}
                        </div>
                      </div>
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
                        selectedUnavailability
                          ? selectedUnavailability.badgeClass
                          : 'bg-emerald-100 text-emerald-700'
                      }`}
                    >
                      {selectedUnavailability
                        ? selectedUnavailability.badge
                        : 'Available'}
                    </span>
                  </div>

                  {selectedUnavailability && (
                    <div className="flex items-start gap-2 p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                      <span>{selectedUnavailability.reason}</span>
                    </div>
                  )}
                </>
              ) : (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  No slot selected. Tap any green slot on the map to reserve (or tap a held/blocked slot to see why it is unavailable).
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Date
              </label>
              <div className="relative">
                <Calendar className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="date"
                  value={date}
                  min={today}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500"
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Start Time
                </label>
                <div className="relative">
                  <Clock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="time"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="w-full pl-9 pr-2 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500"
                    required
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  End Time
                </label>
                <div className="relative">
                  <Clock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="time"
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="w-full pl-9 pr-2 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500"
                    required
                  />
                </div>
              </div>
            </div>

            {!isTimeRangeValid && (
              <p className="text-xs text-red-600 dark:text-red-400">
                End time must be after start time.
              </p>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Vehicle Number
              </label>
              <input
                type="text"
                placeholder="e.g. KA-01-AB-1234"
                value={vehicleNumber}
                onChange={(e) => setVehicleNumber(e.target.value.toUpperCase())}
                required
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500"
              />
            </div>

            {errorMsg && (
              <div className="flex items-start gap-2 p-3 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            {successMsg && (
              <div className="flex items-start gap-2 p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{successMsg}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={
                !selectedSlot ||
                Boolean(selectedUnavailability) ||
                !isTimeRangeValid
              }
              className="w-full py-2.5 px-4 rounded-xl bg-violet-600 hover:bg-violet-700 disabled:bg-slate-300 dark:disabled:bg-slate-700 disabled:text-slate-500 text-white font-semibold text-sm transition shadow-sm"
            >
              {!selectedSlot
                ? 'Select a Slot to Book'
                : selectedUnavailability
                ? `Unavailable (${selectedUnavailability.badge})`
                : `Confirm Reservation (${selectedSlot.id})`}
            </button>
          </form>

          {/* Compact Auto-Select & Suggested Timings Card */}
          <div className="p-4 rounded-2xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700/60 shadow-sm space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-bold text-slate-900 dark:text-white">
                Quick Auto-Select
              </span>
              {slotRecommendation.bestSlot && (
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Suggested slot:{' '}
                  <strong className="text-slate-900 dark:text-white">
                    {slotRecommendation.bestSlot.slot.id}
                  </strong>
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleToggleAutoSelectSlot}
                aria-pressed={autoSelectSlot}
                className={`inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-xs font-semibold border transition ${
                  autoSelectSlot
                    ? 'bg-violet-600 text-white border-violet-600'
                    : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-violet-400'
                }`}
              >
                <Zap className="w-3.5 h-3.5" />
                <span>Auto-select slot: {autoSelectSlot ? 'ON' : 'OFF'}</span>
              </button>

              <button
                type="button"
                onClick={handleAutoSelectTiming}
                disabled={suggestedTimings.length === 0}
                className="inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-xs font-semibold border bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-violet-400 disabled:opacity-50 transition"
              >
                <Clock className="w-3.5 h-3.5" />
                <span>Auto-select timing</span>
              </button>
            </div>

            {/* Suggested Timings Based on Peak Hours */}
            <div className="space-y-2 pt-1 border-t border-slate-100 dark:border-slate-800">
              <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Suggested timings (off-peak)
              </div>
              {suggestedTimings.length > 0 ? (
                <div className="space-y-1.5">
                  {suggestedTimings.map((t) => {
                    const isCurrent =
                      t.startTime === startTime && t.endTime === endTime;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => handleApplyTiming(t)}
                        className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-xs transition ${
                          isCurrent
                            ? 'bg-violet-50 dark:bg-violet-950/50 border-violet-500 text-violet-900 dark:text-violet-100'
                            : 'bg-slate-50/70 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-violet-400'
                        }`}
                      >
                        <span className="font-semibold">
                          {t.startTime} – {t.endTime}
                        </span>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400">
                          {t.freeSlots} free •{' '}
                          {t.crowdLevel === 'off-peak'
                            ? 'Off-peak'
                            : t.crowdLevel === 'moderate'
                            ? 'Moderate'
                            : 'Busy'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-slate-500">
                  No open windows remaining for {date}.
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
