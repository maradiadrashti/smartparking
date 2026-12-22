import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import slotsData from '../data/parkingSlots.json';
import { ADMIN_CREDENTIALS } from '../config/adminAuth';
import {
  DEFAULT_IMPACT_ASSUMPTIONS,
  ImpactAssumptions,
} from '../config/impactConfig';
import {
  AuthSession,
  CampusEvent,
  CampusUser,
  CreateBookingPayload,
  ParkingSlot,
  SlotBooking,
  SlotType,
} from '../types/parking';
import {
  hasTimeOverlap,
  timeToMinutes,
  validateBookingCandidate,
} from '../utils/congestionEngine';

export { hasTimeOverlap, timeToMinutes };

const LEGACY_STORAGE_KEY = 'smart_parking_campus_store_v1';
const STORAGE_KEY = 'smart_parking_campus_store_v2';
const SESSION_STORAGE_KEY = 'smart_parking_bmsit_session_v1';
const BROADCAST_CHANNEL_NAME = 'smart_parking_bmsit_sync_v1';

export function getDateStringOffset(daysOffset = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getCurrentTimeHHMM(now: Date = new Date()): string {
  const h = String(now.getHours()).padStart(2, '0');
  const m = String(now.getMinutes()).padStart(2, '0');
  return `${h}:${m}`;
}

const DEFAULT_USERS: CampusUser[] = [
  {
    id: 'user-1',
    name: 'testuser',
    email: 'user@example.com',
    password: 'password123',
    role: 'user',
    vehicleNumber: 'KA-01-EV-2026',
    vehicleType: 'car',
  },
];

interface SharedPersistedState {
  slots: ParkingSlot[];
  bookings: SlotBooking[];
  users: CampusUser[];
  events: CampusEvent[];
  assumptions: ImpactAssumptions;
  congestionAwareEnabled: boolean;
}

function mergeSlotsWithLayout(persistedSlots?: ParkingSlot[]): ParkingSlot[] {
  const baseSlots = (slotsData as ParkingSlot[]).map((s) => ({
    ...s,
    status: 'available' as const,
  }));
  if (!persistedSlots || !Array.isArray(persistedSlots)) {
    return baseSlots;
  }
  const statusMap = new Map(
    persistedSlots.map((s) => [
      s.id,
      s.status === 'disabled' ? ('disabled' as const) : ('available' as const),
    ])
  );
  return baseSlots.map((s) => ({
    ...s,
    status: statusMap.get(s.id) || 'available',
  }));
}

function loadSharedState(): SharedPersistedState {
  try {
    localStorage.removeItem(LEGACY_STORAGE_KEY);
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SharedPersistedState>;
      if (parsed && Array.isArray(parsed.bookings)) {
        return {
          slots: mergeSlotsWithLayout(parsed.slots),
          bookings: parsed.bookings,
          users:
            parsed.users && parsed.users.length > 0
              ? parsed.users.map((u) =>
                  u.id === 'user-1' &&
                  (u.name === 'Drashti Patel' || u.name === 'userxyz')
                    ? { ...u, name: 'testuser' }
                    : u
                )
              : DEFAULT_USERS,
          events: Array.isArray(parsed.events) ? parsed.events : [],
          assumptions: parsed.assumptions || DEFAULT_IMPACT_ASSUMPTIONS,
          congestionAwareEnabled:
            typeof parsed.congestionAwareEnabled === 'boolean'
              ? parsed.congestionAwareEnabled
              : true,
        };
      }
    }
  } catch {
    // Fallback to clean empty state
  }
  return {
    slots: mergeSlotsWithLayout(),
    bookings: [],
    users: DEFAULT_USERS,
    events: [],
    assumptions: DEFAULT_IMPACT_ASSUMPTIONS,
    congestionAwareEnabled: true,
  };
}

function loadTabSession(): AuthSession | null {
  try {
    const raw = sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (raw) {
      return JSON.parse(raw) as AuthSession;
    }
  } catch {
    // Ignore sessionStorage errors
  }
  return null;
}

function saveTabSession(session: AuthSession | null) {
  try {
    if (session) {
      sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
    } else {
      sessionStorage.removeItem(SESSION_STORAGE_KEY);
    }
  } catch {
    // Ignore sessionStorage errors
  }
}

export interface CreateEventPayload {
  title: string;
  description: string;
  date: string;
  startTime: string;
  endTime: string;
  scope: 'all' | 'zones';
  zones: string[];
}

interface CampusStoreValue {
  slots: ParkingSlot[];
  bookings: SlotBooking[];
  users: CampusUser[];
  events: CampusEvent[];
  assumptions: ImpactAssumptions;
  congestionAwareEnabled: boolean;
  now: Date;
  session: AuthSession | null;
  currentUser: CampusUser | null;
  isUser: boolean;
  isAdmin: boolean;
  realtimeMode: string;
  loginUser: (email: string, password: string) => CampusUser;
  registerUser: (input: {
    name: string;
    email: string;
    password: string;
    vehicleNumber: string;
    vehicleType: SlotType;
  }) => CampusUser;
  loginAdmin: (username: string, password: string) => void;
  logout: () => void;
  updateUserProfile: (patch: {
    name: string;
    vehicleNumber: string;
    vehicleType: SlotType;
  }) => void;
  createBooking: (payload: CreateBookingPayload) => SlotBooking;
  cancelBooking: (bookingId: string) => void;
  toggleSlotBlock: (slotId: string) => void;
  forceReleaseSlot: (slotId: string, date?: string) => void;
  updateAssumptions: (next: ImpactAssumptions) => void;
  setCongestionAwareEnabled: (enabled: boolean) => void;
  addEvent: (payload: CreateEventPayload) => CampusEvent;
  deleteEvent: (eventId: string) => void;
}

const CampusStoreContext = createContext<CampusStoreValue | null>(null);

export const CampusStoreProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [shared, setShared] = useState<SharedPersistedState>(() =>
    loadSharedState()
  );
  const [session, setSession] = useState<AuthSession | null>(() =>
    loadTabSession()
  );
  const [now, setNow] = useState<Date>(() => new Date());

  const channelRef = useRef<BroadcastChannel | null>(null);

  // Live clock tick (every 10 seconds) so time-based booking statuses & occupancy update automatically
  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(new Date());
    }, 10000);
    return () => window.clearInterval(timer);
  }, []);

  // Persist initial clean state if not present yet
  useEffect(() => {
    try {
      if (!localStorage.getItem(STORAGE_KEY)) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(shared));
      }
    } catch {
      // Ignore storage quota errors
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Subscribe to cross-tab real-time updates via BroadcastChannel + storage event
  useEffect(() => {
    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      channel = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
      channelRef.current = channel;
      channel.onmessage = (event) => {
        if (event?.data?.type === 'STATE_SYNC' && event.data.state) {
          const incoming = event.data.state as SharedPersistedState;
          setShared({
            ...incoming,
            slots: mergeSlotsWithLayout(incoming.slots),
          });
        }
      };
    }

    const handleStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue) as SharedPersistedState;
          setShared({
            ...parsed,
            slots: mergeSlotsWithLayout(parsed.slots),
          });
        } catch {
          // Ignore malformed external payload
        }
      }
    };

    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener('storage', handleStorage);
      if (channel) {
        channel.close();
        channelRef.current = null;
      }
    };
  }, []);

  const commitShared = useCallback(
    (updater: (prev: SharedPersistedState) => SharedPersistedState) => {
      setShared((prev) => {
        const next = updater(prev);
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        } catch {
          // Ignore storage quota errors
        }
        try {
          channelRef.current?.postMessage({ type: 'STATE_SYNC', state: next });
        } catch {
          // Ignore BroadcastChannel errors
        }
        return next;
      });
    },
    []
  );

  const currentUser =
    session?.role === 'user'
      ? shared.users.find((u) => u.id === session.userId) || null
      : null;

  const isUser = session?.role === 'user' && !!currentUser;
  const isAdmin = session?.role === 'admin';

  const loginUser = (email: string, password: string): CampusUser => {
    const normalized = email.trim().toLowerCase();
    const found = shared.users.find(
      (u) => u.email.toLowerCase() === normalized && u.password === password
    );
    if (!found) {
      throw new Error('Invalid email or password.');
    }
    const nextSession: AuthSession = { role: 'user', userId: found.id };
    saveTabSession(nextSession);
    setSession(nextSession);
    return found;
  };

  const registerUser = (input: {
    name: string;
    email: string;
    password: string;
    vehicleNumber: string;
    vehicleType: SlotType;
  }): CampusUser => {
    const normalized = input.email.trim().toLowerCase();
    if (shared.users.some((u) => u.email.toLowerCase() === normalized)) {
      throw new Error('An account with this email already exists.');
    }
    const newUser: CampusUser = {
      id: `user-${Date.now()}`,
      name: input.name.trim(),
      email: normalized,
      password: input.password,
      role: 'user',
      vehicleNumber: input.vehicleNumber.trim().toUpperCase(),
      vehicleType: input.vehicleType,
    };
    commitShared((prev) => ({
      ...prev,
      users: [...prev.users, newUser],
    }));
    const nextSession: AuthSession = { role: 'user', userId: newUser.id };
    saveTabSession(nextSession);
    setSession(nextSession);
    return newUser;
  };

  const loginAdmin = (username: string, password: string) => {
    if (
      username.trim() !== ADMIN_CREDENTIALS.username ||
      password !== ADMIN_CREDENTIALS.password
    ) {
      throw new Error('Invalid admin credentials.');
    }
    const nextSession: AuthSession = {
      role: 'admin',
      adminUsername: ADMIN_CREDENTIALS.username,
    };
    saveTabSession(nextSession);
    setSession(nextSession);
  };

  const logout = () => {
    saveTabSession(null);
    setSession(null);
  };

  const updateUserProfile = (patch: {
    name: string;
    vehicleNumber: string;
    vehicleType: SlotType;
  }) => {
    if (!currentUser) return;
    commitShared((prev) => ({
      ...prev,
      users: prev.users.map((u) =>
        u.id === currentUser.id
          ? {
              ...u,
              name: patch.name.trim(),
              vehicleNumber: patch.vehicleNumber.trim().toUpperCase(),
              vehicleType: patch.vehicleType,
            }
          : u
      ),
    }));
  };

  const createBooking = (payload: CreateBookingPayload): SlotBooking => {
    if (!currentUser) {
      throw new Error('Only signed-in campus users can book a slot.');
    }

    validateBookingCandidate({
      slotId: payload.slotId,
      date: payload.date,
      startTime: payload.startTime,
      endTime: payload.endTime,
      slots: shared.slots,
      bookings: shared.bookings,
      events: shared.events,
      congestionAwareEnabled: shared.congestionAwareEnabled,
    });

    const booking: SlotBooking = {
      id: `bk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      slotId: payload.slotId,
      userId: currentUser.id,
      userName: currentUser.name,
      userEmail: currentUser.email,
      vehicleType: payload.vehicleType || currentUser.vehicleType,
      vehicleNumber: (payload.vehicleNumber || currentUser.vehicleNumber)
        .trim()
        .toUpperCase(),
      date: payload.date,
      startTime: payload.startTime,
      endTime: payload.endTime,
      createdAt: new Date().toISOString(),
      cancelled: false,
    };

    commitShared((prev) => ({
      ...prev,
      bookings: [booking, ...prev.bookings],
    }));

    return booking;
  };

  const cancelBooking = (bookingId: string) => {
    const nowIso = new Date().toISOString();
    commitShared((prev) => ({
      ...prev,
      bookings: prev.bookings.map((b) =>
        b.id === bookingId ? { ...b, cancelled: true, cancelledAt: nowIso } : b
      ),
    }));
  };

  const toggleSlotBlock = (slotId: string) => {
    commitShared((prev) => ({
      ...prev,
      slots: prev.slots.map((s) =>
        s.id === slotId
          ? { ...s, status: s.status === 'disabled' ? 'available' : 'disabled' }
          : s
      ),
    }));
  };

  const forceReleaseSlot = (slotId: string, date?: string) => {
    const targetDate = date || getDateStringOffset(0);
    const nowIso = new Date().toISOString();
    commitShared((prev) => ({
      ...prev,
      slots: prev.slots.map((s) =>
        s.id === slotId ? { ...s, status: 'available' } : s
      ),
      bookings: prev.bookings.map((b) =>
        !b.cancelled && b.slotId === slotId && b.date === targetDate
          ? { ...b, cancelled: true, cancelledAt: nowIso }
          : b
      ),
    }));
  };

  const updateAssumptions = (next: ImpactAssumptions) => {
    commitShared((prev) => ({
      ...prev,
      assumptions: next,
    }));
  };

  const setCongestionAwareEnabled = (enabled: boolean) => {
    commitShared((prev) => ({
      ...prev,
      congestionAwareEnabled: enabled,
    }));
  };

  const addEvent = (payload: CreateEventPayload): CampusEvent => {
    if (!payload.title.trim()) {
      throw new Error('Please enter an event title.');
    }
    if (!payload.date) {
      throw new Error('Please select an event date.');
    }
    if (
      !payload.startTime ||
      !payload.endTime ||
      timeToMinutes(payload.startTime) >= timeToMinutes(payload.endTime)
    ) {
      throw new Error('Event end time must be after start time.');
    }
    if (payload.scope === 'zones' && payload.zones.length === 0) {
      throw new Error('Please select at least one zone or choose Entire Lot.');
    }

    const ev: CampusEvent = {
      id: `ev-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: payload.title.trim(),
      description: payload.description.trim(),
      date: payload.date,
      startTime: payload.startTime,
      endTime: payload.endTime,
      scope: payload.scope,
      zones: payload.scope === 'all' ? [] : payload.zones,
      createdAt: new Date().toISOString(),
    };

    commitShared((prev) => ({
      ...prev,
      events: [ev, ...prev.events],
    }));

    return ev;
  };

  const deleteEvent = (eventId: string) => {
    commitShared((prev) => ({
      ...prev,
      events: prev.events.filter((e) => e.id !== eventId),
    }));
  };

  return (
    <CampusStoreContext.Provider
      value={{
        slots: shared.slots,
        bookings: shared.bookings,
        users: shared.users,
        events: shared.events,
        assumptions: shared.assumptions,
        congestionAwareEnabled: shared.congestionAwareEnabled,
        now,
        session,
        currentUser,
        isUser,
        isAdmin,
        realtimeMode: 'localStorage + BroadcastChannel + storage events',
        loginUser,
        registerUser,
        loginAdmin,
        logout,
        updateUserProfile,
        createBooking,
        cancelBooking,
        toggleSlotBlock,
        forceReleaseSlot,
        updateAssumptions,
        setCongestionAwareEnabled,
        addEvent,
        deleteEvent,
      }}
    >
      {children}
    </CampusStoreContext.Provider>
  );
};

export function useCampusStore(): CampusStoreValue {
  const ctx = useContext(CampusStoreContext);
  if (!ctx) {
    throw new Error('useCampusStore must be used inside CampusStoreProvider');
  }
  return ctx;
}
