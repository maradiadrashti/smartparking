declare function describe(name: string, fn: () => void): void;
declare function test(name: string, fn: () => void): void;
declare function expect(actual: unknown): {
  toBe(expected: unknown): void;
  toBeGreaterThan(expected: number): void;
  toBeLessThan(expected: number): void;
  toBeTruthy(): void;
  not: {
    toBe(expected: unknown): void;
    toContain(expected: unknown): void;
  };
};

import slotsData from '../data/parkingSlots.json';
import { CampusEvent, ParkingSlot, SlotBooking } from '../types/parking';
import {
  generateAiParkingAdvice,
  recommendSlots,
  suggestOptimalTimings,
} from './aiParkingAdvisor';

const allSlots = slotsData as ParkingSlot[];

function makeBooking(
  slotId: string,
  startTime = '09:00',
  endTime = '11:00',
  date = '2026-12-23'
): SlotBooking {
  return {
    id: `bk-${slotId}-${startTime}`,
    slotId,
    userId: 'user-1',
    userName: 'testuser',
    userEmail: 'user@example.com',
    vehicleType: 'car',
    vehicleNumber: 'KA-01-EV-2026',
    date,
    startTime,
    endTime,
    createdAt: '2026-12-22T08:00:00.000Z',
    cancelled: false,
  };
}

describe('aiParkingAdvisor', () => {
  test('recommends an available direct-aisle slot and never suggests booked or auto-held slots', () => {
    // Occupy A1 and A2 -> B1 becomes auto-held (Rule B)
    const bookings = [makeBooking('A1'), makeBooking('A2')];
    const result = recommendSlots({
      slots: allSlots,
      bookings,
      events: [],
      date: '2026-12-23',
      startTime: '09:30',
      endTime: '10:30',
      congestionAwareEnabled: true,
      preference: 'quick-exit',
    });

    expect(result.bestSlot).toBeTruthy();
    expect(result.bestSlot?.isDirectAisle).toBe(true);
    const suggestedIds = [
      result.bestSlot?.slot.id,
      ...result.alternatives.map((a) => a.slot.id),
    ];
    expect(suggestedIds).not.toContain('A1');
    expect(suggestedIds).not.toContain('A2');
    expect(suggestedIds).not.toContain('B1');
  });

  test('suggests off-peak timings avoiding busy peak hours and event closures', () => {
    // Fill many slots during 09:00-11:00 and block entire lot 12:00-14:00 via event
    const busyMorning = allSlots
      .slice(0, 20)
      .map((s) => makeBooking(s.id, '09:00', '11:00', '2026-12-23'));

    const events: CampusEvent[] = [
      {
        id: 'ev-1',
        title: 'Campus Convocation',
        description: 'Lot closed midday',
        date: '2026-12-23',
        startTime: '12:00',
        endTime: '14:00',
        scope: 'all',
        zones: [],
        createdAt: '2026-12-22T08:00:00.000Z',
      },
    ];

    const suggestions = suggestOptimalTimings({
      slots: allSlots,
      bookings: busyMorning,
      events,
      date: '2026-12-23',
      startTime: '09:00',
      endTime: '11:00',
      congestionAwareEnabled: true,
      now: new Date(2026, 11, 22, 10, 0),
    });

    expect(suggestions.length).toBeGreaterThan(0);
    // Top suggested timing should avoid the 12:00-14:00 closure and have more free slots than 09:00-11:00
    expect(suggestions[0].freeSlots).toBeGreaterThan(30);
    expect(suggestions[0].startTime).not.toBe('12:00');
  });

  test('generates complete AI advice report with hourly load profile', () => {
    const report = generateAiParkingAdvice({
      slots: allSlots,
      bookings: [],
      events: [],
      date: '2026-12-23',
      startTime: '09:00',
      endTime: '11:00',
      congestionAwareEnabled: true,
      now: new Date(2026, 11, 22, 10, 0),
    });

    expect(report.bestSlot).toBeTruthy();
    expect(report.hourlyProfile.length).toBe(14);
    expect(report.currentWindowLevel).toBe('peak');
    expect(report.timingSuggestions.length).toBeGreaterThan(0);
  });
});
