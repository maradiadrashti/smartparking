import React, { useMemo, useState } from 'react';
import { Table2, Search, XCircle } from 'lucide-react';
import { useCampusStore } from '../../services/campusStore';
import { BookingLifecycleStatus } from '../../types/parking';
import { getBookingLifecycleStatus } from '../../utils/congestionEngine';

const STATUS_BADGE: Record<BookingLifecycleStatus, string> = {
  active: 'bg-emerald-100 text-emerald-800',
  upcoming: 'bg-blue-100 text-blue-800',
  completed: 'bg-slate-100 text-slate-700',
  cancelled: 'bg-red-100 text-red-700',
};

const AdminAllBookings: React.FC = () => {
  const { bookings, slots, now, cancelBooking } = useCampusStore();

  const [query, setQuery] = useState('');
  const [zoneFilter, setZoneFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState('');

  const slotZoneMap = useMemo(
    () => new Map(slots.map((s) => [s.id, s.zone])),
    [slots]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return bookings
      .map((b) => ({
        booking: b,
        zone: slotZoneMap.get(b.slotId) || '-',
        status: getBookingLifecycleStatus(b, now),
      }))
      .filter(({ booking, zone }) => {
        if (zoneFilter !== 'all' && zone !== zoneFilter) return false;
        if (dateFilter && booking.date !== dateFilter) return false;
        if (!q) return true;
        return (
          booking.slotId.toLowerCase().includes(q) ||
          booking.userName.toLowerCase().includes(q) ||
          booking.userEmail.toLowerCase().includes(q) ||
          booking.vehicleNumber.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.booking.createdAt.localeCompare(a.booking.createdAt));
  }, [bookings, slotZoneMap, now, query, zoneFilter, dateFilter]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-24 pb-12 space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white tracking-tight flex items-center gap-2.5">
          <Table2 className="w-7 h-7 text-amber-500" />
          <span>All Campus Bookings</span>
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
          Search, filter, and force-cancel reservations across all campus parking zones.
        </p>
      </div>

      {/* Filters */}
      <div className="p-4 rounded-2xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700/60 shadow-sm grid grid-cols-1 sm:grid-cols-4 gap-3">
        <div className="sm:col-span-2 relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search slot, user, email, or vehicle number..."
            className="w-full pl-9 pr-3 py-2 text-sm rounded-xl border border-slate-300 bg-white text-slate-900"
          />
        </div>
        <select
          value={zoneFilter}
          onChange={(e) => setZoneFilter(e.target.value)}
          className="px-3 py-2 text-sm rounded-xl border border-slate-300 bg-white text-slate-900"
        >
          <option value="all">All Zones</option>
          {['A', 'B', 'C', 'D', 'E'].map((z) => (
            <option key={z} value={z}>
              Zone {z}
            </option>
          ))}
        </select>
        <input
          type="date"
          value={dateFilter}
          onChange={(e) => setDateFilter(e.target.value)}
          className="px-3 py-2 text-sm rounded-xl border border-slate-300 bg-white text-slate-900"
        />
      </div>

      {/* Table */}
      <div className="rounded-2xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700/60 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border-b border-slate-200">
              <tr>
                <th className="px-4 py-3 font-semibold">Slot</th>
                <th className="px-4 py-3 font-semibold">User</th>
                <th className="px-4 py-3 font-semibold">Vehicle</th>
                <th className="px-4 py-3 font-semibold">Date & Window</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                    No bookings match your filters.
                  </td>
                </tr>
              ) : (
                filtered.map(({ booking, zone, status }) => (
                  <tr key={booking.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-bold text-slate-900 dark:text-white">
                      {booking.slotId}{' '}
                      <span className="text-xs font-normal text-slate-500">
                        (Z{zone})
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900 dark:text-white">
                        {booking.userName}
                      </div>
                      <div className="text-xs text-slate-500">{booking.userEmail}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium">{booking.vehicleNumber}</div>
                      <div className="text-xs text-slate-500 capitalize">
                        {booking.vehicleType}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div>{booking.date}</div>
                      <div className="text-xs text-slate-500">
                        {booking.startTime} – {booking.endTime}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-xs font-semibold capitalize ${STATUS_BADGE[status]}`}
                      >
                        {status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {status !== 'cancelled' && status !== 'completed' && (
                        <button
                          type="button"
                          onClick={() => cancelBooking(booking.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 text-xs font-semibold"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>Force Cancel</span>
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default AdminAllBookings;
