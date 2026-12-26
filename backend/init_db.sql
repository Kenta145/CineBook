-- WARNING: running this file deletes all existing CineBook data.

-- Create the database if it does not exist
CREATE DATABASE IF NOT EXISTS cinema1;

-- Use the cinema1 database
USE cinema1;

-- Drop tables if they exist to ensure a clean slate
DROP TABLE IF EXISTS schema_version;
DROP TABLE IF EXISTS reviews;
DROP TABLE IF EXISTS payments;
DROP TABLE IF EXISTS discounts;
DROP TABLE IF EXISTS admins;
DROP TABLE IF EXISTS seat_holds;
DROP TABLE IF EXISTS bookings;
DROP TABLE IF EXISTS orders;
DROP TABLE IF EXISTS screenings;
DROP TABLE IF EXISTS screens;
DROP TABLE IF EXISTS agency_movies;
DROP TABLE IF EXISTS movies;
DROP TABLE IF EXISTS theaters;
DROP TABLE IF EXISTS agencies;
DROP TABLE IF EXISTS cities;
DROP TABLE IF EXISTS users;

-- Create the users table (remains the same for customer booking)
CREATE TABLE users (
    user_id INT AUTO_INCREMENT PRIMARY KEY,
    username VARCHAR(255) NOT NULL UNIQUE,
    password VARCHAR(255) NOT NULL,
    email VARCHAR(255) UNIQUE,
    blocked_at DATETIME NULL -- by an admin, so they cannot log in
);

-- Admins look after the whole site. Only backend/create_admin.py adds them.
CREATE TABLE admins (
    admin_id INT AUTO_INCREMENT PRIMARY KEY,
    email VARCHAR(255) NOT NULL UNIQUE,
    password VARCHAR(255) NOT NULL
);

-- Create the cities table
CREATE TABLE cities (
    city_id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(255) NOT NULL UNIQUE
);

-- Insert 10 Indian cities
INSERT INTO cities (name) VALUES
('Mumbai'),
('Delhi'),
('Bengaluru'),
('Chennai'),
('Kolkata'),
('Hyderabad'),
('Ahmedabad'),
('Pune'),
('Jaipur'),
('Lucknow');

-- Create the agencies table (updated to include city_id)
CREATE TABLE agencies (
    agency_id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    email VARCHAR(255) NOT NULL UNIQUE,
    password VARCHAR(255) NOT NULL,
    blocked_at DATETIME NULL -- by an admin: no login, and their shows are off sale
);

-- Create the theaters table
CREATE TABLE theaters (
    theater_id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    address TEXT,
    city_id INT NOT NULL,
    agency_id INT NOT NULL,
    FOREIGN KEY (city_id) REFERENCES cities(city_id),
    FOREIGN KEY (agency_id) REFERENCES agencies(agency_id)
);

-- Create the screens table
CREATE TABLE screens (
    screen_id INT AUTO_INCREMENT PRIMARY KEY,
    theater_id INT NOT NULL,
    screen_number INT NOT NULL,
    capacity INT DEFAULT 100,
    row_categories VARCHAR(100) NOT NULL, -- a letter per row from the front: R regular, P premium, L recliner
    formats VARCHAR(50) NOT NULL DEFAULT '2D', -- what the screen can show, like 2D,3D
    FOREIGN KEY (theater_id) REFERENCES theaters(theater_id),
    UNIQUE (theater_id, screen_number) -- A screen number is unique within a theater
);

-- Create the movies table
CREATE TABLE movies (
    movie_id INT AUTO_INCREMENT PRIMARY KEY,
    title VARCHAR(255) NOT NULL,
    description TEXT,
    release_date DATE,
    genre VARCHAR(100),
    duration_minutes INT,
    poster_url VARCHAR(255),
    language VARCHAR(50),
    banner_url VARCHAR(255) -- wide picture for the home page
);

-- Create the agency_movies junction table for many-to-many relationship
CREATE TABLE agency_movies (
    agency_id INT NOT NULL,
    movie_id INT NOT NULL,
    PRIMARY KEY (agency_id, movie_id),
    FOREIGN KEY (agency_id) REFERENCES agencies(agency_id),
    FOREIGN KEY (movie_id) REFERENCES movies(movie_id)
);

-- Create the screenings table (updated to link to screens and add price)
CREATE TABLE screenings (
    screening_id INT AUTO_INCREMENT PRIMARY KEY,
    movie_id INT NOT NULL,
    screen_id INT NOT NULL,
    start_time DATETIME NOT NULL,
    end_time DATETIME NOT NULL,
    price DECIMAL(10, 2) NOT NULL, -- rupees, for regular seats
    premium_price DECIMAL(10, 2) NULL, -- without one, premium seats cost the regular price
    recliner_price DECIMAL(10, 2) NULL,
    format VARCHAR(10) NOT NULL DEFAULT '2D',
    language VARCHAR(50) NULL, -- spoken in this show, which can be a dubbed version
    FOREIGN KEY (movie_id) REFERENCES movies(movie_id),
    FOREIGN KEY (screen_id) REFERENCES screens(screen_id),
    INDEX (screen_id, start_time), -- finds clashes on a screen
    INDEX (start_time) -- finds upcoming shows
);

-- One order is one booking as the customer sees it: a ticket for one or more seats
CREATE TABLE orders (
    order_id INT AUTO_INCREMENT PRIMARY KEY,
    reference CHAR(13) NOT NULL UNIQUE, -- printed on the ticket and in its QR code
    user_id INT NOT NULL,
    screening_id INT NOT NULL,
    total DECIMAL(12, 2) NOT NULL, -- rupees, as charged at the time
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    checked_in_at DATETIME NULL, -- when the ticket was used at the door
    rescheduled_from DATETIME NULL, -- the time it was bought for, if the show has moved since
    discount DECIMAL(12, 2) NOT NULL DEFAULT 0, -- already taken off the total
    FOREIGN KEY (user_id) REFERENCES users(user_id),
    FOREIGN KEY (screening_id) REFERENCES screenings(screening_id) ON DELETE CASCADE
);

-- The seats in each order
CREATE TABLE bookings (
    booking_id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    screening_id INT NOT NULL,
    seat_number VARCHAR(10) NOT NULL,
    booking_time DATETIME DEFAULT CURRENT_TIMESTAMP,
    status VARCHAR(50) DEFAULT 'confirmed',
    order_id INT NOT NULL,
    category VARCHAR(10) NOT NULL DEFAULT 'regular', -- as sold, whatever the screen looks like now
    price DECIMAL(10, 2) NOT NULL DEFAULT 0,
    FOREIGN KEY (user_id) REFERENCES users(user_id),
    FOREIGN KEY (screening_id) REFERENCES screenings(screening_id),
    FOREIGN KEY (order_id) REFERENCES orders(order_id) ON DELETE CASCADE,
    UNIQUE (screening_id, seat_number) -- A seat can only be booked once per screening
);

-- Seats kept for someone who is checking out
CREATE TABLE seat_holds (
    screening_id INT NOT NULL,
    seat_number VARCHAR(10) NOT NULL,
    user_id INT NOT NULL,
    expires_at DATETIME NOT NULL,
    PRIMARY KEY (screening_id, seat_number),
    FOREIGN KEY (user_id) REFERENCES users(user_id),
    FOREIGN KEY (screening_id) REFERENCES screenings(screening_id) ON DELETE CASCADE
);

-- Codes that make a booking cheaper
CREATE TABLE discounts (
    discount_id INT AUTO_INCREMENT PRIMARY KEY,
    code VARCHAR(20) NOT NULL UNIQUE,
    percent INT NULL, -- either this
    amount DECIMAL(10, 2) NULL, -- or this, in rupees
    starts_on DATE NULL,
    ends_on DATE NULL, -- the last day it works
    max_uses INT NULL, -- by all customers together. Each customer can use a code once.
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at DATETIME NOT NULL
);

-- Kept after a booking or show is deleted, so customers can still see their refunds
CREATE TABLE payments (
    payment_id INT AUTO_INCREMENT PRIMARY KEY,
    reference CHAR(13) NOT NULL UNIQUE,
    user_id INT NOT NULL,
    screening_id INT NULL,
    order_id INT NULL, -- set once the payment has become a booking
    status VARCHAR(20) NOT NULL DEFAULT 'pending', -- pending, paid, declined or refunded
    amount DECIMAL(12, 2) NOT NULL, -- rupees, after the discount
    discount_id INT NULL,
    discount_code VARCHAR(20) NULL,
    discount DECIMAL(12, 2) NOT NULL DEFAULT 0,
    seats VARCHAR(1000) NOT NULL, -- like A1,A2
    seat_details TEXT NULL, -- the type and price of each seat when the payment started, as JSON
    movie_title VARCHAR(255) NOT NULL,
    theater_name VARCHAR(255) NOT NULL,
    start_time DATETIME NOT NULL,
    created_at DATETIME NOT NULL,
    refunded_at DATETIME NULL,
    refund_reason VARCHAR(20) NULL, -- customer, theater or seats
    FOREIGN KEY (user_id) REFERENCES users(user_id),
    FOREIGN KEY (screening_id) REFERENCES screenings(screening_id) ON DELETE SET NULL,
    FOREIGN KEY (order_id) REFERENCES orders(order_id) ON DELETE SET NULL,
    FOREIGN KEY (discount_id) REFERENCES discounts(discount_id)
);

-- One per customer and movie
CREATE TABLE reviews (
    review_id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    movie_id INT NOT NULL,
    rating TINYINT NOT NULL, -- 1 to 5 stars
    text VARCHAR(1000) NULL,
    created_at DATETIME NOT NULL, -- or last changed
    FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
    FOREIGN KEY (movie_id) REFERENCES movies(movie_id) ON DELETE CASCADE,
    UNIQUE (movie_id, user_id)
);

-- Lets backend/migrate.py know what an existing database still needs
CREATE TABLE schema_version (version INT NOT NULL);
INSERT INTO schema_version (version) VALUES (8);
