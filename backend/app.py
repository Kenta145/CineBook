from flask import Flask, jsonify, request, session
import mysql.connector
import os
from flask_cors import CORS
from werkzeug.security import generate_password_hash, check_password_hash
from functools import wraps
import uuid # Import the uuid module

app = Flask(__name__)
CORS(app, supports_credentials=True) # Enable CORS for all routes with credential support

# Database configuration - For a real application, use environment variables
app.config['MYSQL_HOST'] = os.environ.get('MYSQL_HOST', 'localhost')
app.config['MYSQL_USER'] = os.environ.get('MYSQL_USER', 'root')
app.config['MYSQL_PASSWORD'] = os.environ.get('MYSQL_PASSWORD', 'root') # Updated password
app.config['MYSQL_DB'] = os.environ.get('MYSQL_DB', 'cinema1')
app.config['SECRET_KEY'] = os.environ.get('SECRET_KEY', 'your_secret_key') # Needed for session management

@app.before_request
def before_request_logging():
    print(f"--- REQUEST START ---")
    print(f"Endpoint: {request.endpoint}")
    print(f"Session contents: {session}")
    print(f"--- REQUEST END ---")

def get_db_connection():
    connection = mysql.connector.connect(
        host=app.config['MYSQL_HOST'],
        user=app.config['MYSQL_USER'],
        password=app.config['MYSQL_PASSWORD'],
        database=app.config['MYSQL_DB']
    )
    return connection

def login_required(f):
    @wraps(f)
    def decorated_function(*args, **kwargs):
        if 'agency_id' not in session:
            return jsonify({"error": "Unauthorized: Agency login required"}), 401
        return f(*args, **kwargs)
    return decorated_function

def user_login_required(f):
    @wraps(f)
    def decorated_function(*args, **kwargs):
        if 'user_id' not in session:
            return jsonify({"error": "Unauthorized: User login required"}), 401
        return f(*args, **kwargs)
    return decorated_function

@app.before_request
def before_request_logging():
    print(f"--- REQUEST START ---")
    print(f"Endpoint: {request.endpoint}")
    print(f"Session contents: {session}")
    print(f"--- REQUEST END ---")

@app.route('/')
def hello_world():
    return 'Hello, World from Flask Backend!'

@app.route('/test_db')
def test_db_connection():
    connection = None
    cursor = None
    try:
        connection = get_db_connection()
        cursor = connection.cursor()
        cursor.execute("SELECT 1")
        cursor.fetchone() # Fetch the result to clear it
        return jsonify({"message": "Database connection successful!"}), 200
    except Exception as e:
        return jsonify({"message": f"Database connection failed: {e}"}), 500
    finally:
        if cursor:
            cursor.close()
        if connection:
            connection.close()

@app.route('/user/register', methods=['POST'])
def user_register():
    connection = None
    cursor = None
    try:
        data = request.get_json()
        username = data.get('username')
        email = data.get('email')
        password = data.get('password')

        if not username or not email or not password:
            return jsonify({"error": "Missing username, email, or password"}), 400

        hashed_password = generate_password_hash(password)

        connection = get_db_connection()
        cursor = connection.cursor()

        # Check if email or username already exists
        cursor.execute("SELECT user_id FROM users WHERE email = %s OR username = %s", (email, username))
        if cursor.fetchone():
            return jsonify({"error": "Email or username already registered"}), 409

        query = "INSERT INTO users (username, email, password) VALUES (%s, %s, %s)"
        cursor.execute(query, (username, email, hashed_password))
        connection.commit()

        return jsonify({"message": "User registered successfully!", "user_id": cursor.lastrowid}), 201

    except Exception as e:
        if connection:
            connection.rollback()
        return jsonify({"error": f"Error during user registration: {e}"}), 500


@app.route('/user/login', methods=['POST'])
def user_login():
    connection = None
    cursor = None
    try:
        data = request.get_json()
        email_or_username = data.get('email_or_username')
        password = data.get('password')

        if not email_or_username or not password:
            return jsonify({"error": "Missing email/username or password"}), 400

        connection = get_db_connection()
        cursor = connection.cursor(dictionary=True)
        cursor.execute("SELECT user_id, username, password FROM users WHERE email = %s OR username = %s", (email_or_username, email_or_username))
        user = cursor.fetchone()

        if user and check_password_hash(user['password'], password):
            session['user_id'] = user['user_id'] # Store user ID in session
            session['username'] = user['username']
            return jsonify({"message": "Login successful!", "user_id": user['user_id'], "username": user['username']}), 200
        else:
            return jsonify({"error": "Invalid email/username or password"}), 401

    except Exception as e:
        return jsonify({"error": f"Error during user login: {e}"}), 500


@app.route('/agency/register', methods=['POST'])
def agency_register():
    connection = None
    cursor = None
    try:
        data = request.get_json()
        name = data.get('name')
        email = data.get('email')
        password = data.get('password')

        if not name or not email or not password:
            return jsonify({"error": "Missing name, email, or password"}), 400

        hashed_password = generate_password_hash(password)

        connection = get_db_connection()
        cursor = connection.cursor()

        # Check if email already exists
        cursor.execute("SELECT agency_id FROM agencies WHERE email = %s", (email,))
        if cursor.fetchone():
            return jsonify({"error": "Email already registered"}), 409

        query = "INSERT INTO agencies (name, email, password) VALUES (%s, %s, %s)"
        cursor.execute(query, (name, email, hashed_password))
        connection.commit()

        return jsonify({"message": "Agency registered successfully!", "agency_id": cursor.lastrowid}), 201

    except Exception as e:
        if connection:
            connection.rollback()
        return jsonify({"error": f"Error during agency registration: {e}"}), 500


@app.route('/agency/login', methods=['POST'])
def agency_login():
    connection = None
    cursor = None
    try:
        data = request.get_json()
        email_or_username = data.get('email_or_username')
        password = data.get('password')

        if not email_or_username or not password:
            return jsonify({"error": "Missing email/username or password"}), 400

        connection = get_db_connection()
        cursor = connection.cursor(dictionary=True)
        cursor.execute("SELECT agency_id, name, password FROM agencies WHERE email = %s OR name = %s", (email_or_username, email_or_username))
        agency = cursor.fetchone()

        if agency and check_password_hash(agency['password'], password):
            session['agency_id'] = agency['agency_id'] # Store agency ID in session
            session['agency_name'] = agency['name']
            return jsonify({"message": "Login successful!", "agency_id": agency['agency_id'], "agency_name": agency['name']}), 200
        else:
            return jsonify({"error": "Invalid email/username or password"}), 401

    except Exception as e:
        return jsonify({"error": f"Error during login: {e}"}), 500


@app.route('/agency/movies', methods=['GET', 'POST'])
@login_required
def agency_movies():
    connection = None
    cursor = None
    try:
        connection = get_db_connection()
        cursor = connection.cursor(dictionary=True)
        agency_id = session['agency_id']

        if request.method == 'POST':
            data = request.get_json()
            title = data.get('title')
            
            if not title:
                return jsonify({"error": "Movie title is required"}), 400

            # Check if movie already exists
            cursor.execute("SELECT movie_id FROM movies WHERE title = %s", (title,))
            movie = cursor.fetchone()

            if movie:
                movie_id = movie['movie_id']
            else:
                # Movie doesn't exist, create it
                description = data.get('description')
                release_date = data.get('release_date')
                genre = data.get('genre')
                duration_minutes = data.get('duration_minutes')
                poster_url = data.get('poster_url')
                
                query = """INSERT INTO movies (title, description, release_date, genre, duration_minutes, poster_url)
                           VALUES (%s, %s, %s, %s, %s, %s)"""
                cursor.execute(query, (title, description, release_date, genre, duration_minutes, poster_url))
                movie_id = cursor.lastrowid

            # Link movie to agency in the junction table
            try:
                cursor.execute("INSERT INTO agency_movies (agency_id, movie_id) VALUES (%s, %s)", (agency_id, movie_id))
                connection.commit()
                return jsonify({"message": "Movie added to your agency successfully!", "movie_id": movie_id}), 201
            except mysql.connector.errors.IntegrityError:
                # This handles the case where the agency-movie link already exists
                return jsonify({"error": "This movie is already in your catalog"}), 409

        else: # GET request
            query = """
                SELECT m.* FROM movies m
                JOIN agency_movies am ON m.movie_id = am.movie_id
                WHERE am.agency_id = %s
            """
            cursor.execute(query, (agency_id,))
            movies_data = cursor.fetchall()
            return jsonify(movies_data), 200

    except Exception as e:
        if connection:
            connection.rollback()
        return jsonify({"error": f"Error processing movie request: {e}"}), 500

@app.route('/agency/movies/<int:movie_id>', methods=['DELETE'])
@login_required
def agency_delete_movie(movie_id):
    connection = None
    cursor = None
    try:
        connection = get_db_connection()
        cursor = connection.cursor()
        agency_id = session['agency_id']

        # We only delete the *association* in the junction table, not the movie itself.
        query = "DELETE FROM agency_movies WHERE agency_id = %s AND movie_id = %s"
        cursor.execute(query, (agency_id, movie_id))
        
        if cursor.rowcount == 0:
            return jsonify({"error": "Movie not found in your catalog"}), 404
            
        connection.commit()
        return jsonify({"message": "Movie removed from your catalog successfully!"}), 200

    except Exception as e:
        if connection:
            connection.rollback()
        return jsonify({"error": f"Error deleting movie from catalog: {e}"}), 500

@app.route('/cities', methods=['GET'])
def get_cities():
    connection = None
    cursor = None
    try:
        connection = get_db_connection()
        cursor = connection.cursor(dictionary=True)
        cursor.execute("SELECT city_id, name FROM cities")
        cities_data = cursor.fetchall()
        return jsonify(cities_data), 200
    except Exception as e:
        return jsonify({"error": f"Error fetching cities: {e}"}), 500


@app.route('/agency/theaters', methods=['GET', 'POST'])
@login_required
def agency_theaters():
    connection = None
    cursor = None
    try:
        connection = get_db_connection()
        cursor = connection.cursor(dictionary=True)
        agency_id = session['agency_id']

        if request.method == 'POST':
            data = request.get_json()
            name = data.get('name')
            address = data.get('address')
            city_id = data.get('city_id')

            if not name or not address or not city_id:
                return jsonify({"error": "Missing required theater fields: name, address, city_id"}), 400

            # Check if city_id is valid
            cursor.execute("SELECT city_id FROM cities WHERE city_id = %s", (city_id,))
            if not cursor.fetchone():
                return jsonify({"error": "Invalid city_id provided"}), 400

            query = """INSERT INTO theaters (name, address, city_id, agency_id)
                       VALUES (%s, %s, %s, %s)"""
            cursor.execute(query, (name, address, city_id, agency_id))
            connection.commit()
            return jsonify({"message": "Theater added successfully!", "theater_id": cursor.lastrowid}), 201

        else: # GET request
            query = """SELECT t.theater_id, t.name, t.address, c.name AS city_name
                       FROM theaters t JOIN cities c ON t.city_id = c.city_id
                       WHERE t.agency_id = %s"""
            cursor.execute(query, (agency_id,))
            theaters_data = cursor.fetchall()
            return jsonify(theaters_data), 200

    except Exception as e:
        if connection and connection.is_connected():
            connection.rollback()
        return jsonify({"error": f"Error processing theater request: {e}"}), 500


@app.route('/agency/theaters/<int:theater_id>', methods=['DELETE'])
@login_required
def agency_delete_theater(theater_id):
    connection = None
    cursor = None
    try:
        connection = get_db_connection()
        cursor = connection.cursor()
        agency_id = session['agency_id']

        # Verify ownership
        cursor.execute("SELECT theater_id FROM theaters WHERE theater_id = %s AND agency_id = %s", (theater_id, agency_id))
        if not cursor.fetchone():
            return jsonify({"error": "Theater not found or you don't have permission to delete it"}), 404

        # Before deleting the theater, delete associated screenings and screens
        # First, find all screens in this theater
        cursor.execute("SELECT screen_id FROM screens WHERE theater_id = %s", (theater_id,))
        screen_ids = [row['screen_id'] for row in cursor.fetchall()] if cursor.rowcount > 0 else []

        if screen_ids:
            # Delete bookings related to these screenings
            placeholders = ', '.join(['%s'] * len(screen_ids))
            cursor.execute(f"DELETE FROM bookings WHERE screening_id IN (SELECT screening_id FROM screenings WHERE screen_id IN ({placeholders}))", tuple(screen_ids))
            connection.commit()
            # Delete screenings related to these screens
            cursor.execute(f"DELETE FROM screenings WHERE screen_id IN ({placeholders})", tuple(screen_ids))
            connection.commit()
            # Delete screens
            cursor.execute(f"DELETE FROM screens WHERE theater_id = %s", (theater_id,))
            connection.commit()

        # Finally, delete the theater
        cursor.execute("DELETE FROM theaters WHERE theater_id = %s", (theater_id,))
        connection.commit()

        return jsonify({"message": "Theater and all associated screens, screenings, and bookings deleted successfully!"}), 200

    except Exception as e:
        if connection:
            connection.rollback()
        return jsonify({"error": f"Error deleting theater: {e}"}), 500


@app.route('/agency/theaters/<int:theater_id>/screens', methods=['GET', 'POST'])
@login_required
def agency_screens(theater_id):
    connection = None
    cursor = None
    try:
        connection = get_db_connection()
        cursor = connection.cursor(dictionary=True)
        agency_id = session['agency_id']

        # Verify theater ownership
        cursor.execute("SELECT theater_id FROM theaters WHERE theater_id = %s AND agency_id = %s", (theater_id, agency_id))
        if not cursor.fetchone():
            return jsonify({"error": "Theater not found or you don't have permission to manage it"}), 404

        if request.method == 'POST':
            data = request.get_json()
            screen_number = data.get('screen_number')
            capacity = data.get('capacity', 100) # Default capacity

            if not screen_number:
                return jsonify({"error": "Missing required screen field: screen_number"}), 400

            # Check if screen number already exists in this theater
            cursor.execute("SELECT screen_id FROM screens WHERE theater_id = %s AND screen_number = %s", (theater_id, screen_number))
            if cursor.fetchone():
                return jsonify({"error": f"Screen number {screen_number} already exists in this theater"}), 409

            query = """INSERT INTO screens (theater_id, screen_number, capacity)
                       VALUES (%s, %s, %s)"""
            cursor.execute(query, (theater_id, screen_number, capacity))
            connection.commit()
            return jsonify({"message": "Screen added successfully!", "screen_id": cursor.lastrowid}), 201

        else: # GET request
            query = """SELECT screen_id, screen_number, capacity
                       FROM screens WHERE theater_id = %s"""
            cursor.execute(query, (theater_id,))
            screens_data = cursor.fetchall()
            return jsonify(screens_data), 200

    except Exception as e:
        if connection and connection.is_connected():
            connection.rollback()
        return jsonify({"error": f"Error processing screen request: {e}"}), 500


@app.route('/agency/theaters/<int:theater_id>/screens/<int:screen_id>', methods=['DELETE'])
@login_required
def agency_delete_screen(theater_id, screen_id):
    connection = None
    cursor = None
    try:
        connection = get_db_connection()
        cursor = connection.cursor()
        agency_id = session['agency_id']

        # Verify screen ownership through theater ownership
        cursor.execute("""SELECT s.screen_id FROM screens s
                          JOIN theaters t ON s.theater_id = t.theater_id
                          WHERE s.screen_id = %s AND s.theater_id = %s AND t.agency_id = %s""",
                       (screen_id, theater_id, agency_id))
        if not cursor.fetchone():
            return jsonify({"error": "Screen not found or you don't have permission to delete it"}), 404

        # Before deleting the screen, delete associated screenings and bookings
        cursor.execute("SELECT screening_id FROM screenings WHERE screen_id = %s", (screen_id,))
        screening_ids = [s[0] for s in cursor.fetchall()] if cursor.rowcount > 0 else []

        if screening_ids:
            placeholders = ', '.join(['%s'] * len(screening_ids))
            cursor.execute(f"DELETE FROM bookings WHERE screening_id IN ({placeholders})", tuple(screening_ids))
            connection.commit()
            cursor.execute(f"DELETE FROM screenings WHERE screen_id = %s", (screen_id,))
            connection.commit()

        # Finally, delete the screen
        cursor.execute("DELETE FROM screens WHERE screen_id = %s", (screen_id,))
        connection.commit()

        return jsonify({"message": "Screen and all associated screenings and bookings deleted successfully!"}), 200

    except Exception as e:
        if connection:
            connection.rollback()
        return jsonify({"error": f"Error deleting screen: {e}"}), 500


@app.route('/agency/screenings', methods=['GET', 'POST'])
@login_required
def agency_screenings():
    connection = None
    cursor = None
    try:
        connection = get_db_connection()
        cursor = connection.cursor(dictionary=True)
        agency_id = session['agency_id']

        if request.method == 'POST':
            data = request.get_json()
            movie_id = data.get('movie_id')
            screen_id = data.get('screen_id')
            start_time = data.get('start_time')
            end_time = data.get('end_time')
            price = data.get('price')

            if not all([movie_id, screen_id, start_time, end_time, price]):
                return jsonify({"error": "Missing required screening fields"}), 400

            # Verify screen belongs to agency's theater
            cursor.execute("""SELECT s.screen_id FROM screens s
                              JOIN theaters t ON s.theater_id = t.theater_id
                              WHERE s.screen_id = %s AND t.agency_id = %s""",
                           (screen_id, agency_id))
            if not cursor.fetchone():
                return jsonify({"error": "Screen not found or does not belong to your agency's theater"}), 403

            # Verify movie exists and belongs to the agency
            cursor.execute("""
                SELECT m.movie_id 
                FROM movies m
                JOIN agency_movies am ON m.movie_id = am.movie_id
                WHERE m.movie_id = %s AND am.agency_id = %s
            """, (movie_id, agency_id))
            if not cursor.fetchone():
                return jsonify({"error": "Movie not found or does not belong to your agency"}), 404

            query = """INSERT INTO screenings (movie_id, screen_id, start_time, end_time, price)
                       VALUES (%s, %s, %s, %s, %s)"""
            cursor.execute(query, (movie_id, screen_id, start_time, end_time, price))
            connection.commit()
            return jsonify({"message": "Screening added successfully!", "screening_id": cursor.lastrowid}), 201

        else: # GET request
            theater_id = request.args.get('theater_id', type=int) # Optional filter
            if theater_id:
                # Verify theater ownership
                cursor.execute("SELECT theater_id FROM theaters WHERE theater_id = %s AND agency_id = %s", (theater_id, agency_id))
                if not cursor.fetchone():
                    return jsonify({"error": "Theater not found or does not belong to your agency"}), 403

                query = """SELECT scr.screening_id, m.title AS movie_title, s.screen_number, scr.start_time, scr.end_time, scr.price
                           FROM screenings scr
                           JOIN movies m ON scr.movie_id = m.movie_id
                           JOIN screens s ON scr.screen_id = s.screen_id
                           WHERE s.theater_id = %s"""
                cursor.execute(query, (theater_id,))
            else:
                # Get all screenings for the agency's theaters
                query = """SELECT scr.screening_id, m.title AS movie_title, s.screen_number, t.name as theater_name, scr.start_time, scr.end_time, scr.price
                           FROM screenings scr
                           JOIN movies m ON scr.movie_id = m.movie_id
                           JOIN screens s ON scr.screen_id = s.screen_id
                           JOIN theaters t ON s.theater_id = t.theater_id
                           WHERE t.agency_id = %s"""
                cursor.execute(query, (agency_id,))
            screenings_data = cursor.fetchall()
            return jsonify(screenings_data), 200

    except Exception as e:
        if connection and connection.is_connected():
            connection.rollback()
        return jsonify({"error": f"Error processing screening request: {e}"}), 500


@app.route('/agency/screenings/<int:screening_id>', methods=['DELETE'])
@login_required
def agency_delete_screening(screening_id):
    connection = None
    cursor = None
    try:
        connection = get_db_connection()
        cursor = connection.cursor()
        agency_id = session['agency_id']

        # Verify screening ownership through screen and theater ownership
        cursor.execute("""SELECT scr.screening_id FROM screenings scr
                          JOIN screens s ON scr.screen_id = s.screen_id
                          JOIN theaters t ON s.theater_id = t.theater_id
                          WHERE scr.screening_id = %s AND t.agency_id = %s""",
                       (screening_id, agency_id))
        if not cursor.fetchone():
            return jsonify({"error": "Screening not found or you don't have permission to delete it"}), 404

        # Delete associated bookings first
        cursor.execute("DELETE FROM bookings WHERE screening_id = %s", (screening_id,))
        connection.commit()

        # Delete the screening
        cursor.execute("DELETE FROM screenings WHERE screening_id = %s", (screening_id,))
        connection.commit()

        return jsonify({"message": "Screening and associated bookings deleted successfully!"}), 200

    except Exception as e:
        if connection:
            connection.rollback()
        return jsonify({"error": f"Error deleting screening: {e}"}), 500

@app.route('/movies', methods=['GET'])
def get_all_movies():
    connection = None
    cursor = None
    try:
        connection = get_db_connection()
        cursor = connection.cursor(dictionary=True)
        cursor.execute("SELECT * FROM movies ORDER BY title")
        movies = cursor.fetchall()
        return jsonify(movies), 200
    except Exception as e:
        return jsonify({"error": f"Error fetching all movies: {e}"}), 500


@app.route('/movies/by_city/<int:city_id>', methods=['GET'])
def get_movies_by_city(city_id):
    connection = None
    cursor = None
    try:
        connection = get_db_connection()
        cursor = connection.cursor(dictionary=True)

        # Check if city_id is valid
        cursor.execute("SELECT city_id FROM cities WHERE city_id = %s", (city_id,))
        if not cursor.fetchone():
            return jsonify({"error": "Invalid city_id provided"}), 400

        query = """
            SELECT
                m.movie_id, m.title, m.description, m.release_date, m.genre, m.duration_minutes, m.poster_url
            FROM movies m
            JOIN screenings scr ON m.movie_id = scr.movie_id
            JOIN screens s ON scr.screen_id = s.screen_id
            JOIN theaters t ON s.theater_id = t.theater_id
            WHERE t.city_id = %s
            GROUP BY m.movie_id, m.title, m.description, m.release_date, m.genre, m.duration_minutes, m.poster_url
            ORDER BY m.title
        """
        cursor.execute(query, (city_id,))
        movies = cursor.fetchall()

        # For each movie, find its screenings in the given city
        for movie in movies:
            screenings_query = """
                SELECT
                    t.theater_id, t.name AS theater_name, t.address AS theater_address,
                    s.screen_id, s.screen_number, s.capacity,
                    scr.screening_id, scr.start_time, scr.end_time, scr.price
                FROM screenings scr
                JOIN screens s ON scr.screen_id = s.screen_id
                JOIN theaters t ON s.theater_id = t.theater_id
                WHERE t.city_id = %s AND scr.movie_id = %s
                ORDER BY scr.start_time
            """
            cursor.execute(screenings_query, (city_id, movie['movie_id']))
            movie['screenings'] = cursor.fetchall()

        return jsonify(movies), 200

    except Exception as e:
        return jsonify({"error": f"Error fetching movies by city: {e}"}), 500


@app.route('/screenings/<int:screening_id>/booked_seats', methods=['GET'])
def get_booked_seats(screening_id):
    connection = None
    cursor = None
    try:
        connection = get_db_connection()
        cursor = connection.cursor(dictionary=True)
        cursor.execute("SELECT seat_number FROM bookings WHERE screening_id = %s", (screening_id,))
        booked_seats = [row['seat_number'] for row in cursor.fetchall()]
        return jsonify(booked_seats), 200
    except Exception as e:
        return jsonify({"error": f"Error fetching booked seats: {e}"}), 500


@app.route('/bookings', methods=['POST'])
@user_login_required
def create_booking():
    connection = None
    cursor = None
    try:
        data = request.get_json()
        user_id = session['user_id']
        screening_id = data.get('screening_id')
        seats = data.get('seats')

        if not screening_id or not seats:
            return jsonify({"error": "Missing screening_id, or seats"}), 400

        connection = get_db_connection()
        cursor = connection.cursor()

        insert_query = "INSERT INTO bookings (user_id, screening_id, seat_number) VALUES (%s, %s, %s)"
        for seat_number in seats:
            cursor.execute("SELECT booking_id FROM bookings WHERE screening_id = %s AND seat_number = %s", (screening_id, seat_number))
            if cursor.fetchone():
                connection.rollback()
                return jsonify({"error": f"Seat {seat_number} is already booked"}), 409
            cursor.execute(insert_query, (user_id, screening_id, seat_number))

        connection.commit()
        return jsonify({"message": "Booking created successfully!"}), 201

    except Exception as e:
        if connection:
            connection.rollback()
        return jsonify({"error": f"Error creating booking: {e}"}), 500


@app.route('/bookings/<int:booking_id>', methods=['DELETE'])
@user_login_required
def cancel_booking(booking_id):
    connection = None
    cursor = None
    try:
        connection = get_db_connection()
        cursor = connection.cursor()
        user_id = session['user_id']

        cursor.execute("SELECT booking_id FROM bookings WHERE booking_id = %s AND user_id = %s", (booking_id, user_id))
        if not cursor.fetchone():
            return jsonify({"error": "Booking not found or you don't have permission"}), 404

        cursor.execute("DELETE FROM bookings WHERE booking_id = %s", (booking_id,))
        connection.commit()

        return jsonify({"message": "Booking canceled successfully!"}), 200

    except Exception as e:
        if connection:
            connection.rollback()
        return jsonify({"error": f"Error canceling booking: {e}"}), 500


@app.route('/user/bookings', methods=['GET'])
@user_login_required
def get_user_bookings():
    connection = None
    cursor = None
    try:
        connection = get_db_connection()
        cursor = connection.cursor(dictionary=True)
        user_id = session['user_id']

        query = """
            SELECT
                b.booking_id, b.seat_number, b.booking_time,
                scr.start_time, scr.price,
                m.title as movie_title, m.poster_url,
                t.name as theater_name
            FROM bookings b
            JOIN screenings scr ON b.screening_id = scr.screening_id
            JOIN movies m ON scr.movie_id = m.movie_id
            JOIN screens s ON scr.screen_id = s.screen_id
            JOIN theaters t ON s.theater_id = t.theater_id
            WHERE b.user_id = %s
            ORDER BY b.booking_time DESC
        """
        cursor.execute(query, (user_id,))
        bookings = cursor.fetchall()
        return jsonify(bookings), 200

    except Exception as e:
        return jsonify({"error": f"Error fetching user bookings: {e}"}), 500


if __name__ == '__main__':
    app.run(debug=True)