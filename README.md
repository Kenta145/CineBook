# CineBook

<p align="center">
  <img src="https://img.shields.io/badge/Status-Active-success?style=for-the-badge" alt="Status" />
  <img src="https://img.shields.io/badge/Frontend-React%20%7C%20TypeScript-0EA5E9?style=for-the-badge" alt="Frontend" />
  <img src="https://img.shields.io/badge/Backend-Flask%20%7C%20MySQL-F97316?style=for-the-badge" alt="Backend" />
</p>

<p align="center">
  A modern online movie booking system for discovering movies, browsing showtimes, and managing theater operations.
</p>

---

## Overview

CineBook is a full-stack movie booking platform built for both audience members and theater agencies.
Users can browse movies by city, view screening details, and book seats, while agencies can manage their theaters, screens, movies, and screenings from a dedicated dashboard.

The project is designed as a clean, local-first web app with a React frontend served by a Flask + MySQL backend.

## Highlights

- Browse movies by city and view available screenings.
- Open a movie detail page with showtimes grouped by date and theater.
- Select seats and create bookings for logged-in users.
- Register and log in as either a user or an agency.
- Manage theaters, screens, movies, and screenings from the agency dashboard.
- Uses session-based authentication.

## Tech Stack

- Frontend: React, TypeScript, Vite, Tailwind CSS
- Backend: Flask, MySQL Connector
- Auth: Flask sessions, Werkzeug password hashing
- Database: MySQL

## Project Structure

```text
.
├── frontend/
│   ├── src/                         the interface: pages, styles, API client
│   └── e2e/                         browser and accessibility tests
├── backend/
│   ├── app.py                       starts the server
│   ├── cinebook/                    the API, one file per area
│   ├── init_db.sql                  creates the database (deletes existing data)
│   ├── migrate.py                   upgrades an older database, keeping its data
│   ├── create_admin.py              adds an admin, or changes the password of one
│   ├── seed_demo.py                 adds demo accounts, movies and shows
│   ├── seed_tmdb.py                 adds popular movies from TMDB
│   └── tests/                       backend tests
├── Dockerfile, compose.yaml         the package for putting the site online
└── scripts/dev.sh                   one-command setup on Linux
```

## Features

### User Experience

- City-based movie discovery
- Movie cards with posters and genres
- Detailed movie pages with showtime selection
- Regular, premium and recliner seats, each with its own price
- Shows in 2D, 3D, IMAX and 4DX, and in different languages
- A notice under My tickets when a show moves
- Seats held for 5 minutes during checkout
- Discount codes at checkout
- Simulated payments, with refunds shown under My tickets
- One booking for up to 10 seats, with a QR code ticket
- Booking history page for logged-in users
- Star ratings and reviews, by people who have seen the movie
- A profile page to change name, email and password

### Agency Experience

- Agency login and registration
- Theater management
- Screen management inside theaters
- Movie catalog management
- A seat type for every row of a screen
- The formats each screen can show
- Screening scheduling, editing and deletion
- Sales report by day and movie, and how full the next shows are
- Ticket checks at the door, by number or barcode scanner

### Admin Experience

- Sales report across all agencies
- Search users and agencies, and block or unblock them
- Discount codes with a percent or amount, dates and a limit
- The latest reviews, with a button to remove them

Admins cannot sign up on the site. This command adds one, or changes an admin's password:

```bash
python backend/create_admin.py you@example.com
```

Then log in at `/admin`.

## Setup

### Linux, in one command

Needs Python 3.13+, Node.js 22+ and MariaDB (`sudo apt-get install -y mariadb-server`).

```bash
scripts/dev.sh run
```

This keeps its own database in `.dev/`, adds demo data and serves the site on
`http://127.0.0.1:5000`. Log in as `user@example.com` (customer) or
`agency@example.com` (agency), or at `/admin` as `admin@example.com`, with the password `demo-password`.

### Windows, macOS, or your own MySQL

```bash
python -m venv .venv
.venv\Scripts\activate            # macOS/Linux: source .venv/bin/activate
pip install -r backend/requirements.txt
mysql -u root -p < backend/init_db.sql   # WARNING: deletes existing CineBook data
python backend/seed_demo.py              # optional demo data
cd frontend && npm install && npm run build && cd ..
python backend/app.py
```

In PowerShell, load the database with `cmd /c "mysql -u root -p < backend\init_db.sql"`.
Then open `http://127.0.0.1:5000`.

### Working on the interface

With the server running, `cd frontend && npm run dev` opens a copy on
`http://localhost:5173` that updates as you edit. Run `npm run build` to
update the version that the server itself shows.

### Upgrading an existing database

If the server says the database is from an older version, back it up and run:

```bash
python backend/migrate.py
```

This keeps all accounts, shows and bookings, and converts ticket prices from
dollars to rupees at the site's old rate of 83.

### Settings

Set these as environment variables:

| Name | Default | Notes |
|---|---|---|
| `MYSQL_HOST`, `MYSQL_PORT`, `MYSQL_USER`, `MYSQL_DB` | `localhost`, `3306`, `root`, `cinema1` | |
| `MYSQL_PASSWORD` | `root` | Required in production |
| `SECRET_KEY` | random at each start | Signs logins. Required in production |
| `PAYMENTS` | | Must be `simulated` in production, to confirm that nobody is charged |
| `TRUSTED_PROXIES` | `0` | How many proxies are in front of the server |
| `CINEBOOK_ENV` | | `production` requires the secrets above and HTTPS |
| `FLASK_DEBUG` | off | `1` for auto-reload. Never use it on a public server |
| `TMDB_API_KEY` | | Only for `seed_tmdb.py` |

## Putting it online

See [DEPLOYMENT.md](DEPLOYMENT.md).

## Tests

```bash
scripts/dev.sh test        # backend, on separate test databases
cd frontend
npm test                   # interface helpers
npx playwright install chromium
npm run test:browser       # needs the site running, with demo data
```

## API Endpoints

All addresses start with `/api`. Some of the core ones:

- `GET /movies` (optional `?city_id=`)
- `GET /movies/coming-soon`, `GET /theaters` (optional `?city_id=`)
- `GET /movies/<movie_id>` (optional `?city_id=`)
- `GET /cities`
- `GET /screenings/<screening_id>`
- `GET /screenings/<screening_id>/seats`
- `POST /holds`, `DELETE /holds/<screening_id>`
- `POST /user/register`
- `POST /user/login`
- `POST /agency/register`
- `POST /agency/login`
- `GET /session`
- `POST /logout`
- `POST /payments`, `GET /payments/<reference>`, `POST /payments/<reference>/simulate`
- `GET /bookings/<reference>`, `DELETE /bookings/<reference>`
- `GET /bookings/<reference>/qr.svg`
- `GET /user/refunds`
- `GET /agency/sales?days=30`
- `PUT /agency/theaters/<id>/screens/<id>/rows`
- `PUT /agency/theaters/<id>/screens/<id>/formats`
- `PUT /agency/screenings/<id>`
- `POST /admin/login`, `GET /admin/report?days=30`
- `GET /admin/users`, `PUT /admin/users/<id>`
- `GET /admin/agencies`, `PUT /admin/agencies/<id>`
- `GET /admin/discounts`, `POST /admin/discounts`, `PUT /admin/discounts/<id>`
- `GET /admin/reviews`, `DELETE /admin/reviews/<id>`
- `POST /discounts/check`
- `GET /movies/<id>/reviews`, `PUT /movies/<id>/review`, `DELETE /movies/<id>/review`
- `GET /user/profile`, `PUT /user/profile`, `PUT /user/password`, and the same for `/agency`
- `POST /agency/check-in`
- `GET /user/bookings`

## Notes

- Ticket prices are in rupees.
- Show times are the theater's local time (India), and are sent without a time zone.
- Login attempts are limited per address and per server process.
- The application is intended for development and presentation purposes.

## Contact

<p align="center">
  <a href="mailto:raykoustav145@gmail.com">
    <img src="https://img.shields.io/badge/Email-raykoustav145%40gmail.com-D14836?style=for-the-badge&logo=gmail&logoColor=white" alt="Email" />
  </a>
  <a href="https://github.com/Kenta145" target="_blank">
    <img src="https://img.shields.io/badge/GitHub-Kenta145-181717?style=for-the-badge&logo=github&logoColor=white" alt="GitHub" />
  </a>
  <a href="https://www.linkedin.com/in/kenta145/" target="_blank">
    <img src="https://img.shields.io/badge/LinkedIn-Kenta145-0A66C2?style=for-the-badge&logo=linkedin&logoColor=white" alt="LinkedIn" />
  </a>
</p>
