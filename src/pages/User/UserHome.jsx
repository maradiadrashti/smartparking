import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  CalendarPlus,
  BookmarkCheck,
  Leaf,
  Fuel,
  Clock,
  Trees,
  Car,
  CalendarX,
  ArrowRight,
  MapPin,
} from 'lucide-react';
import {
  useCampusStore,
  getDateStringOffset,
  getCurrentTimeHHMM,
} from '../../services/campusStore';
import { aggregateRealizedAndProjected } from '../../config/impactConfig';
import {
  computeWindowCongestion,
  getBookingLifecycleStatus,
} from '../../utils/congestionEngine';

const UserHome = () => {
  const {
    currentUser,
    slots,
    bookings,
    events,
    assumptions,
    congestionAwareEnabled,
    now,
  } = useCampusStore();

  const userBookings = useMemo(
    () => bookings.filter((b) => b.userId === currentUser?.id),
    [bookings, currentUser]
  );

  const { realized, projected } = useMemo(
    () => aggregateRealizedAndProjected(userBookings, assumptions, now),
    [userBookings, assumptions, now]
  );

  const activeAndUpcoming = useMemo(() => {
    return userBookings.filter((b) => {
      const st = getBookingLifecycleStatus(b, now);
      return st === 'active' || st === 'upcoming';
    });
  }, [userBookings, now]);

  const liveAvailability = useMemo(() => {
    const today = getDateStringOffset(0);
    const startH = now.getHours();
    const start = getCurrentTimeHHMM(now);
    const end =
      startH >= 23
        ? '23:59'
        : `${String(Math.min(23, startH + 1)).padStart(2, '0')}:59`;

    const congestion = computeWindowCongestion({
      slots,
      bookings,
      events,
      date: today,
      startTime: start,
      endTime: end,
      congestionAwareEnabled,
    });

    const totalActive = slots.filter((s) => s.status !== 'disabled').length;
    const free = slots.filter(
      (s) =>
        s.status !== 'disabled' &&
        !congestion.eventBlockedSlotIds.has(s.id) &&
        !congestion.bookedSlotIds.has(s.id) &&
        !congestion.holdsBySlotId.has(s.id)
    ).length;

    return { free, totalActive };
  }, [slots, bookings, events, congestionAwareEnabled, now]);

  const upcomingEvents = useMemo(() => {
    const today = getDateStringOffset(0);
    return events
      .filter((e) => e.date >= today)
      .sort((a, b) => a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime));
  }, [events]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-24 pb-12 space-y-6">
      {/* Hero Banner */}
      <div className="p-6 sm:p-8 rounded-2xl bg-gradient-to-br from-violet-600 via-violet-700 to-indigo-800 text-white shadow-lg flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 text-xs font-semibold">
            <MapPin className="w-3.5 h-3.5" />
            <span>BMSIT Campus • {liveAvailability.free} / {liveAvailability.totalActive} bays free right now</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
            Welcome back, {currentUser?.name.split(' ')[0]}
          </h1>
          <p className="text-sm text-violet-100 max-w-xl">
            Vehicle <span className="font-semibold text-white">{currentUser?.vehicleNumber}</span>. Reserve your parking slot before arriving on campus to skip cruising and cut tailpipe emissions.
          </p>
        </div>

        <div className="flex flex-wrap gap-3 shrink-0">
          <Link
            to="/bookings"
            className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-white text-violet-700 font-bold text-sm hover:bg-violet-50 transition shadow"
          >
            <CalendarPlus className="w-4 h-4" />
            <span>Book Parking Slot</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
          <Link
            to="/my-bookings"
            className="inline-flex items-center gap-2 px-4 py-3 rounded-xl bg-white/15 hover:bg-white/25 text-white font-semibold text-sm transition"
          >
            <BookmarkCheck className="w-4 h-4" />
            <span>My Bookings ({activeAndUpcoming.length})</span>
          </Link>
        </div>
      </div>

      {/* Planned Campus Events Alerts */}
      {upcomingEvents.length > 0 && (
        <div className="rounded-2xl border border-amber-300 dark:border-amber-700/70 bg-amber-50 dark:bg-amber-950/40 p-4 space-y-2">
          <div className="flex items-center gap-2 text-sm font-bold text-amber-900 dark:text-amber-200">
            <CalendarX className="w-4 h-4 text-amber-600 shrink-0" />
            <span>Planned Campus Event Parking Closures</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {upcomingEvents.map((ev) => (
              <div
                key={ev.id}
                className="p-3 rounded-xl bg-white/80 dark:bg-slate-900/60 border border-amber-200 dark:border-amber-800/60 text-xs space-y-1"
              >
                <div className="font-bold text-slate-900 dark:text-white flex items-center justify-between gap-2">
                  <span>{ev.title}</span>
                  <span className="text-amber-700 dark:text-amber-300 font-semibold">
                    {ev.date} • {ev.startTime}–{ev.endTime}
                  </span>
                </div>
                <div className="text-slate-600 dark:text-slate-300">
                  {ev.scope === 'all'
                    ? 'Entire campus lot closed'
                    : `Zones ${ev.zones.join(', ')} closed`}
                  {ev.description ? ` — ${ev.description}` : ''}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700/60 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
            <span>Active / Upcoming</span>
            <Car className="w-4 h-4 text-violet-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">
            {activeAndUpcoming.length}
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {realized.totalBookings} completed/active realized
          </p>
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700/60 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
            <span>Realized Fuel Saved</span>
            <Fuel className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-emerald-600">
            {realized.fuelSaved_L.toFixed(2)} L
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            +{projected.fuelSaved_L.toFixed(2)} L projected upcoming
          </p>
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700/60 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
            <span>Realized CO₂ Avoided</span>
            <Leaf className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-emerald-600">
            {realized.co2Saved_kg.toFixed(2)} kg
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            +{projected.co2Saved_kg.toFixed(2)} kg projected upcoming
          </p>
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700/60 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
            <span>Time & Tree-Days Saved</span>
            <Trees className="w-4 h-4 text-teal-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">
            {realized.timeSavedMin} min
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {realized.treeDays.toFixed(1)} tree-days equivalent
          </p>
        </div>
      </div>

      {/* Upcoming Reservations Preview */}
      <div className="p-5 rounded-2xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700/60 shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            Your Active & Upcoming Reservations
          </h2>
          <Link
            to="/my-bookings"
            className="text-xs font-semibold text-violet-600 hover:underline"
          >
            View all →
          </Link>
        </div>

        {activeAndUpcoming.length === 0 ? (
          <div className="py-8 text-center text-sm text-slate-500 dark:text-slate-400 space-y-2">
            <p>You have no active or upcoming reservations right now.</p>
            <Link
              to="/bookings"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-violet-600 hover:underline"
            >
              <CalendarPlus className="w-3.5 h-3.5" />
              <span>Reserve a bay on the lot map</span>
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {activeAndUpcoming.slice(0, 6).map((b) => {
              const status = getBookingLifecycleStatus(b, now);
              return (
                <div
                  key={b.id}
                  className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-3"
                >
                  <div>
                    <div className="text-sm font-bold text-slate-900 dark:text-white">
                      Slot {b.slotId}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1 mt-0.5">
                      <Clock className="w-3.5 h-3.5" />
                      <span>
                        {b.date} • {b.startTime}–{b.endTime}
                      </span>
                    </div>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-full text-xs font-semibold capitalize ${
                      status === 'active'
                        ? 'bg-emerald-100 text-emerald-700'
                        : 'bg-blue-100 text-blue-700'
                    }`}
                  >
                    {status}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export default UserHome;
