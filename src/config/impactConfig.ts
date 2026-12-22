import { SlotBooking, SlotType } from '../types/parking';
import { getBookingLifecycleStatus } from '../utils/congestionEngine';

/**
 * Environmental Impact Assumptions (all figures are estimates for campus cruising).
 * Admins can edit these assumptions live on the Sustainability Report page.
 */
export interface ImpactAssumptions {
  /** Typical campus cruising time looking for an open spot without a booking (minutes) */
  avgSearchTimeWithoutBookingMin: number;
  /** Average time to reach a pre-booked slot directly (minutes) */
  avgSearchTimeWithBookingMin: number;
  /** Petrol car idling/crawling fuel consumption (litres per hour) */
  idleFuelCar_LperHour: number;
  /** Two-wheeler idling/crawling fuel consumption (litres per hour) */
  idleFuelBike_LperHour: number;
  /** Standard petrol tailpipe emission factor (kg CO₂ per litre) */
  co2_kgPerLitrePetrol: number;
  /** Average mature tree CO₂ absorption rate (kg CO₂ per year) */
  treeAbsorb_kgCO2PerYear: number;
}

export const DEFAULT_IMPACT_ASSUMPTIONS: ImpactAssumptions = {
  avgSearchTimeWithoutBookingMin: 8,
  avgSearchTimeWithBookingMin: 1,
  idleFuelCar_LperHour: 0.8,
  idleFuelBike_LperHour: 0.25,
  co2_kgPerLitrePetrol: 2.31,
  treeAbsorb_kgCO2PerYear: 21,
};

export interface ImpactMetrics {
  totalBookings: number;
  timeSavedMin: number;
  fuelSaved_L: number;
  co2Saved_kg: number;
  treeDays: number;
}

export function getIdleFuelRate(
  vehicleType: SlotType,
  assumptions: ImpactAssumptions
): number {
  return vehicleType === 'bike'
    ? assumptions.idleFuelBike_LperHour
    : assumptions.idleFuelCar_LperHour;
}

/**
 * Computes estimated environmental savings for a single booking:
 *   fuelSaved_L = ((withoutMin - withMin) / 60) * idleFuelRate(vehicleType)
 *   co2Saved_kg = fuelSaved_L * co2_kgPerLitrePetrol
 *   trees = co2Saved_kg / treeAbsorb_kgCO2PerYear  (converted to tree-days: trees * 365)
 */
export function calculateBookingImpact(
  vehicleType: SlotType,
  assumptions: ImpactAssumptions
): ImpactMetrics {
  const timeSavedMin = Math.max(
    0,
    assumptions.avgSearchTimeWithoutBookingMin - assumptions.avgSearchTimeWithBookingMin
  );
  const fuelRate = getIdleFuelRate(vehicleType, assumptions);
  const fuelSaved_L = (timeSavedMin / 60) * fuelRate;
  const co2Saved_kg = fuelSaved_L * assumptions.co2_kgPerLitrePetrol;
  const treeYears =
    assumptions.treeAbsorb_kgCO2PerYear > 0
      ? co2Saved_kg / assumptions.treeAbsorb_kgCO2PerYear
      : 0;
  const treeDays = treeYears * 365;

  return {
    totalBookings: 1,
    timeSavedMin,
    fuelSaved_L,
    co2Saved_kg,
    treeDays,
  };
}

export function aggregateImpact(
  bookings: Array<{ vehicleType?: SlotType }>,
  assumptions: ImpactAssumptions
): ImpactMetrics {
  return bookings.reduce<ImpactMetrics>(
    (acc, b) => {
      const m = calculateBookingImpact(b.vehicleType || 'car', assumptions);
      return {
        totalBookings: acc.totalBookings + 1,
        timeSavedMin: acc.timeSavedMin + m.timeSavedMin,
        fuelSaved_L: acc.fuelSaved_L + m.fuelSaved_L,
        co2Saved_kg: acc.co2Saved_kg + m.co2Saved_kg,
        treeDays: acc.treeDays + m.treeDays,
      };
    },
    {
      totalBookings: 0,
      timeSavedMin: 0,
      fuelSaved_L: 0,
      co2Saved_kg: 0,
      treeDays: 0,
    }
  );
}

/**
 * Splits bookings into:
 * - realized: non-cancelled bookings whose start time has passed (active + completed)
 * - upcoming: non-cancelled bookings whose start time is still in the future (projected)
 * - cancelled: cancelled bookings (excluded from all totals)
 */
export function splitBookingsByTiming(
  bookings: SlotBooking[],
  now: Date = new Date()
): {
  realized: SlotBooking[];
  upcoming: SlotBooking[];
  cancelled: SlotBooking[];
} {
  const realized: SlotBooking[] = [];
  const upcoming: SlotBooking[] = [];
  const cancelled: SlotBooking[] = [];

  for (const b of bookings) {
    const status = getBookingLifecycleStatus(b, now);
    if (status === 'cancelled') {
      cancelled.push(b);
    } else if (status === 'upcoming') {
      upcoming.push(b);
    } else {
      realized.push(b);
    }
  }

  return { realized, upcoming, cancelled };
}

export function aggregateRealizedAndProjected(
  bookings: SlotBooking[],
  assumptions: ImpactAssumptions,
  now: Date = new Date()
): {
  realized: ImpactMetrics;
  projected: ImpactMetrics;
  realizedBookings: SlotBooking[];
  upcomingBookings: SlotBooking[];
} {
  const { realized, upcoming } = splitBookingsByTiming(bookings, now);
  return {
    realized: aggregateImpact(realized, assumptions),
    projected: aggregateImpact(upcoming, assumptions),
    realizedBookings: realized,
    upcomingBookings: upcoming,
  };
}
