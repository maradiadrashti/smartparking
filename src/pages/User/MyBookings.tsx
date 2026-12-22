import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Calendar,
  Clock,
  Car,
  XCircle,
  CalendarPlus,
  BookmarkCheck,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useCampusStore } from '../../services/campusStore';
import { BookingLifecycleStatus } from '../../types/parking';
import { getBookingLifecycleStatus } from '../../utils/congestionEngine';

const STATUS_BADGE: Record<BookingLifecycleStatus, string> = {
  active: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  upcoming: 'bg-blue-100 text-blue-800 border-blue-200',
  completed: 'bg-slate-100 text-slate-700 border-slate-200',
  cancelled: 'bg-red-100 text-red-700 border-red-200',
};

const MyBookings: React.FC = () => {
  const { bookings, currentUser, now, cancelBooking } = useCampusStore();
  const [filter, setFilter] = useState<'all' | BookingLifecycleStatus>('all');

  const userBookings = useMemo(() => {
    return bookings
      .filter((b) => b.userId === currentUser?.id)
      .map((b) => ({
        booking: b,
        status: getBookingLifecycleStatus(b, now),
      }))
      .sort((a, b) => b.booking.createdAt.localeCompare(a.booking.createdAt));
  }, [bookings, currentUser, now]);

  const filtered = useMemo(() => {
    if (filter === 'all') return userBookings;
    return userBookings.filter((item) => item.status === filter);
  }, [userBookings, filter]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-24 pb-12 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white tracking-tight">
            My Bookings
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
            Live reservation status updates automatically as your window starts and completes.
          </p>
        </div>

        <Link
          to="/bookings"
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-sm font-semibold transition shadow-sm self-start"
        >
          <CalendarPlus className="w-4 h-4" />
          <span>Book Another Slot</span>
        </Link>
      </div>

      {/* Filter Tabs */}
      <div className="flex flex-wrap gap-2">
        {(['all', 'active', 'upcoming', 'completed', 'cancelled'] as const).map(
          (tab) => {
            const count =
              tab === 'all'
                ? userBookings.length
                : userBookings.filter((x) => x.status === tab).length;
            return (
              <button
                key={tab}
                type="button"
                onClick={() => setFilter(tab)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold capitalize border transition ${
                  filter === tab
                    ? 'bg-violet-600 text-white border-violet-600'
                    : 'bg-white dark:bg-slate-900/80 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50'
                }`}
              >
                {tab} ({count})
              </button>
            );
          }
        )}
      </div>

      {/* Bookings List */}
      {filtered.length === 0 ? (
        <div className="p-10 rounded-2xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700/60 text-center space-y-3">
          <BookmarkCheck className="w-10 h-10 text-slate-400 mx-auto" />
          <p className="text-sm text-slate-600 dark:text-slate-300">
            No {filter === 'all' ? '' : filter} bookings found.
          </p>
          <Link
            to="/bookings"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-violet-600 hover:underline"
          >
            Reserve a slot on the interactive map →
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map(({ booking, status }) => {
            const canCancel = status === 'upcoming' || status === 'active';
            return (
              <div
                key={booking.id}
                className="p-5 rounded-2xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700/60 shadow-sm flex items-start justify-between gap-4"
              >
                <div className="space-y-2.5 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-lg font-bold text-slate-900 dark:text-white">
                      Slot {booking.slotId}
                    </span>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-xs font-semibold capitalize border ${STATUS_BADGE[status]}`}
                    >
                      {status}
                    </span>
                  </div>

                  <div className="space-y-1 text-xs text-slate-600 dark:text-slate-300">
                    <div className="flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-slate-400" />
                      <span>{booking.date}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-slate-400" />
                      <span>
                        {booking.startTime} – {booking.endTime}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Car className="w-3.5 h-3.5 text-slate-400" />
                      <span>{booking.vehicleNumber}</span>
                    </div>
                  </div>

                  {canCancel && (
                    <button
                      type="button"
                      onClick={() => cancelBooking(booking.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 text-xs font-semibold transition"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Cancel Booking</span>
                    </button>
                  )}
                </div>

                {status !== 'cancelled' && (
                  <div className="p-2 rounded-xl bg-white border border-slate-200 shrink-0">
                    <QRCodeSVG
                      value={JSON.stringify({
                        id: booking.id,
                        slotId: booking.slotId,
                        date: booking.date,
                        startTime: booking.startTime,
                        endTime: booking.endTime,
                        vehicleNumber: booking.vehicleNumber,
                      })}
                      size={72}
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default MyBookings;
