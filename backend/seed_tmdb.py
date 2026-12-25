"""Add popular movies from TMDB to the catalog. Needs TMDB_API_KEY in the environment."""
import requests
import mysql.connector
import os

# --- Configuration ---
TMDB_API_KEY = os.environ.get("TMDB_API_KEY")
TMDB_API_URL = "https://api.themoviedb.org/3/movie/popular"
TMDB_IMG_URL_PREFIX = "https://image.tmdb.org/t/p/w500"

DB_HOST = os.environ.get('MYSQL_HOST', 'localhost')
DB_USER = os.environ.get('MYSQL_USER', 'root')
DB_PASSWORD = os.environ.get('MYSQL_PASSWORD', 'root')
DB_NAME = os.environ.get('MYSQL_DB', 'cinema1')

def fetch_movies_from_tmdb(count=10):
    """Fetches a specified number of popular movies from TMDB."""
    print(f"Fetching {count} movies from TMDB...")
    params = {'api_key': TMDB_API_KEY, 'language': 'en-US', 'page': 1}
    try:
        # Added a 10-second timeout for the connection and read
        response = requests.get(TMDB_API_URL, params=params, timeout=10)
        response.raise_for_status()
        movies = response.json().get('results', [])
        print(f"Successfully fetched {len(movies)} movie candidates.")
        return movies[:count]
    except requests.exceptions.ConnectTimeout:
        print("\n--- NETWORK ERROR ---")
        print("Connection to the TMDB API timed out.")
        print("This is likely a network issue. Please check:")
        print("1. Your internet connection.")
        print("2. Your firewall or antivirus settings (ensure Python is not blocked).")
        print("---------------------\n")
        return []
    except requests.exceptions.RequestException as e:
        print(f"An error occurred while fetching from TMDB: {e}")
        return []

def get_db_connection():
    """Establishes a database connection."""
    try:
        connection = mysql.connector.connect(
            host=DB_HOST,
            port=int(os.environ.get('MYSQL_PORT', 3306)),
            user=DB_USER,
            password=DB_PASSWORD,
            database=DB_NAME
        )
        print("Database connection successful.")
        return connection
    except mysql.connector.Error as err:
        print(f"Database connection failed: {err}")
        return None

def seed_database():
    """Fetches movies and seeds them into the local database."""
    movies_to_seed = fetch_movies_from_tmdb(10)
    if not movies_to_seed:
        print("No movies to seed. Exiting.")
        return

    connection = get_db_connection()
    if not connection:
        return

    cursor = connection.cursor()
    
    movie_ids_from_db = []

    print("\n--- Seeding Movies ---")
    for movie_data in movies_to_seed:
        try:
            # 1. Insert movie into the `movies` table if it doesn't exist
            title = movie_data.get('title')
            description = movie_data.get('overview')
            release_date = movie_data.get('release_date') or None
            poster_path = movie_data.get('poster_path')
            poster_url = f"{TMDB_IMG_URL_PREFIX}{poster_path}" if poster_path else None
            
            # For simplicity, we'll just use the first genre ID to get a genre name (in a real app, you'd map this)
            genre = 'N/A' # In a real app, you'd fetch genre names from the /genre/movie/list endpoint
            duration = 120 # TMDB popular list doesn't include duration, so we use a default.
            
            cursor.execute("SELECT movie_id FROM movies WHERE title = %s", (title,))
            existing_movie = cursor.fetchone()

            if existing_movie:
                movie_id = existing_movie[0]
                print(f"Movie '{title}' already exists with ID: {movie_id}.")
            else:
                insert_movie_query = """
                    INSERT INTO movies (title, description, release_date, genre, duration_minutes, poster_url)
                    VALUES (%s, %s, %s, %s, %s, %s)
                """
                cursor.execute(insert_movie_query, (title, description, release_date, genre, duration, poster_url))
                movie_id = cursor.lastrowid
                print(f"Inserted new movie '{title}' with ID: {movie_id}.")
            
            movie_ids_from_db.append(movie_id)

        except mysql.connector.Error as err:
            print(f"Error inserting movie '{movie_data.get('title')}': {err}")

    # 2. Link movies to agencies in the `agency_movies` junction table
    print("\n--- Linking Movies to Agencies ---")
    if movie_ids_from_db:
        # Link all 10 movies to agency 1
        print("Linking 10 movies to Agency ID 1...")
        for movie_id in movie_ids_from_db:
            try:
                cursor.execute("INSERT INTO agency_movies (agency_id, movie_id) VALUES (1, %s)", (movie_id,))
                print(f"  - Linked movie {movie_id} to agency 1.")
            except mysql.connector.errors.IntegrityError:
                print(f"  - Link for movie {movie_id} to agency 1 already exists.")
            except mysql.connector.Error as err:
                print(f"  - Error linking movie {movie_id} to agency 1: {err}")

        # Link the first 5 movies to agency 2
        print("\nLinking first 5 movies to Agency ID 2...")
        for movie_id in movie_ids_from_db[:5]:
            try:
                cursor.execute("INSERT INTO agency_movies (agency_id, movie_id) VALUES (2, %s)", (movie_id,))
                print(f"  - Linked movie {movie_id} to agency 2.")
            except mysql.connector.errors.IntegrityError:
                print(f"  - Link for movie {movie_id} to agency 2 already exists.")
            except mysql.connector.Error as err:
                print(f"  - Error linking movie {movie_id} to agency 2: {err}")
    else:
        print("No movie IDs to link.")

    # Commit all changes and close connection
    print("\nCommitting all changes to the database.")
    connection.commit()
    cursor.close()
    connection.close()
    print("Seeding complete.")

if __name__ == '__main__':
    if not TMDB_API_KEY:
        raise SystemExit('Set TMDB_API_KEY first. Get a key at https://www.themoviedb.org/settings/api')
    seed_database()
