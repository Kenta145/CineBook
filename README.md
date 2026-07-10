# CineBook

<p align="center">
  <img src="https://img.shields.io/badge/Status-Active-success?style=for-the-badge" alt="Status" />
  <img src="https://img.shields.io/badge/Frontend-HTML%20%7C%20CSS%20%7C%20JavaScript-0EA5E9?style=for-the-badge" alt="Frontend" />
  <img src="https://img.shields.io/badge/Backend-Flask%20%7C%20MySQL-F97316?style=for-the-badge" alt="Backend" />
</p>

<p align="center">
  A modern online movie booking system for discovering movies, browsing showtimes, and managing theater operations.
</p>

---

## Overview

CineBook is a full-stack movie booking platform built for both audience members and theater agencies.
Users can browse movies by city, view screening details, and book seats, while agencies can manage their theaters, screens, movies, and screenings from a dedicated dashboard.

The project is designed as a clean, local-first web app with a static frontend and a Flask + MySQL backend API.

## Highlights

- Browse movies by city and view available screenings.
- Open a movie detail page with showtimes grouped by date and theater.
- Select seats and create bookings for logged-in users.
- Register and log in as either a user or an agency.
- Manage theaters, screens, movies, and screenings from the agency dashboard.
- Uses session-based authentication with credentialed CORS support.

## Tech Stack

- Frontend: HTML, CSS, JavaScript
- Backend: Flask, Flask-CORS, MySQL Connector
- Auth: Flask sessions, Werkzeug password hashing
- Database: MySQL

## Project Structure

```text
.
├── index.html
├── styles.css
├── app.js
├── app.v2.js
├── README.md
├── backend/
│   ├── app.py
│   ├── init_db.sql
│   ├── test_app.py
│   └── test/
│       └── test_movie_set.py
└── logs.txt
```

## Features

### User Experience

- City-based movie discovery
- Movie cards with posters and genres
- Detailed movie pages with showtime selection
- Seat booking flow for authenticated users
- Booking history page for logged-in users

### Agency Experience

- Agency login and registration
- Theater management
- Screen management inside theaters
- Movie catalog management
- Screening scheduling and deletion

## Setup

### Prerequisites

- Python 3.13+
- MySQL server
- A modern browser

### 1. Clone the repository

```bash
git clone https://github.com/Kenta145/CineBook.git
cd CineBook
```

### 2. Create and activate the Python environment

```bash
python -m venv .venv
.venv\Scripts\activate
```

### 3. Install backend dependencies

```bash
pip install flask flask-cors mysql-connector-python werkzeug
```

### 4. Configure MySQL

Create a database named `cinema1`, then import the schema and seed data from `backend/init_db.sql`.

You can also override backend settings with environment variables:

- `MYSQL_HOST`
- `MYSQL_USER`
- `MYSQL_PASSWORD`
- `MYSQL_DB`
- `SECRET_KEY`

### 5. Run the backend

```bash
python backend/app.py
```

The API runs on `http://127.0.0.1:5000` by default.

### 6. Run the frontend

Serve the repository root as a static site:

```bash
python -m http.server 8000
```

Then open:

```text
http://127.0.0.1:8000/index.html
```

## API Endpoints

Some of the core endpoints exposed by the backend:

- `GET /movies`
- `GET /movies/by_city/<city_id>`
- `GET /cities`
- `GET /screenings/<screening_id>/booked_seats`
- `POST /user/register`
- `POST /user/login`
- `POST /agency/register`
- `POST /agency/login`
- `POST /bookings`
- `GET /user/bookings`

## Notes

- The frontend expects the backend API to run at `http://127.0.0.1:5000`.
- Sessions are used for authentication, so the browser must allow credentials between frontend and backend during local development.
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
