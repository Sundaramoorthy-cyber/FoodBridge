# FoodBridge

FoodBridge is a full-stack food waste redistribution and organic waste-to-bioenergy platform built with **Node.js**, **Express**, **SQLite (`better-sqlite3`)**, **HTML5/CSS3/Vanilla JS**, **Leaflet + OpenStreetMap**, and **Chart.js**.

## Quick Start

1. Navigate to the project folder and install dependencies:
   ```bash
   cd foodbridge
   npm install
   ```
2. Copy `.env.example` to `.env` (optional; safe defaults are provided for development):
   ```bash
   cp .env.example .env
   ```
3. Start the server (automatically creates the SQLite database at `DATABASE_PATH` and runs versioned SQL migrations):
   ```bash
   npm run dev
   ```
   Open `http://localhost:3000`.

## Database Migrations & Demo Seed

- **Migrations**: SQL files in `server/migrations/` run automatically on server startup inside a transaction, with `PRAGMA foreign_keys = ON` and `PRAGMA journal_mode = WAL`.
- **Demo Data (Optional)**: Run the standalone seed script to populate sample records (every seeded row has `is_demo = 1` and displays a **Demo data** badge in the UI):
  ```bash
  npm run seed
  ```

## Test Accounts (Created by `npm run seed`)

All demo accounts share the password **`DemoPass123!`**:

| Role | Email | Password |
| :--- | :--- | :--- |
| Administrator | `admin@foodbridge.demo` | `DemoPass123!` |
| Hotel / Restaurant Owner | `hotel@foodbridge.demo` | `DemoPass123!` |
| NGO Representative | `ngo@foodbridge.demo` | `DemoPass123!` |
| Volunteer | `volunteer@foodbridge.demo` | `DemoPass123!` |
| Municipal Authority | `municipal@foodbridge.demo` | `DemoPass123!` |
| Bio-Reactor Facility Manager | `bioreactor@foodbridge.demo` | `DemoPass123!` |

## Scarcity Priority Score Formula

Area scarcity is aggregated in SQL per `(area, district, city)`:

- `shortage_kg = MAX(0, demand_kg - supply_kg)` (where `supply_kg` is summed from completed NGO distributions in that area/city)
- `unmet_ratio = shortage_kg / demand_kg` (0 if `demand_kg = 0`)
- **Priority Score**:
  $$\text{Priority Score} = (\text{shortage\_kg} \times 0.5) + (\text{people\_needing\_food} \times 0.3) + (\text{unmet\_ratio} \times 100 \times 0.2)$$
- Thresholds are stored in the `settings` table (configurable by Admin):
  - `priority_score >= 100` &rarr; **High** (Red marker)
  - `priority_score >= 40` &rarr; **Medium** (Orange marker)
  - `priority_score < 40` &rarr; **Sufficient** (Green marker)

## Environmental Impact Assumptions

Biogas (`m³`) and organic manure (`kg`) are entered strictly by Bio-Reactor Facility Managers. Environmental savings are computed from recorded SQLite totals using these transparent factors (also displayed in the UI Assumptions panel):

- **CO₂e Avoided from Landfill**: `2.5 kg CO₂e` per `kg` of diverted edible food + processed organic waste
- **Methane (CH₄) Prevented**: `0.06 kg CH₄` per `kg` of organic waste processed in bio-reactors
- **Clean Energy Equivalent**: `6.0 kWh` per `m³` of recorded biogas
- **Synthetic Fertilizer Offset**: `0.4 kg` per `kg` of recorded organic manure
