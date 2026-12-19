# Smart Bike Rental App - Last Mile

Software Engineering - GIU Cairo - Milestones 2 and 3

## Team
| Name | ID | Role in team |
|------|----|--------------|
| Ahmed Ayman | 19005075 | Team leader |
| Omar Mohamed | 19003512 | Team Leader |
| Noureldein Salah | 19008943 | Member |
| Ahmed mohamed | 19007447 | Member |
| Mamdouh Essam | 19001231 | Member |
| omar hany | 19004634 | Member |
| Mousa Moustafa | 19008296 | Member |
| Mahmoud elsentawy | 19003579 | Member |
| Abdelrahman elsayed | 19005221 | Member |
| Ahmed kassel | 19007915 | Member |

## ERD
**Editable diagram:** [erd.drawio](https://github.com/itsaymoun/smart-bike-rental-garage-auto/blob/main/docs/erd.drawio)

**Open in draw.io:** [Edit the ERD](https://app.diagrams.net/#G1xhpmhZv5yY-y-C4Yi1NNx9AJtsWVAIYd#%7B%22pageId%22%3A%22erd%22%7D)

**ERD image:** [erd.png](https://github.com/itsaymoun/smart-bike-rental-garage-auto/blob/main/docs/erd.png)

The ERD uses Crow's Foot notation to represent relationships and cardinalities. Relationships are named, and cardinalities are shown at both ends (`1`, `0..1`, and `0..N`).

The diagram uses the following conventions:

- **PK:** Primary key (bold and underlined).
- *FK:* Foreign key (italic).
- **UQ:** Unique attribute.

## Traceability: entities to user stories
| Entity | Justified by user stories |
|--------|---------------------------|
| users | A-01, R-01, R-02, A-06, A-08 |
| wallets | R-08, R-10, A-03 |
| stations | R-03, R-04, R-15, A-04, A-09, A-11 |
| bikes | R-06, A-02, A-04, A-07, A-10, A-11 |
| rentals | R-05, R-06, R-07, R-11, R-16, R-17, A-03, A-04, A-05, A-09 |
| bike_locations | A-02, R-17 |
| transactions | R-07, R-10, R-12, A-03, A-06 |
| reports | R-13, R-14, A-06, A-07 |
| refund_requests | R-14, A-06 |
| maintenance_flags | A-07, A-08, A-10 |

### How the Must-have stories are covered
| Story | Where it lives in the schema |
|-------|------------------------------|
| A-01 separate admin account | `users.role` ('rider' / 'admin') |
| A-03 rent only with enough balance | `wallets.balance`, checked before a row is added to `rentals` |
| A-04 bikes only returned to stations | `rentals.end_station_id` is required once a rental is completed (`chk_rentals_end_state`) |
| A-05 locking in the dock ends the rental | `rentals.status`, `end_time`, `end_station_id` are set together |
| A-07 see reports and damaged bikes | `reports` (status + date), `bikes.status = 'damaged'` |
| A-08 flag bikes for maintenance | `maintenance_flags` (bike, reason, admin, date) |
| A-11 dashboard of all bikes and stations | `bikes.status`, `bikes.station_id`, `stations` |
| R-01 register with national ID | `users.national_id` (14 digits, unique) and `is_id_verified` |
| R-02 secure login | `users.email` (unique) + `password_hash` (we never store the plain password) |
| R-03 stations on a GPS map | `stations.latitude`, `stations.longitude` |
| R-04 number of bikes per station | count of `bikes` per `station_id` |
| R-05 timer from scan | `rentals.start_time` |
| R-06 unlock with QR | `bikes.qr_code` (unique); one active rental per bike (partial unique index) |
| R-08 wallet with balance | `wallets` |
| R-10 top up through a payment service | `transactions` with `payment_method` and `status` (a failed top-up doesn't change the balance) |
| R-13 report a damaged bike / problem | `reports` (a damage/problem report must name a bike) |
| R-15 live map, full stations | `stations.capacity` compared with the bikes docked there |

### Design notes
- **Roles:** the backlog only has Rider (R-xx) and Admin (A-xx) stories, so both roles live in one `users` table with a `role` column. We didn't add a Company entity because no story in our backlog needs one.
- **R-09 (reserve a bike)** is a *Won't* story, so there is no reservations table. Renting is first come, first served.
- **Many-to-many:** riders and bikes are many-to-many over time. `rentals` is the associative entity that resolves it.
- **Derived values aren't stored:** the bike count per station, the trending stations (A-09), the rented / in-maintenance counts (A-10) and the rental duration all come from queries. This keeps the design in 3NF.
- **Trip route (R-17):** `bike_locations` keeps the tracker points of every bike. A trip's route is that bike's points between the rental's `start_time` and `end_time`, so we didn't add a rental FK there (it would repeat `bike_id`).
- **Receipt (R-07):** built from the rental plus its `charge` transaction. `balance_after` gives the remaining balance at that moment.
- **Admin-only columns** (`reports.resolved_by`, `refund_requests.reviewed_by`, `maintenance_flags.flagged_by`) point to `users`. The app checks that the user is an admin.
- **Push notifications (R-11 AC2)** and live map updates (A-02, A-11, R-15) are app behaviour. They read from these tables but don't need their own table.

## Database
- DBMS: PostgreSQL 17
- Database name: smart_bike_rental
- Scripts are in the `schema/` folder. Run them in numeric order:
  1. `01_create_tables.sql`: the 10 tables, with PK, FK (each with a commented `ON DELETE` rule), `NOT NULL`, `UNIQUE`, `DEFAULT` and `CHECK`
  2. `02_constraints_indexes.sql`: partial unique indexes (one active rental per bike / per rider, one open maintenance flag per bike) and indexes for the main queries
  3. `03_seed_data.sql`: sample rows for every table
- The pricing in the seed data is an assumption for testing only: 5 EGP to unlock, 1 EGP per minute, and a minimum balance of 30 EGP to start a ride.
- We tested the scripts on an empty database and tried to break the constraints on purpose. See [schema/README.md](schema/README.md).

### Full database export
[`database/smart_bike_rental.sql`](database/smart_bike_rental.sql) is a full export of the database (pg_dump from PostgreSQL 17): all 10 tables, constraints, indexes and the sample data, in one file.

To restore it, create an empty database called `smart_bike_rental`, then either:
- **pgAdmin:** right-click the database > Query Tool > open `smart_bike_rental.sql` > Run (F5)
- **psql:** `psql -U postgres -d smart_bike_rental -f database/smart_bike_rental.sql`


---

## Milestone 3 — Backend APIs & Endpoints

### Backend Technologies
- Node.js
- Express.js
- PostgreSQL
- `pg` for database connectivity
- `bcrypt` for password hashing
- `jsonwebtoken` for JWT authentication
- `dotenv` for environment variables
- `cors` for cross-origin resource sharing
- `qrcode` for QR code generation

### Project Structure

```text
src/
├── config/
│   ├── db.js
│   └── pricing.js
├── controllers/
│   ├── admin.controller.js
│   ├── auth.controller.js
│   ├── device.controller.js
│   ├── rental.controller.js
│   ├── report.controller.js
│   ├── station.controller.js
│   ├── user.controller.js
│   └── wallet.controller.js
├── routes/
│   ├── index.js
│   ├── admin.routes.js
│   ├── auth.routes.js
│   ├── devices.routes.js
│   ├── rentals.routes.js
│   ├── reports.routes.js
│   ├── stations.routes.js
│   ├── users.routes.js
│   └── wallet.routes.js
├── services/
│   ├── admin.service.js
│   ├── auth.service.js
│   ├── rental.service.js
│   ├── report.service.js
│   ├── station.service.js
│   ├── user.service.js
│   └── wallet.service.js
├── middleware/
│   ├── auth.js
│   ├── deviceAuth.js
│   └── errorHandler.js
├── utils/
│   ├── distance.js
│   ├── httpError.js
│   ├── transaction.js
│   └── validators.js
├── app.js
└── server.js

public/
├── index.html
├── favicon.svg
├── sw.js
├── css/
│   └── styles.css
├── fonts/
└── js/
    ├── admin.js
    ├── api.js
    ├── app.js
    ├── dialog.js
    ├── format.js
    ├── forms.js
    ├── live.js
    ├── map.js
    ├── rent.js
    ├── reports.js
    ├── trips.js
    └── wallet.js

scripts/
└── simulate-dock.js
```

### Setup and Installation

1. Install the project dependencies:

```bash
npm install
```

2. Create a `.env` file in the project root using `.env.example` as a template.

3. Configure the following environment variables:

```env
PORT=3000
DATABASE_URL=postgres://postgres:YOUR_PASSWORD@localhost:5432/smart_bike_rental
JWT_SECRET=your_jwt_secret_here
DEVICE_KEY=your_device_key_here
```

Replace the placeholder values with your local configuration. Do not upload `.env` or share its secrets.

4. Start the development server:

```bash
npm run dev
```

The web app runs at `http://localhost:3000` and the API at `http://localhost:3000/api`.

### Implemented API Endpoints

Base URL: `http://localhost:3000/api`

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| POST | `/auth/register` | No | Register a new rider and create an empty wallet |
| POST | `/auth/login` | No | Log in an existing user |
| GET | `/users/me` | JWT | Get the current user's profile |
| PATCH | `/users/me` | JWT | Update the current user's `full_name` and/or `email` |
| GET | `/users/me/stats` | JWT | Get the current user's rental statistics |
| GET | `/stations` | JWT | Get all stations with their location, bikes to rent and free docks |
| GET | `/wallet` | Rider | Get the balance and the prices |
| GET | `/wallet/transactions` | Rider | Get the transaction history, newest first |
| POST | `/wallet/top-ups` | Rider | Open a top-up: `amount` (10 to 5000) and `payment_method` |
| POST | `/wallet/top-ups/:id/simulate` | Rider | Finish a top-up with a simulated `outcome`: `success`, `failed` or `cancelled` |
| POST | `/rentals` | Rider | Scan a bike (`qr_code`): unlock it and start the timer |
| GET | `/rentals/active` | Rider | Get the rental in progress, or `null` |
| GET | `/rentals` | Rider | Get finished rentals |
| GET | `/rentals/:id` | Rider | Get one rental with its receipt and trip summary |
| GET | `/reports` | Rider | Get own reports and refund requests with their outcome |
| POST | `/reports` | Rider | Report a bike (`report_type` `damage` or `problem`, `qr_code`, `description`), or ask for a refund (`special_case`, `rental_id`, `amount`, `description`, optional `proof_url`) |
| GET | `/admin/dashboard` | Admin | Get live counts, all bikes with their position, and stations with their activity |
| GET | `/admin/bikes` | Admin | Get all bikes with status, place and open maintenance flag |
| GET | `/admin/bikes/:id/qr` | Admin | Get the bike's QR code as an SVG image |
| POST | `/admin/bikes/:id/flag` | Admin | Flag a bike for maintenance with a `reason` |
| POST | `/admin/bikes/:id/repair` | Admin | Mark a bike as repaired, so it can be rented again |
| GET | `/admin/reports` | Admin | Get all reports, open ones first |
| POST | `/admin/reports/:id/resolve` | Admin | Resolve a report with a `note` for the rider |
| POST | `/admin/refunds/:id/decision` | Admin | Set `decision` to `approved` or `rejected`, with a `note` for the rider |
| POST | `/devices/dock` | Device | A dock locked a bike (`qr_code`, `station_id`): end the rental and charge it |
| POST | `/devices/location` | Device | A tracker sent a bike's position (`qr_code`, `latitude`, `longitude`) |

- **JWT**: needs the header `Authorization: Bearer <token>`.
- **Rider** or **Admin**: the same, and the user must have that role.
- **Device**: needs the header `x-device-key` with the value of `DEVICE_KEY`.

### How a Rental Works

1. The rider scans a bike. The server checks that the rider has no other bike out, that the bike is available, and that the wallet has at least 30 EGP.
2. The bike leaves its station and the timer starts.
3. Only a dock can end the rental, by calling `/devices/dock`. Riders have no button for it (A-04, A-05).
4. The server charges 5 EGP plus 1 EGP for every started minute, and saves the distance, calories and CO₂.

The prices are in `src/config/pricing.js`. Good to know:

- The balance can't go below zero. If a ride costs more than the wallet has, the rider pays what is left.
- The distance follows the tracker points from the start station to the end station. With no points, it is a straight line between the two.
- Docks and payments are simulated, because the project has no real docks or payment provider. The payment simulation is off when `NODE_ENV=production`.

To play the part of a dock while the server is running:

```bash
npm run dock -- QR-BK-0001 3
```

### Reports, Refunds and Maintenance

- A `damage` report takes the bike out of service right away. If the bike is out on a ride, that happens when it is docked. A `problem` report doesn't change the bike.
- Resolving a report doesn't put the bike back. An admin does that with "Mark as repaired".
- A refund can't be more than the ride cost, and a ride can have one pending or approved request. Approving it credits the wallet, and both answers close the report.
- A flagged bike that is out on a ride goes to maintenance when it is docked.
- The dashboard counts the rentals started at each station in the last 90 days. Above the average is trending. Below half of it is not busy.
- Proof is a link to a photo, because the app doesn't store uploaded files.

### Error Responses

Errors are returned as JSON: `{ "message": "..." }`

| Status | Meaning |
|---|---|
| 400 | Missing or invalid data |
| 401 | Wrong login details, or a missing, invalid or expired token |
| 402 | Not enough balance to start a rental |
| 403 | The user's role can't do this |
| 404 | Route or record not found |
| 409 | Conflict: already registered, bike in use, no free dock, or already decided |
| 500 | Server error (details are only written to the server log) |

### Authentication

- Passwords are hashed using bcrypt before being stored.
- Login verifies the submitted password against the stored password hash.
- Successful login returns a JSON Web Token (JWT).
- Public registration creates rider accounts.
- Emails are stored in lowercase, so login is not case-sensitive for the email.
- The sample admin and rider accounts can log in with the demo password written in `schema/03_seed_data.sql`. It is for local testing only.

### API Health Checks

- `GET /api` — Checks whether the server and the API routes are working.

### Frontend

The frontend is plain HTML, CSS and JavaScript in `public/`. Express serves it, so there is no build step and no second server.

| Page | What it does | Stories |
|---|---|---|
| `#/login` | Log in | R-02 |
| `#/register` | Create a rider account with a 14-digit national ID | R-01 |
| `#/map` | Docking stations on a map and in a list, with live bike and dock counts | R-02, R-03, R-04, R-15 |
| `#/rent` | Scan a QR code or type it, then follow the timer and cost | R-05, R-06, A-03 |
| `#/wallet` | Balance, top-up and transaction history | R-08, R-10, R-12 |
| `#/rides` | Distance, rentals, CO₂ saved and past rides | R-16 |
| `#/receipt/:id` | Receipt and trip summary of one rental | R-07, R-11, R-16 |
| `#/reports` (rider) | Report a bike and follow the answers | R-13, R-14 |
| `#/reports/:id` (rider) | Ask for a refund of one rental | R-14 |
| `#/dashboard` | Live fleet, map of rented bikes, station activity | A-01, A-02, A-09, A-10, A-11 |
| `#/bikes` | Filter bikes by status, flag and repair them, print QR codes | A-07, A-08 |
| `#/reports` (admin) | Resolve reports, approve or reject refunds | A-06, A-07 |
| `#/account` | View and edit the profile | |

- The JWT is kept in `sessionStorage`, so closing the tab logs the user out.
- Riders land on the map after logging in, or on the timer if they have a bike out. Admins land on the dashboard.
- The map and the admin pages ask the API for new data every 10 seconds while the tab is visible.
- The map uses Leaflet (from `node_modules`) and OpenStreetMap tiles, so the map background needs an internet connection.
- When a ride ends, the rider gets a notice that opens the trip summary (R-11). If the app is open in a background tab and the rider allowed notifications, it is a browser notification. If the app was closed, the notice shows up at the next login on the same browser.
- There are no push messages to a closed app. That needs a push service, which the project doesn't have.
- Browsers only allow notifications, location and the camera on `localhost` or over HTTPS.
- The Overpass font is included under the SIL Open Font License (`public/fonts/OVERPASS-LICENSE.txt`).

### Database Connection

The backend connects to the existing PostgreSQL database, `smart_bike_rental`, using the `pg` package and the `DATABASE_URL` environment variable.

All times are stored in UTC, and the browser shows them in local time. The app sets this on every connection, so the time zone of the database server doesn't matter.

**Note:** This section documents the backend features implemented so far. Additional endpoints and middleware will be documented as development progresses.
