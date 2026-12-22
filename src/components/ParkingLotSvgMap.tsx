import React from 'react';
import { ParkingSlot, SlotType, SlotVisualState } from '../types/parking';

interface ParkingLotSvgMapProps {
  slots: ParkingSlot[];
  selectedSlotId: string | null;
  getSlotState: (slot: ParkingSlot) => SlotVisualState;
  onSelectSlot: (slot: ParkingSlot) => void;
  filterType: 'all' | SlotType;
  getSlotTooltip?: (slot: ParkingSlot, state: SlotVisualState) => string;
  allowClickUnavailable?: boolean;
}

const STATE_STYLES: Record<
  SlotVisualState,
  { fill: string; stroke: string; text: string }
> = {
  available: {
    fill: 'rgba(220, 252, 231, 0.90)',
    stroke: '#16a34a',
    text: '#0f172a',
  },
  booked: {
    fill: 'rgba(254, 202, 202, 0.92)',
    stroke: '#b91c1c',
    text: '#0f172a',
  },
  selected: {
    fill: 'rgba(191, 219, 254, 0.96)',
    stroke: '#2563eb',
    text: '#1e3a8a',
  },
  disabled: {
    fill: 'rgba(229, 231, 235, 0.92)',
    stroke: '#6b7280',
    text: '#1f2937',
  },
  'auto-held': {
    fill: 'url(#auto-held-hatch)',
    stroke: '#d97706',
    text: '#78350f',
  },
};

const DEFAULT_TOOLTIPS: Record<SlotVisualState, string> = {
  available: 'Available for booking',
  booked: 'Booked during this time window',
  selected: 'Selected slot',
  disabled: 'Blocked / unavailable',
  'auto-held': 'Held to avoid blocking neighbouring cars.',
};

export const ParkingLotSvgMap: React.FC<ParkingLotSvgMapProps> = ({
  slots,
  getSlotState,
  onSelectSlot,
  filterType,
  getSlotTooltip,
  allowClickUnavailable = false,
}) => {
  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-700/60 bg-white dark:bg-slate-900/70 p-2 sm:p-3 shadow-sm">
      <div className="w-full aspect-square max-w-[680px] mx-auto rounded-xl overflow-hidden bg-slate-900 border border-slate-200 dark:border-slate-700/60">
        <svg
          viewBox="0 0 1000 1000"
          className="w-full h-full block"
          role="img"
          aria-label="Top-down 2D parking lot map"
        >
          <defs>
            <filter id="slot-shadow" x="-15%" y="-15%" width="130%" height="130%">
              <feDropShadow
                dx="0"
                dy="1.5"
                stdDeviation="1.5"
                floodColor="#0f172a"
                floodOpacity="0.22"
              />
            </filter>
            <pattern
              id="auto-held-hatch"
              width="10"
              height="10"
              patternTransform="rotate(45 0 0)"
              patternUnits="userSpaceOnUse"
            >
              <rect width="10" height="10" fill="rgba(254, 243, 199, 0.94)" />
              <line
                x1="0"
                y1="0"
                x2="0"
                y2="10"
                stroke="#f59e0b"
                strokeWidth="4"
                strokeOpacity="0.7"
              />
            </pattern>
          </defs>

          {/* Exact concrete lot background with horizontal red/white lane dividers, yellow stall lines, right trees, and ENTRY arrow */}
          <image
            href={`${process.env.PUBLIC_URL}/lot-clean.jpg`}
            x="0"
            y="0"
            width="1000"
            height="1000"
            preserveAspectRatio="none"
          />

          {/* Render All Slots Directly from JSON */}
          {slots.map((slot) => {
            const state = getSlotState(slot);
            const style = STATE_STYLES[state];
            const isFilteredOut =
              filterType !== 'all' && slot.type !== filterType;
            const isBlockedClick =
              !allowClickUnavailable &&
              (state === 'disabled' || state === 'auto-held');
            const tooltip = getSlotTooltip
              ? getSlotTooltip(slot, state)
              : state === 'auto-held'
              ? DEFAULT_TOOLTIPS['auto-held']
              : `Slot ${slot.id}: ${DEFAULT_TOOLTIPS[state]}`;

            return (
              <g
                key={slot.id}
                data-slot-interactive="true"
                role="button"
                tabIndex={isBlockedClick ? -1 : 0}
                aria-label={`Slot ${slot.id} (Car, ${state})`}
                aria-disabled={isBlockedClick}
                transform={`rotate(${slot.rotation}, ${slot.x}, ${slot.y})`}
                onClick={() => {
                  if (!isBlockedClick) onSelectSlot(slot);
                }}
                onKeyDown={(e) => {
                  if (!isBlockedClick && (e.key === 'Enter' || e.key === ' ')) {
                    e.preventDefault();
                    onSelectSlot(slot);
                  }
                }}
                filter="url(#slot-shadow)"
                style={{
                  cursor:
                    state === 'disabled' || state === 'auto-held'
                      ? allowClickUnavailable
                        ? 'help'
                        : 'not-allowed'
                      : 'pointer',
                  opacity: isFilteredOut ? 0.22 : 1,
                  transition: 'opacity 150ms ease',
                }}
              >
                <title>{tooltip}</title>
                <rect
                  x={slot.x - slot.width / 2}
                  y={slot.y - slot.height / 2}
                  width={slot.width}
                  height={slot.height}
                  rx={6}
                  fill={style.fill}
                  stroke={style.stroke}
                  strokeWidth={state === 'selected' ? 3.5 : 2}
                  strokeDasharray={state === 'auto-held' ? '5 3' : undefined}
                />
                {/* Subtle inner top highlight matching the reference card style */}
                <rect
                  x={slot.x - slot.width / 2 + 4}
                  y={slot.y - slot.height / 2 + 4}
                  width={slot.width - 8}
                  height={slot.height - 8}
                  rx={4}
                  fill="none"
                  stroke="rgba(255, 255, 255, 0.55)"
                  strokeWidth={1}
                  pointerEvents="none"
                />
                <text
                  x={slot.x}
                  y={slot.y + 6}
                  textAnchor="middle"
                  fontSize={18}
                  fontWeight="700"
                  fill={style.text}
                  pointerEvents="none"
                >
                  {slot.id}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
};
