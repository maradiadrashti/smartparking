import React, { useMemo, useState } from 'react';
import {
  Sliders,
  ShieldCheck,
  ShieldOff,
  Lock,
  Unlock,
  RotateCcw,
  CalendarX,
  Trash2,
  PlusCircle,
  AlertCircle,
} from 'lucide-react';
import {
  useCampusStore,
  getDateStringOffset,
} from '../../services/campusStore';
import { ParkingLotSvgMap } from '../../components/ParkingLotSvgMap';
import { ParkingSlot, SlotVisualState } from '../../types/parking';
import { computeWindowCongestion } from '../../utils/congestionEngine';

const ALL_ZONES = ['A', 'B', 'C', 'D', 'E'];

const AdminSlotControl: React.FC = () => {
  const {
    slots,
    bookings,
    events,
    congestionAwareEnabled,
    setCongestionAwareEnabled,
    toggleSlotBlock,
    forceReleaseSlot,
    addEvent,
    deleteEvent,
  } = useCampusStore();

  const [date, setDate] = useState<string>(getDateStringOffset(0));
  const [startTime, setStartTime] = useState<string>('09:00');
  const [endTime, setEndTime] = useState<string>('17:00');
  const [selectedSlotId, setSelectedSlotId] = useState<string | null>(null);

  // Planned event form
  const [evTitle, setEvTitle] = useState('');
  const [evDesc, setEvDesc] = useState('');
  const [evDate, setEvDate] = useState(getDateStringOffset(0));
  const [evAllDay, setEvAllDay] = useState(true);
  const [evStart, setEvStart] = useState('08:00');
  const [evEnd, setEvEnd] = useState('18:00');
  const [evScope, setEvScope] = useState<'all' | 'zones'>('all');
  const [evZones, setEvZones] = useState<string[]>(['A']);
  const [evError, setEvError] = useState('');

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

  const selectedSlot = useMemo(
    () => slots.find((s) => s.id === selectedSlotId) || null,
    [slots, selectedSlotId]
  );

  const selectedSlotBookings = useMemo(() => {
    if (!selectedSlot) return [];
    return congestion.bookingsBySlotId.get(selectedSlot.id) || [];
  }, [selectedSlot, congestion]);

  const getSlotState = (slot: ParkingSlot): SlotVisualState => {
    if (selectedSlotId === slot.id) return 'selected';
    if (
      congestion.adminBlockedSlotIds.has(slot.id) ||
      congestion.eventBlockedSlotIds.has(slot.id)
    ) {
      return 'disabled';
    }
    if (congestion.bookedSlotIds.has(slot.id)) return 'booked';
    if (congestion.holdsBySlotId.has(slot.id)) return 'auto-held';
    return 'available';
  };

  const toggleZoneSelection = (zone: string) => {
    setEvZones((prev) =>
      prev.includes(zone) ? prev.filter((z) => z !== zone) : [...prev, zone]
    );
  };

  const handleCreateEvent = (e: React.FormEvent) => {
    e.preventDefault();
    setEvError('');
    try {
      addEvent({
        title: evTitle,
        description: evDesc,
        date: evDate,
        startTime: evAllDay ? '00:00' : evStart,
        endTime: evAllDay ? '23:59' : evEnd,
        scope: evScope,
        zones: evZones,
      });
      setEvTitle('');
      setEvDesc('');
    } catch (err) {
      setEvError(err instanceof Error ? err.message : 'Failed to create event.');
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-24 pb-12 space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white tracking-tight flex items-center gap-2.5">
            <Sliders className="w-7 h-7 text-amber-500" />
            <span>Slot Control & Planned Campus Events</span>
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
            Inspect bay reachability, block/release slots, toggle congestion protection, and publish campus closures.
          </p>
        </div>

        {/* Congestion-Aware Toggle */}
        <button
          type="button"
          onClick={() => setCongestionAwareEnabled(!congestionAwareEnabled)}
          className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold border transition shadow-sm self-start ${
            congestionAwareEnabled
              ? 'bg-emerald-50 border-emerald-300 text-emerald-800 hover:bg-emerald-100'
              : 'bg-slate-100 border-slate-300 text-slate-700 hover:bg-slate-200'
          }`}
        >
          {congestionAwareEnabled ? (
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
          ) : (
            <ShieldOff className="w-4 h-4 text-slate-500" />
          )}
          <span>
            Congestion-aware booking: {congestionAwareEnabled ? 'ON' : 'OFF'}
          </span>
        </button>
      </div>

      {/* Inspection Window Controls */}
      <div className="p-4 rounded-2xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700/60 shadow-sm flex flex-wrap items-end gap-4">
        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">
            Inspect Date
          </label>
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="px-3 py-1.5 text-sm rounded-lg border border-slate-300 bg-white text-slate-900"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">
            Window Start
          </label>
          <input
            type="time"
            value={startTime}
            onChange={(e) => setStartTime(e.target.value)}
            className="px-3 py-1.5 text-sm rounded-lg border border-slate-300 bg-white text-slate-900"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">
            Window End
          </label>
          <input
            type="time"
            value={endTime}
            onChange={(e) => setEndTime(e.target.value)}
            className="px-3 py-1.5 text-sm rounded-lg border border-slate-300 bg-white text-slate-900"
          />
        </div>
        <div className="text-xs text-slate-500 ml-auto">
          Auto-held in window: <strong>{congestion.holdsBySlotId.size}</strong> • Booked:{' '}
          <strong>{congestion.bookedSlotIds.size}</strong> • Blocked:{' '}
          <strong>
            {congestion.adminBlockedSlotIds.size + congestion.eventBlockedSlotIds.size}
          </strong>
        </div>
      </div>

      {/* Map + Selected Slot Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8">
          <ParkingLotSvgMap
            slots={slots}
            selectedSlotId={selectedSlotId}
            getSlotState={getSlotState}
            onSelectSlot={(s) =>
              setSelectedSlotId((prev) => (prev === s.id ? null : s.id))
            }
            allowClickUnavailable={true}
            filterType="all"
          />
        </div>

        <div className="lg:col-span-4 space-y-5">
          {/* Slot Metadata & Actions */}
          <div className="p-5 rounded-2xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700/60 shadow-sm space-y-4">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Slot Inspector
            </h2>

            {selectedSlot ? (
              <div className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-2 p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <div>
                    <span className="text-slate-500">Slot ID:</span>{' '}
                    <strong className="text-slate-900">{selectedSlot.id}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">Zone:</span>{' '}
                    <strong className="text-slate-900">{selectedSlot.zone}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">Row / Col:</span>{' '}
                    <strong className="text-slate-900">
                      {selectedSlot.row} / {selectedSlot.col}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-500">aisleSide:</span>{' '}
                    <strong className="text-slate-900">{selectedSlot.aisleSide}</strong>
                  </div>
                  <div className="col-span-2">
                    <span className="text-slate-500">exitNeighbors:</span>{' '}
                    <strong className="text-slate-900">
                      {selectedSlot.exitNeighbors.length > 0
                        ? selectedSlot.exitNeighbors.join(', ')
                        : 'Direct aisle access'}
                    </strong>
                  </div>
                </div>

                {/* Bookings in window */}
                <div>
                  <div className="font-semibold text-slate-700 mb-1">
                    Bookings in window ({selectedSlotBookings.length})
                  </div>
                  {selectedSlotBookings.length === 0 ? (
                    <p className="text-slate-500">No reservations in this window.</p>
                  ) : (
                    <div className="space-y-1.5">
                      {selectedSlotBookings.map((b) => (
                        <div
                          key={b.id}
                          className="p-2 rounded-lg bg-red-50 border border-red-200 text-red-900"
                        >
                          <div className="font-semibold">
                            {b.userName} ({b.vehicleNumber})
                          </div>
                          <div>
                            {b.startTime}–{b.endTime}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Actions */}
                <div className="flex flex-col gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => toggleSlotBlock(selectedSlot.id)}
                    className={`inline-flex items-center justify-center gap-2 py-2 px-3 rounded-xl text-xs font-semibold border transition ${
                      selectedSlot.status === 'disabled'
                        ? 'bg-emerald-600 text-white border-emerald-600 hover:bg-emerald-700'
                        : 'bg-slate-800 text-white border-slate-800 hover:bg-slate-700'
                    }`}
                  >
                    {selectedSlot.status === 'disabled' ? (
                      <>
                        <Unlock className="w-3.5 h-3.5" />
                        <span>Unblock Slot</span>
                      </>
                    ) : (
                      <>
                        <Lock className="w-3.5 h-3.5" />
                        <span>Block for Maintenance</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => forceReleaseSlot(selectedSlot.id, date)}
                    className="inline-flex items-center justify-center gap-2 py-2 px-3 rounded-xl text-xs font-semibold bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 transition"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Force-Release Slot ({date})</span>
                  </button>
                </div>
              </div>
            ) : (
              <p className="text-xs text-slate-500">
                Click any slot on the lot map to inspect its graph metadata, reservations, or block/release it.
              </p>
            )}
          </div>

          {/* Publish Planned Campus Event */}
          <form
            onSubmit={handleCreateEvent}
            className="p-5 rounded-2xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700/60 shadow-sm space-y-3"
          >
            <div className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
              <CalendarX className="w-4 h-4 text-amber-600" />
              <span>Publish Planned Campus Event</span>
            </div>

            <input
              type="text"
              placeholder="Event title (e.g. Annual Tech Fest)"
              value={evTitle}
              onChange={(e) => setEvTitle(e.target.value)}
              required
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white text-slate-900"
            />
            <input
              type="text"
              placeholder="Optional description"
              value={evDesc}
              onChange={(e) => setEvDesc(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white text-slate-900"
            />
            <div className="flex items-center gap-3">
              <input
                type="date"
                value={evDate}
                onChange={(e) => setEvDate(e.target.value)}
                required
                className="flex-1 px-3 py-1.5 text-xs rounded-lg border border-slate-300 bg-white text-slate-900"
              />
              <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={evAllDay}
                  onChange={(e) => setEvAllDay(e.target.checked)}
                />
                All Day
              </label>
            </div>

            {!evAllDay && (
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="time"
                  value={evStart}
                  onChange={(e) => setEvStart(e.target.value)}
                  className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 bg-white text-slate-900"
                />
                <input
                  type="time"
                  value={evEnd}
                  onChange={(e) => setEvEnd(e.target.value)}
                  className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 bg-white text-slate-900"
                />
              </div>
            )}

            <div className="flex items-center gap-3 text-xs">
              <label className="inline-flex items-center gap-1">
                <input
                  type="radio"
                  checked={evScope === 'all'}
                  onChange={() => setEvScope('all')}
                />
                Entire Lot
              </label>
              <label className="inline-flex items-center gap-1">
                <input
                  type="radio"
                  checked={evScope === 'zones'}
                  onChange={() => setEvScope('zones')}
                />
                Specific Zones
              </label>
            </div>

            {evScope === 'zones' && (
              <div className="flex flex-wrap gap-1.5">
                {ALL_ZONES.map((z) => (
                  <button
                    key={z}
                    type="button"
                    onClick={() => toggleZoneSelection(z)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold border ${
                      evZones.includes(z)
                        ? 'bg-amber-500 text-slate-950 border-amber-500'
                        : 'bg-slate-50 text-slate-700 border-slate-300'
                    }`}
                  >
                    Zone {z}
                  </button>
                ))}
              </div>
            )}

            {evError && (
              <div className="flex items-center gap-1.5 text-xs text-red-600">
                <AlertCircle className="w-3.5 h-3.5" />
                <span>{evError}</span>
              </div>
            )}

            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs transition"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              <span>Publish Closure Event</span>
            </button>

            {events.length > 0 && (
              <div className="pt-2 border-t border-slate-200 space-y-1.5">
                <div className="text-xs font-semibold text-slate-700">
                  Published Events ({events.length})
                </div>
                {events.map((ev) => (
                  <div
                    key={ev.id}
                    className="p-2 rounded-lg bg-amber-50 border border-amber-200 text-xs flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-amber-950 truncate">
                        {ev.title}
                      </div>
                      <div className="text-amber-800">
                        {ev.date} • {ev.startTime}–{ev.endTime} •{' '}
                        {ev.scope === 'all' ? 'All Zones' : `Zones ${ev.zones.join(', ')}`}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteEvent(ev.id)}
                      className="p-1 text-red-600 hover:bg-red-100 rounded"
                      aria-label="Delete event"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </form>
        </div>
      </div>
    </div>
  );
};

export default AdminSlotControl;
