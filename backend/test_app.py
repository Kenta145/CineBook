import unittest
import json
from app import app, get_db_connection

class FlaskAppTests(unittest.TestCase):

    def setUp(self):
        # Create a test client
        self.app = app.test_client()
        self.app.testing = True

        # Ensure the test database is clean before each test
        self.clean_db()

    def tearDown(self):
        # Clean up the test database after each test
        self.clean_db()

    def clean_db(self):
        conn = None
        cursor = None
        try:
            conn = get_db_connection()
            cursor = conn.cursor()
            cursor.execute("DELETE FROM movies")
            conn.commit()
        except Exception as e:
            print(f"Error cleaning database: {e}")
        finally:
            if cursor:
                cursor.close()
            if conn:
                conn.close()

    def test_hello_world(self):
        response = self.app.get('/')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data.decode('utf-8'), 'Hello, World from Flask Backend!')

    def test_test_db_connection(self):
        response = self.app.get('/test_db')
        self.assertEqual(response.status_code, 200)
        self.assertIn('Database connection successful!', response.data.decode('utf-8'))

    def test_add_movie(self):
        movie_data = {
            "title": "Test Movie",
            "description": "A movie for testing.",
            "release_date": "2024-01-01",
            "genre": "Test",
            "duration_minutes": 90
        }
        response = self.app.post('/movies',
                                 data=json.dumps(movie_data),
                                 content_type='application/json')
        self.assertEqual(response.status_code, 201)
        response_data = json.loads(response.data.decode('utf-8'))
        self.assertIn('Movie added successfully!', response_data['message'])
        self.assertIn('movie_id', response_data)

        # Verify the movie was added by trying to fetch it
        response = self.app.get('/movies')
        self.assertEqual(response.status_code, 200)
        movies = json.loads(response.data.decode('utf-8'))
        self.assertEqual(len(movies), 1)
        self.assertEqual(movies[0]['title'], 'Test Movie')

    def test_get_movies_empty(self):
        response = self.app.get('/movies')
        self.assertEqual(response.status_code, 200)
        movies = json.loads(response.data.decode('utf-8'))
        self.assertEqual(len(movies), 0)

    def test_get_movies_with_data(self):
        # Add a movie first
        movie_data = {
            "title": "Another Test Movie",
            "description": "Another movie for testing.",
            "release_date": "2024-02-01",
            "genre": "Drama",
            "duration_minutes": 120
        }
        self.app.post('/movies',
                      data=json.dumps(movie_data),
                      content_type='application/json')

        response = self.app.get('/movies')
        self.assertEqual(response.status_code, 200)
        movies = json.loads(response.data.decode('utf-8'))
        self.assertEqual(len(movies), 1)
        self.assertEqual(movies[0]['title'], 'Another Test Movie')

    def test_add_movie_missing_title(self):
        movie_data = {
            "description": "A movie with missing title.",
            "release_date": "2024-01-01",
            "genre": "Test",
            "duration_minutes": 90
        }
        response = self.app.post('/movies',
                                 data=json.dumps(movie_data),
                                 content_type='application/json')
        self.assertEqual(response.status_code, 400)
        response_data = json.loads(response.data.decode('utf-8'))
        self.assertIn("Missing 'title' in request body.", response_data['error'])

if __name__ == '__main__':
    unittest.main()
