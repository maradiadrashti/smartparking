export type SlotType = 'car' | 'bike';

export type SlotBaseStatus = 'available' | 'booked' | 'disabled';

export type SlotVisualState =
  | 'available'
  | 'booked'
  | 'selected'
  | 'disabled'
  | 'auto-held';

export type AisleSide = 'north' | 'south' | 'east' | 'west' | 'none';

export type BookingLifecycleStatus =
  | 'upcoming'
  | 'active'
  | 'completed'
  | 'cancelled';

export interface ParkingSlot {
  id: string;
  type: SlotType;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  status: SlotBaseStatus;
  zone: string;
  row: number;
  col: number;
  aisleSide: AisleSide;
  exitNeighbors: string[];
}

export interface SlotBooking {
  id: string;
  slotId: string;
  userId: string;
  userName: string;
  userEmail: string;
  vehicleType: SlotType;
  vehicleNumber: string;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  createdAt: string;
  cancelled?: boolean;
  cancelledAt?: string;
}

export interface CreateBookingPayload {
  slotId: string;
  date: string;
  startTime: string;
  endTime: string;
  vehicleNumber: string;
  vehicleType?: SlotType;
}

export interface CampusEvent {
  id: string;
  title: string;
  description: string;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  scope: 'all' | 'zones';
  zones: string[];
  createdAt: string;
}

export interface CampusUser {
  id: string;
  name: string;
  email: string;
  password: string;
  role: 'user';
  vehicleNumber: string;
  vehicleType: SlotType;
}

export interface AuthSession {
  role: 'user' | 'admin';
  userId?: string;
  adminUsername?: string;
}
