import React, { useMemo } from 'react';
import {
  LayoutDashboard,
  ShieldAlert,
  Fuel,
  Leaf,
  Calendar,
  CalendarX,
  Car,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import {
  useCampusStore,
  getDateStringOffset,
  getCurrentTimeHHMM,
} from '../../services/campusStore';
import { aggregateRealizedAndProjected } from '../../config/impactConfig';
import {
  computeWindowCongestion,
  hasTimeOverlap,
} from '../../utils/congestionEngine';

const PeakHoursTooltip: React.FC<{
  active?: boolean;
  payload?: Array<{ value?: number }>;
  label?: string;
}> = ({ active, payload, label }) => {
  if (!active || !payload || payload.length === 0) return null;
  const val = payload[0]?.value ?? 0;
  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md px-3 py-2 shadow-lg text-xs">
      <div className="font-bold text-slate-900 dark:text-white">{label}</div>
      <div className="text-slate-600 dark:text-slate-300 mt-0.5">
        Reservations: <strong className="text-violet-600">{val}</strong>
      </div>
    </div>
  );
};

const AdminDashboard: React.FC = () => {
  const {
    slots,
    bookings,
    events,
    assumptions,
    congestionAwareEnabled,
    now,
  } = useCampusStore();

  const today = getDateStringOffset(0);
  const weekAgo = getDateStringOffset(-6);

  const liveWindow = useMemo(() => {
    const startH = now.getHours();
    const startTime = getCurrentTimeHHMM(now);
    const endTime =
      startH >= 23
        ? '23:59'
        : `${String(Math.min(23, startH + 1)).padStart(2, '0')}:59`;

    return computeWindowCongestion({
      slots,
      bookings,
      events,
      date: today,
      startTime,
      endTime,
      congestionAwareEnabled,
    });
  }, [slots, bookings, events, today, congestionAwareEnabled, now]);

  const zoneOccupancy = useMemo(() => {
    const zones = ['A', 'B', 'C', 'D', 'E'];
    return zones.map((zone) => {
      const zSlots = slots.filter((s) => s.zone === zone);
      const total = zSlots.length;
      const booked = zSlots.filter((s) => liveWindow.bookedSlotIds.has(s.id)).length;
      const blocked = zSlots.filter(
        (s) =>
          liveWindow.adminBlockedSlotIds.has(s.id) ||
          liveWindow.eventBlockedSlotIds.has(s.id)
      ).length;
      const held = zSlots.filter((s) => liveWindow.holdsBySlotId.has(s.id)).length;
      const free = Math.max(0, total - booked - blocked - held);
      return { zone: `Zone ${zone}`, total, booked, blocked, held, free };
    });
  }, [slots, liveWindow]);

  const peakHoursData = useMemo(() => {
    const activeBookings = bookings.filter((b) => !b.cancelled);
    const hours = Array.from({ length: 15 }, (_, idx) => idx + 7); // 07:00 - 21:00
    return hours.map((h) => {
      const start = `${String(h).padStart(2, '0')}:00`;
      const end = `${String(h + 1).padStart(2, '0')}:00`;
      const count = activeBookings.filter((b) =>
        hasTimeOverlap(b.startTime, b.endTime, start, end)
      ).length;
      return { hour: `${String(h).padStart(2, '0')}:00`, bookings: count };
    });
  }, [bookings]);

  const { realized, projected } = useMemo(
    () => aggregateRealizedAndProjected(bookings, assumptions, now),
    [bookings, assumptions, now]
  );

  const todayCount = useMemo(
    () => bookings.filter((b) => !b.cancelled && b.date === today).length,
    [bookings, today]
  );

  const weekCount = useMemo(
    () =>
      bookings.filter(
        (b) => !b.cancelled && b.date >= weekAgo && b.date <= today
      ).length,
    [bookings, weekAgo, today]
  );

  const totalFree = zoneOccupancy.reduce((s, z) => s + z.free, 0);
  const totalBooked = zoneOccupancy.reduce((s, z) => s + z.booked, 0);
  const autoHeldSlots = Array.from(liveWindow.holdsBySlotId.keys());
  const maxPeakBookings = Math.max(
    1,
    ...peakHoursData.map((p) => p.bookings)
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-24 pb-12 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white tracking-tight flex items-center gap-2.5">
            <LayoutDashboard className="w-7 h-7 text-amber-500" />
            <span>Campus Operations & Impact Dashboard</span>
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
            Live lot occupancy, congestion auto-holds, and realized sustainability savings.
          </p>
        </div>
      </div>

      {/* Top KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700/60 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Live Lot Availability</span>
            <Car className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">
            {totalFree} / {slots.length} Free
          </div>
          <p className="mt-1 text-xs text-slate-500">
            {totalBooked} currently occupied
          </p>
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700/60 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Bookings (Today / 7d)</span>
            <Calendar className="w-4 h-4 text-violet-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">
            {todayCount} / {weekCount}
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Non-cancelled reservations
          </p>
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700/60 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Auto-Held Slots</span>
            <ShieldAlert className="w-4 h-4 text-amber-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-amber-600">
            {autoHeldSlots.length}
          </div>
          <p className="mt-1 text-xs text-slate-500">
            {congestionAwareEnabled
              ? autoHeldSlots.length > 0
                ? `Congestion prevented: ${autoHeldSlots.join(', ')}`
                : 'No boxed-in risks right now'
              : 'Congestion engine paused'}
          </p>
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700/60 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Campus CO₂ Avoided</span>
            <Leaf className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-emerald-600">
            {realized.co2Saved_kg.toFixed(2)} kg
          </div>
          <p className="mt-1 text-xs text-slate-500">
            +{projected.co2Saved_kg.toFixed(2)} kg projected • {realized.fuelSaved_L.toFixed(2)} L fuel saved
          </p>
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Live Occupancy by Zone */}
        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700/60 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Live Occupancy by Zone (A–E)
            </h2>
            <div className="flex flex-wrap items-center gap-2.5 text-[11px] text-slate-500">
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-violet-600" />
                Booked
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-amber-500" />
                Held
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-slate-400" />
                Blocked
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                Free
              </span>
            </div>
          </div>
          <div className="space-y-3.5">
            {zoneOccupancy.map((z) => {
              const bookedPct = z.total > 0 ? (z.booked / z.total) * 100 : 0;
              const heldPct = z.total > 0 ? (z.held / z.total) * 100 : 0;
              const blockedPct = z.total > 0 ? (z.blocked / z.total) * 100 : 0;
              const freePct = Math.max(0, 100 - bookedPct - heldPct - blockedPct);
              return (
                <div key={z.zone} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      {z.zone}
                    </span>
                    <span className="text-slate-500">
                      <strong className="text-emerald-600">{z.free}</strong> free •{' '}
                      {z.booked} booked • {z.held} held • {z.blocked} blocked ({z.total})
                    </span>
                  </div>
                  <div className="w-full h-3 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden flex">
                    {bookedPct > 0 && (
                      <div
                        className="h-full bg-violet-600 transition-all"
                        style={{ width: `${bookedPct}%` }}
                      />
                    )}
                    {heldPct > 0 && (
                      <div
                        className="h-full bg-amber-500 transition-all"
                        style={{ width: `${heldPct}%` }}
                      />
                    )}
                    {blockedPct > 0 && (
                      <div
                        className="h-full bg-slate-400 transition-all"
                        style={{ width: `${blockedPct}%` }}
                      />
                    )}
                    {freePct > 0 && (
                      <div
                        className="h-full bg-emerald-400/80 transition-all"
                        style={{ width: `${freePct}%` }}
                      />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Peak Parking Hours */}
        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700/60 shadow-sm space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Peak Parking Hours Distribution
            </h2>
            <span className="text-[11px] font-medium text-slate-500">
              07:00 – 21:00
            </span>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={peakHoursData}
                margin={{ top: 8, right: 8, left: -18, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="peakBarGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#8b5cf6" />
                    <stop offset="100%" stopColor="#6366f1" />
                  </linearGradient>
                  <linearGradient id="peakHotGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#f59e0b" />
                    <stop offset="100%" stopColor="#d97706" />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  vertical={false}
                  strokeDasharray="4 4"
                  stroke="#e2e8f0"
                />
                <XAxis
                  dataKey="hour"
                  tick={{ fontSize: 10, fill: '#64748b' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip content={<PeakHoursTooltip />} />
                <Bar
                  dataKey="bookings"
                  name="Reservations"
                  radius={[6, 6, 0, 0]}
                  maxBarSize={26}
                >
                  {peakHoursData.map((entry) => (
                    <Cell
                      key={entry.hour}
                      fill={
                        entry.bookings > 0 && entry.bookings === maxPeakBookings
                          ? 'url(#peakHotGrad)'
                          : 'url(#peakBarGrad)'
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Campus Fuel & Events Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700/60 shadow-sm space-y-3">
          <div className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
            <Fuel className="w-4 h-4 text-emerald-600" />
            <span>Realized vs Projected Environmental KPIs</span>
          </div>
          <div className="grid grid-cols-2 gap-4 text-xs">
            <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200">
              <div className="font-semibold text-emerald-800">Realized ({realized.totalBookings} trips)</div>
              <div className="mt-1 text-lg font-bold text-emerald-950">
                {realized.fuelSaved_L.toFixed(2)} L / {realized.co2Saved_kg.toFixed(2)} kg CO₂
              </div>
              <div className="text-emerald-700 mt-0.5">
                {realized.treeDays.toFixed(1)} tree-days • {realized.timeSavedMin} min saved
              </div>
            </div>
            <div className="p-3.5 rounded-xl bg-blue-50 border border-blue-200">
              <div className="font-semibold text-blue-800">Projected ({projected.totalBookings} upcoming)</div>
              <div className="mt-1 text-lg font-bold text-blue-950">
                {projected.fuelSaved_L.toFixed(2)} L / {projected.co2Saved_kg.toFixed(2)} kg CO₂
              </div>
              <div className="text-blue-700 mt-0.5">
                {projected.treeDays.toFixed(1)} tree-days • {projected.timeSavedMin} min saved
              </div>
            </div>
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700/60 shadow-sm space-y-3">
          <div className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
            <CalendarX className="w-4 h-4 text-amber-600" />
            <span>Active & Upcoming Planned Events ({events.length})</span>
          </div>
          {events.length === 0 ? (
            <p className="text-xs text-slate-500">
              No planned campus events scheduled. Publish closures from Slot Control.
            </p>
          ) : (
            <div className="space-y-2 max-h-40 overflow-y-auto">
              {events.map((ev) => (
                <div
                  key={ev.id}
                  className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-xs flex items-center justify-between gap-2"
                >
                  <div>
                    <div className="font-bold text-amber-950">{ev.title}</div>
                    <div className="text-amber-800">
                      {ev.date} ({ev.startTime}–{ev.endTime}) •{' '}
                      {ev.scope === 'all' ? 'Entire Lot' : `Zones ${ev.zones.join(', ')}`}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default AdminDashboard;
