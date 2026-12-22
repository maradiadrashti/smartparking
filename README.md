# Smart Parking – BMSIT Campus

**Less searching, less fuel, less CO₂.**

An interactive campus parking reservation and environmental impact tracking web application built with React, TypeScript, Tailwind CSS, and Recharts. It combines a photo-accurate interactive SVG lot map, real-time cross-tab synchronization, congestion-aware slot reachability checks, planned campus event closures, and transparent sustainability calculations.

---

## Features

### User Portal
- **Campus Sign In & Registration** (`/login`, `/register`):
  - Preconfigured user account: `user@example.com` / `password123`
  - Registration supports name, email, password, and vehicle number.
- **Home Overview** (`/home`):
  - Active/upcoming booking count, realized fuel & CO₂ savings (with separate projected metrics for upcoming bookings), and planned campus event alerts.
- **Interactive Map & Booking** (`/bookings`):
  - Interactive 2D SVG overlay rendered over the aerial campus lot map (`public/lot-clean.jpg`) with 50 bays across Zones A–E (`src/data/parkingSlots.json`).
  - Live free slot count and time-window conflict checking (bookings only conflict when their time ranges overlap).
  - **Smart Congestion-Aware Availability**: Prevents boxing in cars in stacked/interior rows using graph reachability (BFS) to the drive aisle.
  - **Quick Auto-Select & Off-Peak Timing Suggestions** (`src/utils/aiParkingAdvisor.ts`): One-click `Auto-select slot` toggle, `Auto-select timing`, and peak-hour off-peak timing suggestions directly below Reservation Details.
- **My Bookings** (`/my-bookings`):
  - Live lifecycle status badges (`Active`, `Upcoming`, `Completed`, `Cancelled`) evaluated against the current time, plus instant cancellation.
- **My Environmental Impact** (`/impact`):
  - Fuel saved, CO₂ avoided, tree-days equivalent, and cruising time saved derived exclusively from non-cancelled bookings whose start time has passed, plus projected metrics for upcoming bookings.
- **Profile** (`/profile`):
  - Edit name and default vehicle number.

### Admin Portal
- **Admin Sign In** (`/admin/login`):
  - Configured in `src/config/adminAuth.ts` (`admin` / `Campus@2026`).
- **Operations & Impact Dashboard** (`/admin/dashboard`):
  - Live segmented occupancy by zone, peak parking hours chart, today/week booking counts, realized & projected campus environmental KPIs, and live **Auto-held slots (congestion prevented)** summary.
- **Slot Control & Planned Events** (`/admin/slots`):
  - Inspect slot metadata (`zone`, `row`, `col`, `aisleSide`, `exitNeighbors`) and bookings for any date/time window.
  - Block/unblock slots for maintenance and force-release reservations.
  - Toggle **Congestion-aware booking: ON/OFF** (default `ON`).
  - Publish and manage **Planned Campus Events** (entire lot or specific zones, all-day or custom time window) to block parking and notify users across the app.
- **All Campus Bookings** (`/admin/bookings`):
  - Search and filter bookings by slot, user, vehicle, zone, and date, with live lifecycle status and **Force Cancel**.
- **Sustainability Report** (`/admin/report`):
  - Daily fuel & CO₂ savings trend chart (smooth area & daily bar views), Zone A–E impact breakdown chart, CSV export, and print/PDF support.

---

## Smart Congestion-Aware Slot Availability

Every slot in `src/data/parkingSlots.json` carries `zone`, `row`, `col`, `aisleSide` (`north` / `south` / `none`), and `exitNeighbors`:
- **Direct Aisle Slots** (Rows B and C) open directly onto the central drive aisle (`exitNeighbors: []`).
- **Stacked / Interior Slots** (Rows A, E, and D) list adjacent slots through which a vehicle must exit toward an aisle.
- **Graph Reachability (BFS)** (`src/utils/congestionEngine.ts`):
  - **Rule A (Auto-Hold)**: If all exit paths for a slot are occupied or blocked in the selected time window, it is automatically marked **Auto-held (amber hatched)** with the tooltip `"Held to avoid blocking neighbouring cars."`
  - **Rule B (Trap Prevention)**: Before confirming any booking, the engine simulates adding the car and rejects the booking if it would leave either the new car or any already-booked car with no free path to an aisle.
  - **Rule C (Live Recompute)**: Bookings, cancellations, admin blocks/releases, and campus events recompute auto-holds immediately across open tabs.

---

## Real-Time Synchronization

- Shared state (`slots`, `bookings`, `events`, `users`, `assumptions`, `congestionAwareEnabled`) is stored in `localStorage` (`smart_parking_campus_store_v2`) and synchronized instantly across open tabs/windows in the same browser via `BroadcastChannel` (`smart_parking_bmsit_sync_v1`) and `window` `storage` events.
- Auth sessions are stored per-tab in `sessionStorage` (`smart_parking_bmsit_session_v1`), allowing User and Admin portals to run simultaneously in separate tabs of the same browser.
- *(Note: `localStorage` + `BroadcastChannel` syncs across tabs on a single browser, not across separate physical devices.)*

---

## Project Structure

```text
smart-parking-system/
├── .github/workflows/deploy.yml
├── README.md
├── package.json
├── public/
│   ├── index.html
│   ├── lot-clean.jpg
│   └── manifest.json
└── src/
    ├── components/
    │   ├── BookSlotDashboard.tsx
    │   ├── Footer.tsx
    │   ├── Navbar.jsx
    │   └── ParkingLotSvgMap.tsx
    ├── config/
    │   ├── adminAuth.ts
    │   └── impactConfig.ts
    ├── context/
    │   └── ThemeContext.js
    ├── data/
    │   └── parkingSlots.json
    ├── pages/
    │   ├── Admin/
    │   │   ├── AdminAllBookings.tsx
    │   │   ├── AdminDashboard.tsx
    │   │   ├── AdminReport.tsx
    │   │   └── AdminSlotControl.tsx
    │   ├── Auth/
    │   │   ├── AdminLogin.jsx
    │   │   ├── Login.jsx
    │   │   └── Register.jsx
    │   └── User/
    │       ├── MyBookings.tsx
    │       ├── MyImpact.tsx
    │       ├── Profile.jsx
    │       ├── UserHome.jsx
    │       └── UserParking.jsx
    ├── services/
    │   └── campusStore.tsx
    ├── types/
    │   └── parking.ts
    ├── utils/
    │   ├── aiParkingAdvisor.ts
    │   ├── aiParkingAdvisor.test.ts
    │   ├── congestionEngine.ts
    │   └── congestionEngine.test.ts
    ├── App.js
    ├── App.test.js
    ├── index.css
    └── index.js
```

---

## Login Credentials

| Portal | Route | Username / Email | Password |
| :--- | :--- | :--- | :--- |
| **User Portal** (`testuser`) | `/login` | `user@example.com` | `password123` |
| **Admin Portal** | `/admin/login` | `admin` | `Campus@2026` |

---

## Running Locally

```bash
npm install
npm start
```

Open [http://localhost:3000](http://localhost:3000).

### Unit Tests

```bash
npx react-scripts test --watchAll=false
```

### Production Build

```bash
npm run build
```

### Deploy to GitHub Pages

```bash
npm run deploy
```

In your GitHub repository **Settings → Pages**, set **Source** to **Deploy from a branch** and select **`gh-pages`** (`/ (root)`). Live URL: [https://maradiadrashti.github.io/smartparking](https://maradiadrashti.github.io/smartparking).
