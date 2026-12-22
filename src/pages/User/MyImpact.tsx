import React, { useMemo } from 'react';
import { Fuel, Leaf, Trees, Clock, Info } from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { useCampusStore } from '../../services/campusStore';
import {
  aggregateRealizedAndProjected,
  calculateBookingImpact,
} from '../../config/impactConfig';

const MyImpact: React.FC = () => {
  const { bookings, currentUser, assumptions, now } = useCampusStore();

  const userBookings = useMemo(
    () => bookings.filter((b) => b.userId === currentUser?.id),
    [bookings, currentUser]
  );

  const { realized, projected, realizedBookings, upcomingBookings } = useMemo(
    () => aggregateRealizedAndProjected(userBookings, assumptions, now),
    [userBookings, assumptions, now]
  );

  const dailySeries = useMemo(() => {
    const byDate = new Map<string, { date: string; co2Kg: number; fuelL: number }>();
    for (const b of realizedBookings) {
      const m = calculateBookingImpact(b.vehicleType || 'car', assumptions);
      const curr = byDate.get(b.date) || { date: b.date, co2Kg: 0, fuelL: 0 };
      curr.co2Kg = Number((curr.co2Kg + m.co2Saved_kg).toFixed(3));
      curr.fuelL = Number((curr.fuelL + m.fuelSaved_L).toFixed(3));
      byDate.set(b.date, curr);
    }
    return Array.from(byDate.values()).sort((a, b) => a.date.localeCompare(b.date));
  }, [realizedBookings, assumptions]);

  const timeSavedPerTrip = Math.max(
    0,
    assumptions.avgSearchTimeWithoutBookingMin - assumptions.avgSearchTimeWithBookingMin
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-24 pb-12 space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white tracking-tight">
          My Environmental Impact
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
          Realized savings come exclusively from your non-cancelled bookings whose start time has passed.
        </p>
      </div>

      {/* Realized KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700/60 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Fuel Saved</span>
            <Fuel className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-emerald-600">
            {realized.fuelSaved_L.toFixed(2)} L
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Across {realized.totalBookings} realized trips
          </p>
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700/60 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>CO₂ Avoided</span>
            <Leaf className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-emerald-600">
            {realized.co2Saved_kg.toFixed(2)} kg
          </div>
          <p className="mt-1 text-xs text-slate-500">
            {assumptions.co2_kgPerLitrePetrol} kg CO₂/L petrol
          </p>
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700/60 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Tree-Days Equivalent</span>
            <Trees className="w-4 h-4 text-teal-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">
            {realized.treeDays.toFixed(1)} days
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Based on {assumptions.treeAbsorb_kgCO2PerYear} kg CO₂/year/tree
          </p>
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700/60 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Cruising Time Saved</span>
            <Clock className="w-4 h-4 text-violet-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">
            {realized.timeSavedMin} min
          </div>
          <p className="mt-1 text-xs text-slate-500">
            {timeSavedPerTrip} min saved per trip
          </p>
        </div>
      </div>

      {/* Projected Savings Card */}
      <div className="p-5 rounded-2xl bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60">
        <h2 className="text-sm font-bold text-emerald-900 dark:text-emerald-200">
          Projected Savings from Upcoming Bookings ({upcomingBookings.length})
        </h2>
        <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
          <div>
            <div className="text-emerald-700 dark:text-emerald-400">Projected Fuel</div>
            <div className="text-base font-bold text-emerald-950 dark:text-white">
              +{projected.fuelSaved_L.toFixed(2)} L
            </div>
          </div>
          <div>
            <div className="text-emerald-700 dark:text-emerald-400">Projected CO₂</div>
            <div className="text-base font-bold text-emerald-950 dark:text-white">
              +{projected.co2Saved_kg.toFixed(2)} kg
            </div>
          </div>
          <div>
            <div className="text-emerald-700 dark:text-emerald-400">Projected Tree-Days</div>
            <div className="text-base font-bold text-emerald-950 dark:text-white">
              +{projected.treeDays.toFixed(1)} days
            </div>
          </div>
          <div>
            <div className="text-emerald-700 dark:text-emerald-400">Projected Time Saved</div>
            <div className="text-base font-bold text-emerald-950 dark:text-white">
              +{projected.timeSavedMin} min
            </div>
          </div>
        </div>
      </div>

      {/* Chart + Methodology */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 p-5 rounded-2xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700/60 shadow-sm space-y-3">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            Daily Realized CO₂ Avoided (kg)
          </h2>
          {dailySeries.length === 0 ? (
            <div className="h-56 flex items-center justify-center text-xs text-slate-500">
              No realized bookings yet. Once a reservation&apos;s start time passes, your daily CO₂ impact will appear here.
            </div>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={dailySeries}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="date" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Bar dataKey="co2Kg" name="CO₂ Avoided (kg)" fill="#10b981" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700/60 shadow-sm space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
            <Info className="w-4 h-4 text-violet-600" />
            <span>Calculation Formula</span>
          </div>
          <ul className="text-xs text-slate-600 dark:text-slate-300 space-y-2 leading-relaxed">
            <li>
              <strong>Cruising saved:</strong>{' '}
              {assumptions.avgSearchTimeWithoutBookingMin} min (unbooked) −{' '}
              {assumptions.avgSearchTimeWithBookingMin} min (pre-booked) ={' '}
              <strong>{timeSavedPerTrip} min/trip</strong>
            </li>
            <li>
              <strong>Idling fuel rate:</strong>{' '}
              {assumptions.idleFuelCar_LperHour} L/hr (car)
            </li>
            <li>
              <strong>CO₂ factor:</strong>{' '}
              {assumptions.co2_kgPerLitrePetrol} kg CO₂ per litre petrol
            </li>
            <li>
              <strong>Tree equivalent:</strong>{' '}
              {assumptions.treeAbsorb_kgCO2PerYear} kg CO₂/year per mature tree
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
};

export default MyImpact;
