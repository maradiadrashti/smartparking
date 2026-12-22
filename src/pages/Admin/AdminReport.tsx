import React, { useMemo, useState } from 'react';
import {
  FileBarChart2,
  Download,
  Printer,
  Leaf,
  Fuel,
  Trees,
  BarChart3,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from 'recharts';
import { useCampusStore } from '../../services/campusStore';
import {
  aggregateRealizedAndProjected,
  calculateBookingImpact,
} from '../../config/impactConfig';

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{
    name?: string;
    value?: number;
    color?: string;
    dataKey?: string;
    payload?: { trips?: number };
  }>;
  label?: string;
}

const ImpactTooltip: React.FC<CustomTooltipProps> = ({
  active,
  payload,
  label,
}) => {
  if (!active || !payload || payload.length === 0) return null;
  const trips = payload[0]?.payload?.trips;

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md px-3.5 py-2.5 shadow-lg text-xs space-y-1.5">
      <div className="font-bold text-slate-900 dark:text-white flex items-center justify-between gap-4">
        <span>{label}</span>
        {typeof trips === 'number' && (
          <span className="text-[11px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
            {trips} {trips === 1 ? 'trip' : 'trips'}
          </span>
        )}
      </div>
      <div className="space-y-1">
        {payload.map((entry) => (
          <div
            key={entry.dataKey || entry.name}
            className="flex items-center justify-between gap-4"
          >
            <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
              <span
                className="w-2.5 h-2.5 rounded-full"
                style={{ backgroundColor: entry.color }}
              />
              {entry.name}
            </span>
            <span className="font-bold text-slate-900 dark:text-white">
              {typeof entry.value === 'number' ? entry.value.toFixed(2) : entry.value}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};

const AdminReport: React.FC = () => {
  const { bookings, slots, assumptions, now } = useCampusStore();
  const [chartType, setChartType] = useState<'area' | 'bar'>('area');

  const { realized, projected, realizedBookings } = useMemo(
    () => aggregateRealizedAndProjected(bookings, assumptions, now),
    [bookings, assumptions, now]
  );

  const dailyChartData = useMemo(() => {
    const byDate = new Map<
      string,
      { date: string; fuelL: number; co2Kg: number; trips: number }
    >();
    for (const b of realizedBookings) {
      const m = calculateBookingImpact(b.vehicleType || 'car', assumptions);
      const curr = byDate.get(b.date) || {
        date: b.date,
        fuelL: 0,
        co2Kg: 0,
        trips: 0,
      };
      curr.fuelL = Number((curr.fuelL + m.fuelSaved_L).toFixed(3));
      curr.co2Kg = Number((curr.co2Kg + m.co2Saved_kg).toFixed(3));
      curr.trips += 1;
      byDate.set(b.date, curr);
    }
    return Array.from(byDate.values()).sort((a, b) => a.date.localeCompare(b.date));
  }, [realizedBookings, assumptions]);

  const zoneImpactData = useMemo(() => {
    const slotZoneMap = new Map(slots.map((s) => [s.id, s.zone]));
    const zones = ['A', 'B', 'C', 'D', 'E'];
    return zones.map((zone) => {
      const zBookings = realizedBookings.filter(
        (b) => slotZoneMap.get(b.slotId) === zone
      );
      let co2Kg = 0;
      let fuelL = 0;
      for (const b of zBookings) {
        const m = calculateBookingImpact(b.vehicleType || 'car', assumptions);
        co2Kg += m.co2Saved_kg;
        fuelL += m.fuelSaved_L;
      }
      return {
        zone: `Zone ${zone}`,
        trips: zBookings.length,
        co2Kg: Number(co2Kg.toFixed(3)),
        fuelL: Number(fuelL.toFixed(3)),
      };
    });
  }, [slots, realizedBookings, assumptions]);

  const handleExportCsv = () => {
    const headers = [
      'BookingID',
      'Date',
      'StartTime',
      'EndTime',
      'SlotID',
      'VehicleType',
      'VehicleNumber',
      'Cancelled',
      'FuelSaved_L',
      'CO2Saved_kg',
      'TimeSaved_min',
    ];
    const rows = bookings.map((b) => {
      const m = b.cancelled
        ? { fuelSaved_L: 0, co2Saved_kg: 0, timeSavedMin: 0 }
        : calculateBookingImpact(b.vehicleType || 'car', assumptions);
      return [
        b.id,
        b.date,
        b.startTime,
        b.endTime,
        b.slotId,
        b.vehicleType,
        b.vehicleNumber,
        b.cancelled ? 'Yes' : 'No',
        m.fuelSaved_L.toFixed(4),
        m.co2Saved_kg.toFixed(4),
        m.timeSavedMin,
      ].join(',');
    });
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bmsit-parking-sustainability-report.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-24 pb-12 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white tracking-tight flex items-center gap-2.5">
            <FileBarChart2 className="w-7 h-7 text-amber-500" />
            <span>Campus Sustainability Report</span>
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
            Daily environmental impact analytics, zone contributions, and CSV/PDF export.
          </p>
        </div>

        <div className="flex flex-wrap gap-2 print:hidden">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition shadow-sm"
          >
            <Download className="w-4 h-4" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold transition shadow-sm"
          >
            <Printer className="w-4 h-4" />
            <span>Print / PDF</span>
          </button>
        </div>
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700/60 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Realized Fuel Saved</span>
            <Fuel className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-emerald-600">
            {realized.fuelSaved_L.toFixed(2)} L
          </div>
          <p className="mt-1 text-xs text-slate-500">
            +{projected.fuelSaved_L.toFixed(2)} L projected
          </p>
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700/60 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Realized CO₂ Avoided</span>
            <Leaf className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-emerald-600">
            {realized.co2Saved_kg.toFixed(2)} kg
          </div>
          <p className="mt-1 text-xs text-slate-500">
            +{projected.co2Saved_kg.toFixed(2)} kg projected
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
            {realized.totalBookings} realized bookings
          </p>
        </div>
      </div>

      {/* Daily Fuel & CO2 Chart */}
      <div className="p-6 rounded-2xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700/60 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Daily Fuel & CO₂ Savings Trend
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Realized petrol saved (L) and tailpipe emissions avoided (kg CO₂) by date
            </p>
          </div>
          <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1 text-xs self-start print:hidden">
            <button
              type="button"
              onClick={() => setChartType('area')}
              className={`px-3 py-1 rounded-lg font-semibold transition ${
                chartType === 'area'
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Smooth Trend
            </button>
            <button
              type="button"
              onClick={() => setChartType('bar')}
              className={`px-3 py-1 rounded-lg font-semibold transition ${
                chartType === 'bar'
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Daily Bars
            </button>
          </div>
        </div>

        {dailyChartData.length === 0 ? (
          <div className="h-64 rounded-xl border border-dashed border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/30 flex flex-col items-center justify-center gap-2 text-xs text-slate-500">
            <BarChart3 className="w-8 h-8 text-slate-300" />
            <span>
              No realized bookings yet to plot daily sustainability metrics.
            </span>
          </div>
        ) : (
          <div className="h-80">
            <ResponsiveContainer width="100%" height="100%">
              {chartType === 'area' ? (
                <AreaChart
                  data={dailyChartData}
                  margin={{ top: 10, right: 16, left: -10, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="co2Grad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10b981" stopOpacity={0.42} />
                      <stop offset="95%" stopColor="#10b981" stopOpacity={0.02} />
                    </linearGradient>
                    <linearGradient id="fuelGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#8b5cf6" stopOpacity={0.38} />
                      <stop offset="95%" stopColor="#8b5cf6" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    vertical={false}
                    strokeDasharray="4 4"
                    stroke="#e2e8f0"
                  />
                  <XAxis
                    dataKey="date"
                    tick={{ fontSize: 11, fill: '#64748b' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: '#64748b' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip content={<ImpactTooltip />} />
                  <Legend
                    iconType="circle"
                    wrapperStyle={{ fontSize: '12px', paddingTop: '10px' }}
                  />
                  <Area
                    type="monotone"
                    dataKey="co2Kg"
                    name="CO₂ Avoided (kg)"
                    stroke="#10b981"
                    strokeWidth={2.5}
                    fill="url(#co2Grad)"
                    activeDot={{ r: 6, strokeWidth: 2, stroke: '#ffffff' }}
                  />
                  <Area
                    type="monotone"
                    dataKey="fuelL"
                    name="Fuel Saved (L)"
                    stroke="#8b5cf6"
                    strokeWidth={2.5}
                    fill="url(#fuelGrad)"
                    activeDot={{ r: 6, strokeWidth: 2, stroke: '#ffffff' }}
                  />
                </AreaChart>
              ) : (
                <BarChart
                  data={dailyChartData}
                  margin={{ top: 10, right: 16, left: -10, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="co2BarGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#10b981" />
                      <stop offset="100%" stopColor="#059669" />
                    </linearGradient>
                    <linearGradient id="fuelBarGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#8b5cf6" />
                      <stop offset="100%" stopColor="#6d28d9" />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    vertical={false}
                    strokeDasharray="4 4"
                    stroke="#e2e8f0"
                  />
                  <XAxis
                    dataKey="date"
                    tick={{ fontSize: 11, fill: '#64748b' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: '#64748b' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip content={<ImpactTooltip />} />
                  <Legend
                    iconType="circle"
                    wrapperStyle={{ fontSize: '12px', paddingTop: '10px' }}
                  />
                  <Bar
                    dataKey="co2Kg"
                    name="CO₂ Avoided (kg)"
                    fill="url(#co2BarGrad)"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={38}
                  />
                  <Bar
                    dataKey="fuelL"
                    name="Fuel Saved (L)"
                    fill="url(#fuelBarGrad)"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={38}
                  />
                </BarChart>
              )}
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Savings by Parking Zone */}
      <div className="p-6 rounded-2xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700/60 shadow-sm space-y-4">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            Sustainability Impact by Zone (A–E)
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Cumulative CO₂ and fuel savings contributed by each campus parking zone
          </p>
        </div>

        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={zoneImpactData}
              margin={{ top: 10, right: 16, left: -10, bottom: 0 }}
            >
              <defs>
                <linearGradient id="zoneCo2Grad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#14b8a6" />
                  <stop offset="100%" stopColor="#0d9488" />
                </linearGradient>
                <linearGradient id="zoneFuelGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#6366f1" />
                  <stop offset="100%" stopColor="#4f46e5" />
                </linearGradient>
              </defs>
              <CartesianGrid
                vertical={false}
                strokeDasharray="4 4"
                stroke="#e2e8f0"
              />
              <XAxis
                dataKey="zone"
                tick={{ fontSize: 12, fill: '#64748b' }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                tick={{ fontSize: 11, fill: '#64748b' }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip content={<ImpactTooltip />} />
              <Legend
                iconType="circle"
                wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }}
              />
              <Bar
                dataKey="co2Kg"
                name="CO₂ Avoided (kg)"
                fill="url(#zoneCo2Grad)"
                radius={[6, 6, 0, 0]}
                maxBarSize={42}
              />
              <Bar
                dataKey="fuelL"
                name="Fuel Saved (L)"
                fill="url(#zoneFuelGrad)"
                radius={[6, 6, 0, 0]}
                maxBarSize={42}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
};

export default AdminReport;
