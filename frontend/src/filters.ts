import type { Movie, MovieSummary } from "./api";

export type Filters = { search: string; genre: string; day: string };

export const genresOf = (movie: { genre: string | null }) =>
  (movie.genre ?? "")
    .split(/[,/|]/)
    .map((genre) => genre.trim())
    .filter(Boolean);

export const allGenres = (movies: Movie[]) => [...new Set(movies.flatMap(genresOf))].sort();

export const allDays = (movies: MovieSummary[]) => [...new Set(movies.flatMap((m) => m.show_dates))].sort();

export function filterMovies<M extends Movie & { show_dates?: string[] }>(movies: M[], { search, genre, day }: Filters): M[] {
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  return movies.filter((movie) => {
    const text = `${movie.title} ${movie.genre ?? ""} ${movie.language ?? ""}`.toLowerCase();
    return (
      words.every((word) => text.includes(word)) &&
      (!genre || genresOf(movie).includes(genre)) &&
      (!day || movie.show_dates?.includes(day))
    );
  });
}
