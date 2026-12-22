import { CampusEvent, ParkingSlot, SlotBooking } from '../types/parking';
import {
  computeWindowCongestion,
  hasFreeExitPath,
  hasTimeOverlap,
  timeToMinutes,
} from './congestionEngine';

export type AdvisorPreference = 'balanced' | 'quick-exit' | 'eco-quiet';

export interface SlotRecommendation {
  slot: ParkingSlot;
  score: number; // 0 - 100
  headline: string;
  reasons: string[];
  isDirectAisle: boolean;
  zoneFreeCount: number;
  downstreamHoldsCaused: number;
}

export interface HourlyLoadPoint {
  hour: number;
  label: string; // e.g. "09:00"
  liveBookedCount: number;
  historicalBookingCount: number;
  eventBlockedCount: number;
  loadScore: number; // 0 - 100
  level: 'off-peak' | 'moderate' | 'peak' | 'closed';
}

export interface TimingSuggestion {
  id: string;
  label: string; // e.g. "Best Off-Peak Window"
  startTime: string;
  endTime: string;
  freeSlots: number;
  totalActiveSlots: number;
  autoHeldSlots: number;
  predictedLoadPct: number; // 0 - 100
  crowdLevel: 'off-peak' | 'moderate' | 'peak';
  reason: string;
  score: number;
}

export interface AiAdvisorReport {
  bestSlot: SlotRecommendation | null;
  alternatives: SlotRecommendation[];
  hourlyProfile: HourlyLoadPoint[];
  timingSuggestions: TimingSuggestion[];
  currentWindowLoadPct: number;
  currentWindowLevel: 'off-peak' | 'moderate' | 'peak' | 'closed';
  peakHoursSummary: string;
}

export interface ComputeAiAdvisorInput {
  slots: ParkingSlot[];
  bookings: SlotBooking[];
  events: CampusEvent[];
  date: string;
  startTime: string;
  endTime: string;
  congestionAwareEnabled: boolean;
  preference?: AdvisorPreference;
  userId?: string;
  now?: Date;
}

// Baseline BMSIT campus hourly demand curve (0..1 scale) from 07:00 to 21:00
const CAMPUS_BASELINE_DEMAND: Record<number, number> = {
  7: 0.18,
  8: 0.52,
  9: 0.82,
  10: 0.88,
  11: 0.72,
  12: 0.68,
  13: 0.76,
  14: 0.65,
  15: 0.54,
  16: 0.48,
  17: 0.42,
  18: 0.28,
  19: 0.18,
  20: 0.12,
  21: 0.08,
};

function formatHour(h: number): string {
  return `${String(h).padStart(2, '0')}:00`;
}

function minutesToHHMM(totalMin: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, totalMin));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function getTodayString(now: Date): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Builds an hourly campus traffic & peak-hour forecast for `date`
 * blending historical bookings, same-day reservations, campus baseline, and events.
 */
export function buildHourlyLoadProfile(
  slots: ParkingSlot[],
  bookings: SlotBooking[],
  events: CampusEvent[],
  date: string
): HourlyLoadPoint[] {
  const activeBookings = bookings.filter((b) => !b.cancelled);
  const sameDayBookings = activeBookings.filter((b) => b.date === date);
  const totalSlots = Math.max(1, slots.filter((s) => s.status !== 'disabled').length);

  // Max historical bookings seen in any hour to normalize historical pattern
  const historicalCounts: Record<number, number> = {};
  let maxHist = 1;
  for (let h = 7; h <= 20; h++) {
    const wStart = formatHour(h);
    const wEnd = formatHour(h + 1);
    const count = activeBookings.filter((b) =>
      hasTimeOverlap(b.startTime, b.endTime, wStart, wEnd)
    ).length;
    historicalCounts[h] = count;
    if (count > maxHist) maxHist = count;
  }

  const points: HourlyLoadPoint[] = [];
  for (let h = 7; h <= 20; h++) {
    const wStart = formatHour(h);
    const wEnd = formatHour(h + 1);

    const liveBookedCount = sameDayBookings.filter((b) =>
      hasTimeOverlap(b.startTime, b.endTime, wStart, wEnd)
    ).length;

    const overlappingEvents = events.filter(
      (ev) => ev.date === date && hasTimeOverlap(ev.startTime, ev.endTime, wStart, wEnd)
    );

    const eventBlockedCount = slots.filter((s) => {
      if (s.status === 'disabled') return false;
      return overlappingEvents.some(
        (ev) => ev.scope === 'all' || (ev.scope === 'zones' && ev.zones.includes(s.zone))
      );
    }).length;

    const liveRatio = Math.min(1, liveBookedCount / totalSlots);
    const histRatio = activeBookings.length > 0 ? historicalCounts[h] / maxHist : 0;
    const baseRatio = CAMPUS_BASELINE_DEMAND[h] ?? 0.3;
    const eventRatio = eventBlockedCount / totalSlots;

    // Blend live same-day occupancy, historical peak pattern, and campus baseline
    const histWeight = Math.min(0.25, activeBookings.length * 0.025);
    const liveWeight = sameDayBookings.length > 0 ? 0.2 : 0;
    const baseWeight = 1 - histWeight - liveWeight;
    const blended = Math.min(
      1,
      Math.max(
        liveRatio + eventRatio,
        baseRatio * baseWeight +
          histRatio * histWeight +
          liveRatio * liveWeight +
          eventRatio * 0.65
      )
    );
    const loadScore = Math.round(blended * 100);

    let level: HourlyLoadPoint['level'] = 'off-peak';
    if (eventBlockedCount >= totalSlots) {
      level = 'closed';
    } else if (loadScore >= 68) {
      level = 'peak';
    } else if (loadScore >= 42) {
      level = 'moderate';
    }

    points.push({
      hour: h,
      label: wStart,
      liveBookedCount,
      historicalBookingCount: historicalCounts[h],
      eventBlockedCount,
      loadScore,
      level,
    });
  }

  return points;
}

/**
 * Ranks all available slots in the selected window and returns top recommendations.
 */
export function recommendSlots({
  slots,
  bookings,
  events,
  date,
  startTime,
  endTime,
  congestionAwareEnabled,
  preference = 'balanced',
  userId,
}: ComputeAiAdvisorInput): {
  bestSlot: SlotRecommendation | null;
  alternatives: SlotRecommendation[];
} {
  const congestion = computeWindowCongestion({
    slots,
    bookings,
    events,
    date,
    startTime,
    endTime,
    congestionAwareEnabled,
  });

  const unavailableIds = new Set<string>();
  congestion.adminBlockedSlotIds.forEach((id) => unavailableIds.add(id));
  congestion.eventBlockedSlotIds.forEach((id) => unavailableIds.add(id));
  congestion.bookedSlotIds.forEach((id) => unavailableIds.add(id));
  congestion.holdsBySlotId.forEach((_, id) => unavailableIds.add(id));

  const bookableSlots = slots.filter((s) => !unavailableIds.has(s.id));
  if (bookableSlots.length === 0) {
    return { bestSlot: null, alternatives: [] };
  }

  const slotById = new Map<string, ParkingSlot>();
  slots.forEach((s) => slotById.set(s.id, s));

  // Count free bays per zone
  const zoneFreeCounts = new Map<string, number>();
  const zoneTotalCounts = new Map<string, number>();
  for (const s of slots) {
    zoneTotalCounts.set(s.zone, (zoneTotalCounts.get(s.zone) || 0) + 1);
    if (!unavailableIds.has(s.id)) {
      zoneFreeCounts.set(s.zone, (zoneFreeCounts.get(s.zone) || 0) + 1);
    }
  }

  // Determine user's preferred zone from past non-cancelled bookings
  const userZoneFreq = new Map<string, number>();
  if (userId) {
    for (const b of bookings) {
      if (!b.cancelled && b.userId === userId) {
        const s = slotById.get(b.slotId);
        if (s) {
          userZoneFreq.set(s.zone, (userZoneFreq.get(s.zone) || 0) + 1);
        }
      }
    }
  }

  const baseOccupied = new Set<string>();
  congestion.adminBlockedSlotIds.forEach((id) => baseOccupied.add(id));
  congestion.eventBlockedSlotIds.forEach((id) => baseOccupied.add(id));
  congestion.bookedSlotIds.forEach((id) => baseOccupied.add(id));

  const scored: SlotRecommendation[] = bookableSlots.map((slot) => {
    const isDirectAisle = slot.aisleSide !== 'none';
    const zoneFreeCount = zoneFreeCounts.get(slot.zone) || 0;
    const zoneTotal = Math.max(1, zoneTotalCounts.get(slot.zone) || 1);
    const zoneFreeRatio = zoneFreeCount / zoneTotal;

    // 1) Exit ease score
    let exitScore = 0;
    if (isDirectAisle) {
      exitScore = preference === 'quick-exit' ? 40 : 30;
    } else if (slot.zone === 'A' || slot.zone === 'E') {
      exitScore = preference === 'eco-quiet' ? 24 : 18;
    } else {
      // Row D (2 hops to aisle)
      exitScore = preference === 'eco-quiet' ? 16 : 8;
    }

    // 2) Downstream congestion resilience (how many free neighbors would become trapped)
    let downstreamHoldsCaused = 0;
    if (congestionAwareEnabled) {
      const simulated = new Set<string>(Array.from(baseOccupied));
      simulated.add(slot.id);
      for (const nId of slot.exitNeighbors) {
        if (!unavailableIds.has(nId) && !hasFreeExitPath(nId, slotById, simulated)) {
          downstreamHoldsCaused += 1;
        }
      }
    }
    const resilienceScore = Math.max(0, 24 - downstreamHoldsCaused * 10);

    // 3) Zone breathing room (less crowding & lower search friction)
    const zoneRoomScore = Math.round(
      zoneFreeRatio * (preference === 'eco-quiet' ? 28 : 22)
    );

    // 4) Central / easy-entry drive aisle proximity (x near 250..650, y near aisle ~440)
    const distFromCenterX = Math.abs(slot.x - 450) / 450; // 0..1
    const distFromAisleY = Math.abs(slot.y - 443) / 465; // 0..1
    const proximityScore = Math.round(
      (1 - (distFromCenterX * 0.45 + distFromAisleY * 0.55)) * 18
    );

    // 5) Neighbor openness (at least 1 adjacent bay open makes parking easier)
    const freeNeighbors = slot.exitNeighbors.filter(
      (nId) => !unavailableIds.has(nId)
    ).length;
    const neighborScore = freeNeighbors > 0 ? Math.min(6, freeNeighbors * 2) : isDirectAisle ? 6 : 0;

    // 6) Gentle user affinity bonus
    const affinityCount = userZoneFreq.get(slot.zone) || 0;
    const affinityBonus = affinityCount > 0 ? Math.min(4, affinityCount * 2) : 0;

    const rawScore =
      exitScore +
      resilienceScore +
      zoneRoomScore +
      proximityScore +
      neighborScore +
      affinityBonus;
    const score = Math.max(1, Math.min(99, Math.round(rawScore)));

    const reasons: string[] = [];
    if (isDirectAisle) {
      reasons.push(`Direct ${slot.aisleSide} drive-aisle access (fastest entry & exit)`);
    } else if (slot.zone === 'A' || slot.zone === 'E') {
      reasons.push(`1-bay interior row with ${freeNeighbors} open exit neighbor(s)`);
    } else {
      reasons.push(`Quiet Zone D bay with ${zoneFreeCount} open slots nearby`);
    }

    reasons.push(
      `Zone ${slot.zone} has ${zoneFreeCount}/${zoneTotal} bays free in this window`
    );

    if (downstreamHoldsCaused === 0) {
      reasons.push('Zero congestion ripple — keeps all neighboring exits clear');
    }

    if (affinityCount > 0) {
      reasons.push(`Matches your preferred Zone ${slot.zone} history`);
    }

    const headline = isDirectAisle
      ? 'Direct Aisle • Optimal Flow'
      : zoneFreeRatio >= 0.7
      ? 'Low-Crowd Bay • Easy Access'
      : 'Clear Exit Path';

    return {
      slot,
      score,
      headline,
      reasons,
      isDirectAisle,
      zoneFreeCount,
      downstreamHoldsCaused,
    };
  });

  scored.sort((a, b) => b.score - a.score || a.slot.id.localeCompare(b.slot.id));

  return {
    bestSlot: scored[0] || null,
    alternatives: scored.slice(1, 4),
  };
}

/**
 * Generates AI-suggested time windows on `date` based on peak hours, live bookings, and events.
 */
export function suggestOptimalTimings({
  slots,
  bookings,
  events,
  date,
  startTime,
  endTime,
  congestionAwareEnabled,
  now = new Date(),
}: ComputeAiAdvisorInput): TimingSuggestion[] {
  const sMin = timeToMinutes(startTime);
  const eMin = timeToMinutes(endTime);
  const durationMin =
    Number.isFinite(sMin) && Number.isFinite(eMin) && eMin > sMin
      ? Math.min(8 * 60, Math.max(60, eMin - sMin))
      : 120;

  const totalActiveSlots = Math.max(
    1,
    slots.filter((s) => s.status !== 'disabled').length
  );
  const hourlyProfile = buildHourlyLoadProfile(slots, bookings, events, date);
  const loadByHour = new Map<number, HourlyLoadPoint>();
  hourlyProfile.forEach((p) => loadByHour.set(p.hour, p));

  const todayStr = getTodayString(now);
  const isToday = date === todayStr;
  const nowMin = now.getHours() * 60 + now.getMinutes();

  interface CandidateWindow {
    startMin: number;
    endMin: number;
    startTime: string;
    endTime: string;
    freeSlots: number;
    autoHeldSlots: number;
    predictedLoadPct: number;
    crowdLevel: 'off-peak' | 'moderate' | 'peak';
    score: number;
  }

  const candidates: CandidateWindow[] = [];

  // Scan every hour from 07:00 to 20:00
  for (let startH = 7; startH <= 20; startH++) {
    const candStartMin = startH * 60;
    const candEndMin = candStartMin + durationMin;
    if (candEndMin > 23 * 60 + 30) continue;

    // Skip windows whose start time already passed today (allow 15-min grace)
    if (isToday && candStartMin + 15 < nowMin) continue;

    const candStartStr = minutesToHHMM(candStartMin);
    const candEndStr = minutesToHHMM(candEndMin);

    const congestion = computeWindowCongestion({
      slots,
      bookings,
      events,
      date,
      startTime: candStartStr,
      endTime: candEndStr,
      congestionAwareEnabled,
    });

    let freeSlots = 0;
    for (const s of slots) {
      if (s.status === 'disabled') continue;
      if (
        !congestion.eventBlockedSlotIds.has(s.id) &&
        !congestion.bookedSlotIds.has(s.id) &&
        !congestion.holdsBySlotId.has(s.id)
      ) {
        freeSlots += 1;
      }
    }

    if (freeSlots === 0) continue;

    // Average hourly peak-hour load across covered hours
    const endH = Math.min(20, Math.floor((candEndMin - 1) / 60));
    let sumLoad = 0;
    let countHours = 0;
    for (let h = startH; h <= endH; h++) {
      const pt = loadByHour.get(h);
      sumLoad += pt ? pt.loadScore : 35;
      countHours += 1;
    }
    const avgPeakLoad = countHours > 0 ? sumLoad / countHours : 35;
    const liveUsedRatio = ((totalActiveSlots - freeSlots) / totalActiveSlots) * 100;
    const predictedLoadPct = Math.round(
      Math.min(100, Math.max(liveUsedRatio, avgPeakLoad * 0.7 + liveUsedRatio * 0.3))
    );

    const crowdLevel: CandidateWindow['crowdLevel'] =
      predictedLoadPct >= 68
        ? 'peak'
        : predictedLoadPct >= 42
        ? 'moderate'
        : 'off-peak';

    const freeRatio = (freeSlots / totalActiveSlots) * 100;
    const timePenalty = Number.isFinite(sMin)
      ? (Math.abs(candStartMin - sMin) / 60) * 2.5
      : 0;
    const score =
      freeRatio * 0.65 +
      (100 - predictedLoadPct) * 0.55 -
      congestion.holdsBySlotId.size * 1.5 -
      timePenalty;

    candidates.push({
      startMin: candStartMin,
      endMin: candEndMin,
      startTime: candStartStr,
      endTime: candEndStr,
      freeSlots,
      autoHeldSlots: congestion.holdsBySlotId.size,
      predictedLoadPct,
      crowdLevel,
      score,
    });
  }

  if (candidates.length === 0) {
    return [];
  }

  const picked: TimingSuggestion[] = [];
  const usedTimes = new Set<string>();

  const addSuggestion = (
    c: CandidateWindow,
    id: string,
    label: string,
    reason: string
  ) => {
    const key = `${c.startTime}-${c.endTime}`;
    if (usedTimes.has(key)) return;
    usedTimes.add(key);
    picked.push({
      id,
      label,
      startTime: c.startTime,
      endTime: c.endTime,
      freeSlots: c.freeSlots,
      totalActiveSlots,
      autoHeldSlots: c.autoHeldSlots,
      predictedLoadPct: c.predictedLoadPct,
      crowdLevel: c.crowdLevel,
      reason,
      score: Math.round(c.score),
    });
  };

  // 1. Best overall off-peak / highest-score window
  const sortedByScore = [...candidates].sort((a, b) => b.score - a.score);
  const bestOverall = sortedByScore[0];
  addSuggestion(
    bestOverall,
    'best-off-peak',
    bestOverall.crowdLevel === 'off-peak'
      ? 'Best Off-Peak Window'
      : 'Top Available Window',
    `${bestOverall.freeSlots}/${totalActiveSlots} bays free with ${bestOverall.predictedLoadPct}% predicted lot demand — minimal cruising delay.`
  );

  // 2. Lowest congestion window closest to the user's selected startTime
  if (Number.isFinite(sMin)) {
    const nearby = [...candidates]
      .filter((c) => Math.abs(c.startMin - sMin) <= 180)
      .sort((a, b) => a.predictedLoadPct - b.predictedLoadPct || b.freeSlots - a.freeSlots);
    if (nearby[0]) {
      addSuggestion(
        nearby[0],
        'closest-quiet',
        'Closest Low-Traffic Window',
        `Near your chosen time with ${nearby[0].freeSlots} free bays and ${nearby[0].predictedLoadPct}% demand.`
      );
    }
  }

  // 3. Quietest / afternoon-or-early alternative
  const quietest = [...candidates].sort(
    (a, b) => a.predictedLoadPct - b.predictedLoadPct || b.freeSlots - a.freeSlots
  );
  for (const c of quietest) {
    if (picked.length >= 3) break;
    addSuggestion(
      c,
      `quiet-${c.startTime}`,
      c.startMin < 12 * 60 ? 'Quiet Morning Window' : 'Quiet Afternoon Window',
      `Avoids campus rush hours (${c.predictedLoadPct}% load, ${c.freeSlots} bays open).`
    );
  }

  // Fallback fill up to 3 if needed
  for (const c of sortedByScore) {
    if (picked.length >= 3) break;
    addSuggestion(
      c,
      `alt-${c.startTime}`,
      'Recommended Alternative',
      `${c.freeSlots}/${totalActiveSlots} bays open • ${c.predictedLoadPct}% predicted demand.`
    );
  }

  return picked;
}

/**
 * Full AI Advisor report combining slot recommendations, peak-hour load profile, and timing suggestions.
 */
export function generateAiParkingAdvice(
  input: ComputeAiAdvisorInput
): AiAdvisorReport {
  const { bestSlot, alternatives } = recommendSlots(input);
  const hourlyProfile = buildHourlyLoadProfile(
    input.slots,
    input.bookings,
    input.events,
    input.date
  );
  const timingSuggestions = suggestOptimalTimings(input);

  const sMin = timeToMinutes(input.startTime);
  const eMin = timeToMinutes(input.endTime);
  const validRange = Number.isFinite(sMin) && Number.isFinite(eMin) && eMin > sMin;

  let currentWindowLoadPct = 35;
  let currentWindowLevel: AiAdvisorReport['currentWindowLevel'] = 'off-peak';

  if (validRange) {
    const startH = Math.max(7, Math.min(20, Math.floor(sMin / 60)));
    const endH = Math.max(startH, Math.min(20, Math.floor((eMin - 1) / 60)));
    const covered = hourlyProfile.filter((p) => p.hour >= startH && p.hour <= endH);
    if (covered.length > 0) {
      currentWindowLoadPct = Math.round(
        covered.reduce((acc, p) => acc + p.loadScore, 0) / covered.length
      );
      if (covered.some((p) => p.level === 'closed')) {
        currentWindowLevel = 'closed';
      } else if (currentWindowLoadPct >= 68) {
        currentWindowLevel = 'peak';
      } else if (currentWindowLoadPct >= 42) {
        currentWindowLevel = 'moderate';
      } else {
        currentWindowLevel = 'off-peak';
      }
    }
  }

  const peakHours = hourlyProfile.filter((p) => p.level === 'peak');
  const peakHoursSummary =
    peakHours.length > 0
      ? `Peak hours on ${input.date}: ${peakHours[0].label}–${formatHour(
          peakHours[peakHours.length - 1].hour + 1
        )}`
      : `Light campus traffic expected throughout ${input.date}`;

  return {
    bestSlot,
    alternatives,
    hourlyProfile,
    timingSuggestions,
    currentWindowLoadPct,
    currentWindowLevel,
    peakHoursSummary,
  };
}
