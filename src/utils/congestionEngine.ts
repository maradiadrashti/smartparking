import {
  BookingLifecycleStatus,
  CampusEvent,
  ParkingSlot,
  SlotBooking,
} from '../types/parking';

export interface AutoHoldInfo {
  slotId: string;
  reasonType: 'no_exit_path' | 'would_trap_existing';
  trappedSlotId?: string;
  reasonMessage: string;
}

export interface WindowCongestionResult {
  adminBlockedSlotIds: Set<string>;
  eventBlockedSlotIds: Set<string>;
  bookedSlotIds: Set<string>;
  bookingsBySlotId: Map<string, SlotBooking[]>;
  overlappingEvents: CampusEvent[];
  holdsBySlotId: Map<string, AutoHoldInfo>;
}

export interface ComputeCongestionInput {
  slots: ParkingSlot[];
  bookings: SlotBooking[];
  events: CampusEvent[];
  date: string;
  startTime: string;
  endTime: string;
  congestionAwareEnabled: boolean;
}

export interface ValidateBookingInput extends ComputeCongestionInput {
  slotId: string;
}

/**
 * Converts an "HH:mm" string into minutes since midnight.
 */
export function timeToMinutes(hhmm: string): number {
  const parts = hhmm.split(':');
  if (parts.length !== 2) return NaN;
  const h = Number(parts[0]);
  const m = Number(parts[1]);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return NaN;
  return h * 60 + m;
}

/**
 * Returns true if two [start, end) time intervals overlap.
 */
export function hasTimeOverlap(
  aStart: string,
  aEnd: string,
  bStart: string,
  bEnd: string
): boolean {
  const s1 = timeToMinutes(aStart);
  const e1 = timeToMinutes(aEnd);
  const s2 = timeToMinutes(bStart);
  const e2 = timeToMinutes(bEnd);
  if (
    !Number.isFinite(s1) ||
    !Number.isFinite(e1) ||
    !Number.isFinite(s2) ||
    !Number.isFinite(e2)
  ) {
    return false;
  }
  return s1 < e2 && s2 < e1;
}

/**
 * Parses a YYYY-MM-DD date and HH:mm time into a local Date.
 */
export function parseBookingDateTime(date: string, hhmm: string): Date {
  const [y, m, d] = date.split('-').map(Number);
  const [h, min] = hhmm.split(':').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, h || 0, min || 0, 0, 0);
}

/**
 * Evaluates a booking's live lifecycle status against `now`.
 */
export function getBookingLifecycleStatus(
  booking: SlotBooking,
  now: Date = new Date()
): BookingLifecycleStatus {
  if (booking.cancelled) {
    return 'cancelled';
  }
  const start = parseBookingDateTime(booking.date, booking.startTime);
  const end = parseBookingDateTime(booking.date, booking.endTime);
  const nowMs = now.getTime();

  if (nowMs < start.getTime()) {
    return 'upcoming';
  }
  if (nowMs <= end.getTime()) {
    return 'active';
  }
  return 'completed';
}

/**
 * Returns the first overlapping CampusEvent that blocks `slot`, or null if none.
 */
export function isSlotBlockedByEvent(
  slot: ParkingSlot,
  overlappingEvents: CampusEvent[]
): CampusEvent | null {
  for (const ev of overlappingEvents) {
    if (ev.scope === 'all') {
      return ev;
    }
    if (ev.scope === 'zones' && ev.zones.includes(slot.zone)) {
      return ev;
    }
  }
  return null;
}

/**
 * Checks via BFS whether a vehicle parked at `startSlotId` can reach a drive
 * aisle (any slot with `aisleSide !== 'none'`) through unblocked, unoccupied slots.
 */
export function hasFreeExitPath(
  startSlotId: string,
  slotById: Map<string, ParkingSlot>,
  occupiedOrBlockedIds: Set<string>
): boolean {
  const startSlot = slotById.get(startSlotId);
  if (!startSlot) return false;
  if (startSlot.aisleSide !== 'none') {
    return true;
  }

  const visited = new Set<string>([startSlotId]);
  const queue: string[] = [];

  for (const neighborId of startSlot.exitNeighbors) {
    if (!occupiedOrBlockedIds.has(neighborId) && !visited.has(neighborId)) {
      visited.add(neighborId);
      queue.push(neighborId);
    }
  }

  while (queue.length > 0) {
    const currentId = queue.shift()!;
    const current = slotById.get(currentId);
    if (!current) continue;

    if (current.aisleSide !== 'none') {
      return true;
    }

    for (const nextId of current.exitNeighbors) {
      if (!occupiedOrBlockedIds.has(nextId) && !visited.has(nextId)) {
        visited.add(nextId);
        queue.push(nextId);
      }
    }
  }

  return false;
}

/**
 * Computes booked, blocked, and congestion auto-held slots for a given time window.
 */
export function computeWindowCongestion({
  slots,
  bookings,
  events,
  date,
  startTime,
  endTime,
  congestionAwareEnabled,
}: ComputeCongestionInput): WindowCongestionResult {
  const adminBlockedSlotIds = new Set<string>();
  const eventBlockedSlotIds = new Set<string>();
  const bookedSlotIds = new Set<string>();
  const bookingsBySlotId = new Map<string, SlotBooking[]>();
  const holdsBySlotId = new Map<string, AutoHoldInfo>();

  const slotById = new Map<string, ParkingSlot>();
  for (const slot of slots) {
    slotById.set(slot.id, slot);
    if (slot.status === 'disabled') {
      adminBlockedSlotIds.add(slot.id);
    }
  }

  const validWindow =
    Boolean(date) &&
    Boolean(startTime) &&
    Boolean(endTime) &&
    timeToMinutes(startTime) < timeToMinutes(endTime);

  const overlappingEvents = validWindow
    ? events.filter(
        (ev) =>
          ev.date === date &&
          hasTimeOverlap(ev.startTime, ev.endTime, startTime, endTime)
      )
    : [];

  for (const slot of slots) {
    if (isSlotBlockedByEvent(slot, overlappingEvents)) {
      eventBlockedSlotIds.add(slot.id);
    }
  }

  if (validWindow) {
    for (const b of bookings) {
      if (b.cancelled || b.date !== date) continue;
      if (hasTimeOverlap(b.startTime, b.endTime, startTime, endTime)) {
        bookedSlotIds.add(b.slotId);
        const existing = bookingsBySlotId.get(b.slotId) || [];
        existing.push(b);
        bookingsBySlotId.set(b.slotId, existing);
      }
    }
  }

  if (!congestionAwareEnabled) {
    return {
      adminBlockedSlotIds,
      eventBlockedSlotIds,
      bookedSlotIds,
      bookingsBySlotId,
      overlappingEvents,
      holdsBySlotId,
    };
  }

  const baseOccupiedOrBlocked = new Set<string>();
  adminBlockedSlotIds.forEach((id) => baseOccupiedOrBlocked.add(id));
  eventBlockedSlotIds.forEach((id) => baseOccupiedOrBlocked.add(id));
  bookedSlotIds.forEach((id) => baseOccupiedOrBlocked.add(id));

  const bookedIdList = Array.from(bookedSlotIds);

  for (const candidate of slots) {
    if (baseOccupiedOrBlocked.has(candidate.id)) {
      continue;
    }

    const simulatedOccupied = new Set<string>(Array.from(baseOccupiedOrBlocked));
    simulatedOccupied.add(candidate.id);

    // Rule A: Check if the candidate itself has a free exit path to a drive aisle
    if (!hasFreeExitPath(candidate.id, slotById, simulatedOccupied)) {
      holdsBySlotId.set(candidate.id, {
        slotId: candidate.id,
        reasonType: 'no_exit_path',
        reasonMessage: 'Held to avoid blocking neighbouring cars.',
      });
      continue;
    }

    // Rule B: Check if booking this candidate would trap any already-booked car
    for (const bookedId of bookedIdList) {
      if (!hasFreeExitPath(bookedId, slotById, simulatedOccupied)) {
        holdsBySlotId.set(candidate.id, {
          slotId: candidate.id,
          reasonType: 'would_trap_existing',
          trappedSlotId: bookedId,
          reasonMessage: `Held to avoid blocking neighbouring cars (would trap ${bookedId}).`,
        });
        break;
      }
    }
  }

  return {
    adminBlockedSlotIds,
    eventBlockedSlotIds,
    bookedSlotIds,
    bookingsBySlotId,
    overlappingEvents,
    holdsBySlotId,
  };
}

/**
 * Validates whether a candidate booking is allowed; throws a descriptive Error if not.
 */
export function validateBookingCandidate({
  slotId,
  date,
  startTime,
  endTime,
  slots,
  bookings,
  events,
  congestionAwareEnabled,
}: ValidateBookingInput): void {
  if (!date) {
    throw new Error('Please choose a valid booking date.');
  }
  const sMin = timeToMinutes(startTime);
  const eMin = timeToMinutes(endTime);
  if (!Number.isFinite(sMin) || !Number.isFinite(eMin) || sMin >= eMin) {
    throw new Error('End time must be after start time.');
  }

  const slot = slots.find((s) => s.id === slotId);
  if (!slot) {
    throw new Error(`Slot ${slotId} does not exist.`);
  }

  const congestion = computeWindowCongestion({
    slots,
    bookings,
    events,
    date,
    startTime,
    endTime,
    congestionAwareEnabled,
  });

  if (congestion.adminBlockedSlotIds.has(slotId)) {
    throw new Error(`Slot ${slotId} is currently blocked by admin.`);
  }

  if (congestion.eventBlockedSlotIds.has(slotId)) {
    const ev = isSlotBlockedByEvent(slot, congestion.overlappingEvents);
    throw new Error(
      ev
        ? `Slot ${slotId} is closed for campus event "${ev.title}" (${ev.startTime}–${ev.endTime}).`
        : `Slot ${slotId} is closed for a planned campus event.`
    );
  }

  if (congestion.bookedSlotIds.has(slotId)) {
    throw new Error(
      `Slot ${slotId} is already booked between ${startTime} and ${endTime}.`
    );
  }

  const hold = congestion.holdsBySlotId.get(slotId);
  if (hold) {
    if (hold.reasonType === 'would_trap_existing' && hold.trappedSlotId) {
      throw new Error(
        `Cannot book ${slotId}: it would trap a vehicle parked at ${hold.trappedSlotId}.`
      );
    }
    throw new Error(
      `Slot ${slotId} is auto-held: ${hold.reasonMessage}`
    );
  }
}
