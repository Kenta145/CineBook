import type { Movie } from "./api";
import { addDays, nowInIndia } from "./format";

export type Filters = { search: string; genre: string; language: string; format: string; days: string[] | null };

export const genresOf = (movie: { genre: string | null }) =>
  (movie.genre ?? "")
    .split(/[,/|]/)
    .map((genre) => genre.trim())
    .filter(Boolean);

/** The languages on sale, or the movie's own while it has no shows. */
export const languagesOf = (movie: Movie & { languages?: string[] }) =>
  movie.languages?.length ? movie.languages : movie.language ? [movie.language] : [];

export const allGenres = (movies: Movie[]) => [...new Set(movies.flatMap(genresOf))].sort();

export const allDays = (movies: { show_dates: string[] }[]) =>
  [...new Set(movies.flatMap((movie) => movie.show_dates))].sort();

/** The dates behind a day choice: "today", "tomorrow", "weekend" or one date. */
export function datesFor(choice: string, today = nowInIndia().slice(0, 10)): string[] | null {
  if (!choice) return null;
  if (choice === "today") return [today];
  if (choice === "tomorrow") return [addDays(today, 1)];
  if (choice !== "weekend") return [choice];
  const weekday = new Date(`${today}T12:00:00Z`).getUTCDay(); // 0 is Sunday
  if (weekday === 0) return [today];
  const saturday = addDays(today, 6 - weekday);
  return [saturday, addDays(saturday, 1)];
}

export function filterMovies<M extends Movie & { show_dates?: string[]; languages?: string[]; formats?: string[] }>(
  movies: M[],
  { search, genre, language, format, days }: Filters,
): M[] {
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  return movies.filter((movie) => {
    const text = `${movie.title} ${movie.genre ?? ""} ${languagesOf(movie).join(" ")} ${movie.formats?.join(" ") ?? ""}`.toLowerCase();
    return (
      words.every((word) => text.includes(word)) &&
      (!genre || genresOf(movie).includes(genre)) &&
      (!language || languagesOf(movie).includes(language)) &&
      (!format || movie.formats?.includes(format)) &&
      (!days || days.some((day) => movie.show_dates?.includes(day)))
    );
  });
}

/** Languages and genres with enough movies to fill a row of their own. */
export function themes(movies: Movie[], enough = 3): { kind: "language" | "genre"; name: string }[] {
  const count = (names: string[]) => {
    const counts = new Map<string, number>();
    for (const name of names) counts.set(name, (counts.get(name) ?? 0) + 1);
    return [...counts]
      .filter(([, movieCount]) => movieCount >= enough && movieCount < movies.length)
      .sort(([a, x], [b, y]) => y - x || a.localeCompare(b))
      .map(([name]) => name);
  };
  return [
    ...count(movies.flatMap(languagesOf)).map((name) => ({ kind: "language" as const, name })),
    ...count(movies.flatMap(genresOf)).map((name) => ({ kind: "genre" as const, name })),
  ];
}
