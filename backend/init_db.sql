-- WARNING: running this file deletes all existing CineBook data.

-- Create the database if it does not exist
CREATE DATABASE IF NOT EXISTS cinema1;

-- Use the cinema1 database
USE cinema1;

-- Drop tables if they exist to ensure a clean slate
DROP TABLE IF EXISTS bookings;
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
    email VARCHAR(255) UNIQUE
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
    password VARCHAR(255) NOT NULL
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
    poster_url VARCHAR(255)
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
    price DECIMAL(10, 2) NOT NULL,
    FOREIGN KEY (movie_id) REFERENCES movies(movie_id),
    FOREIGN KEY (screen_id) REFERENCES screens(screen_id),
    INDEX (screen_id, start_time), -- finds clashes on a screen
    INDEX (start_time) -- finds upcoming shows
);

-- Create the bookings table (remains largely the same, now linking to screenings)
CREATE TABLE bookings (
    booking_id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    screening_id INT NOT NULL,
    seat_number VARCHAR(10) NOT NULL,
    booking_time DATETIME DEFAULT CURRENT_TIMESTAMP,
    status VARCHAR(50) DEFAULT 'confirmed',
    FOREIGN KEY (user_id) REFERENCES users(user_id),
    FOREIGN KEY (screening_id) REFERENCES screenings(screening_id),
    UNIQUE (screening_id, seat_number) -- A seat can only be booked once per screening
);
