declare function describe(name: string, fn: () => void): void;
declare function test(name: string, fn: () => void): void;
declare function expect(actual: unknown): {
  toBe(expected: unknown): void;
  toThrow(pattern?: RegExp | string): void;
};

import slotsData from '../data/parkingSlots.json';
import { CampusEvent, ParkingSlot, SlotBooking } from '../types/parking';
import {
  computeWindowCongestion,
  getBookingLifecycleStatus,
  hasTimeOverlap,
  validateBookingCandidate,
} from './congestionEngine';

const allSlots = slotsData as ParkingSlot[];

function makeBooking(
  slotId: string,
  startTime = '09:00',
  endTime = '11:00',
  date = '2026-12-10',
  cancelled = false
): SlotBooking {
  return {
    id: `bk-${slotId}-${startTime}`,
    slotId,
    userId: 'user-1',
    userName: 'Test User',
    userEmail: 'user@example.com',
    vehicleType: 'car',
    vehicleNumber: 'KA-01-AB-1234',
    date,
    startTime,
    endTime,
    createdAt: '2026-12-01T08:00:00.000Z',
    cancelled,
  };
}

describe('congestionEngine', () => {
  test('detects overlapping and non-overlapping time windows accurately', () => {
    expect(hasTimeOverlap('09:00', '11:00', '10:00', '12:00')).toBe(true);
    expect(hasTimeOverlap('09:00', '11:00', '11:00', '13:00')).toBe(false);
    expect(hasTimeOverlap('11:00', '13:00', '09:00', '11:00')).toBe(false);
  });

  test('Rule A: auto-holds an interior slot when all exit paths are occupied', () => {
    // A1 exits via [A2, B1]; occupying both leaves A1 with no path to the drive aisle
    const bookings = [makeBooking('A2'), makeBooking('B1')];
    const result = computeWindowCongestion({
      slots: allSlots,
      bookings,
      events: [],
      date: '2026-12-10',
      startTime: '09:30',
      endTime: '10:30',
      congestionAwareEnabled: true,
    });

    expect(result.holdsBySlotId.has('A1')).toBe(true);
    expect(result.holdsBySlotId.get('A1')?.reasonType).toBe('no_exit_path');
  });

  test('Rule B: auto-holds an aisle slot if booking it would trap an existing interior car', () => {
    // A1 is booked, A2 is also booked -> B1 is the only exit for A1, so B1 must be held
    const bookings = [makeBooking('A1'), makeBooking('A2')];
    const result = computeWindowCongestion({
      slots: allSlots,
      bookings,
      events: [],
      date: '2026-12-10',
      startTime: '09:30',
      endTime: '10:30',
      congestionAwareEnabled: true,
    });

    expect(result.holdsBySlotId.has('B1')).toBe(true);
    expect(result.holdsBySlotId.get('B1')?.reasonType).toBe('would_trap_existing');
    expect(result.holdsBySlotId.get('B1')?.trappedSlotId).toBe('A1');

    expect(() =>
      validateBookingCandidate({
        slotId: 'B1',
        slots: allSlots,
        bookings,
        events: [],
        date: '2026-12-10',
        startTime: '09:30',
        endTime: '10:30',
        congestionAwareEnabled: true,
      })
    ).toThrow(/trap/i);
  });

  test('allows non-overlapping bookings on the same slot and respects toggle OFF', () => {
    const bookings = [makeBooking('A1', '09:00', '11:00'), makeBooking('A2', '09:00', '11:00')];

    // Non-overlapping window should not hold B1
    const later = computeWindowCongestion({
      slots: allSlots,
      bookings,
      events: [],
      date: '2026-12-10',
      startTime: '11:00',
      endTime: '13:00',
      congestionAwareEnabled: true,
    });
    expect(later.holdsBySlotId.has('B1')).toBe(false);

    // Congestion-aware disabled should produce no holds
    const disabled = computeWindowCongestion({
      slots: allSlots,
      bookings,
      events: [],
      date: '2026-12-10',
      startTime: '09:30',
      endTime: '10:30',
      congestionAwareEnabled: false,
    });
    expect(disabled.holdsBySlotId.size).toBe(0);
  });

  test('blocks slots matching planned campus events and computes lifecycle statuses', () => {
    const events: CampusEvent[] = [
      {
        id: 'ev-1',
        title: 'Convocation',
        description: 'VIP Parking',
        date: '2026-12-10',
        startTime: '08:00',
        endTime: '14:00',
        scope: 'zones',
        zones: ['A'],
        createdAt: '2026-12-01T08:00:00.000Z',
      },
    ];

    const result = computeWindowCongestion({
      slots: allSlots,
      bookings: [],
      events,
      date: '2026-12-10',
      startTime: '09:00',
      endTime: '11:00',
      congestionAwareEnabled: true,
    });

    expect(result.eventBlockedSlotIds.has('A1')).toBe(true);
    expect(result.eventBlockedSlotIds.has('B1')).toBe(false);

    const b = makeBooking('B2', '10:00', '12:00', '2026-12-10');
    expect(getBookingLifecycleStatus(b, new Date(2026, 11, 10, 9, 0))).toBe('upcoming');
    expect(getBookingLifecycleStatus(b, new Date(2026, 11, 10, 10, 30))).toBe('active');
    expect(getBookingLifecycleStatus(b, new Date(2026, 11, 10, 13, 0))).toBe('completed');
    expect(getBookingLifecycleStatus({ ...b, cancelled: true })).toBe('cancelled');
  });
});
