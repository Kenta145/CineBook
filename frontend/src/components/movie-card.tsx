import { Clock } from "lucide-react";
import { Link } from "react-router";
import type { Movie, MovieSummary } from "../api";
import { languagesOf } from "../filters";
import { dayMonth, rupees } from "../format";
import { Poster } from "../Poster";
import { Badge } from "./badge";
import { Rating } from "./stars";

const GRID = "grid grid-cols-2 gap-4 md:grid-cols-3 md:gap-6 lg:grid-cols-4 xl:grid-cols-5";

/** `days` are the dates being browsed, so the card opens on one that has a show. */
export function MovieCard({ movie, days }: { movie: Movie | MovieSummary; days?: string[] | null }) {
  const onSale = "from_price" in movie;
  const languages = languagesOf(movie);
  const special = onSale ? movie.formats.filter((format) => format !== "2D") : [];
  const day = onSale && days?.find((date) => movie.show_dates.includes(date));
  return (
    <Link
      to={`/movies/${movie.movie_id}${day ? `?day=${day}` : ""}`}
      className="movie-card group flex h-full flex-col overflow-hidden rounded-lg border border-card-border bg-card text-card-foreground transition-transform duration-300 focus-visible:ring-2 focus-visible:ring-link focus-visible:outline-none motion-safe:hover:-translate-y-1"
    >
      <div className="relative overflow-hidden">
        <Poster
          movie={movie}
          className="transition-transform duration-300 motion-safe:group-hover:scale-105"
        />
        {/* An extra hint for mouse and keyboard. The whole card is the link. */}
        <div
          aria-hidden="true"
          className="absolute inset-0 flex items-end bg-linear-to-t from-black/80 to-transparent p-4 opacity-0 transition-opacity duration-300 group-hover:opacity-100 group-focus-visible:opacity-100"
        >
          <span className="rounded-md bg-green-700 px-4 py-2 text-sm font-medium text-white">
            {onSale ? "Book now" : "See details"}
          </span>
        </div>
        {/* Placed by a wrapper, because the badge's hover effect sets its own position. */}
        {special.length > 0 && (
          <div className="absolute top-2 left-2 flex gap-1">
            {special.map((format) => <Badge key={format} className="bg-black/75 text-white">{format}</Badge>)}
          </div>
        )}
        {!onSale && (
          <div className="absolute top-2 left-2">
            <Badge className="bg-amber-400 text-black">Coming soon</Badge>
          </div>
        )}
      </div>
      <div className="flex flex-1 flex-col p-3 md:p-4">
        <h3 className="mb-1 line-clamp-2 text-base leading-snug font-semibold">{movie.title}</h3>
        <p className="flex flex-wrap items-center gap-x-3 text-sm text-muted-foreground">
          {onSale && movie.rating !== null && <Rating rating={movie.rating} count={movie.review_count} />}
          {movie.genre && <span>{movie.genre}</span>}
          {movie.duration_minutes && (
            <span className="flex items-center gap-1">
              <Clock className="size-3.5" aria-hidden="true" />
              {movie.duration_minutes} min
            </span>
          )}
        </p>
        <p className="mt-auto flex flex-wrap items-center justify-between gap-1 pt-3 text-xs md:text-sm">
          {languages.length > 0 ? (
            <Badge variant="outline" className="px-2">{languages.length > 2 ? `${languages.length} languages` : languages.join(", ")}</Badge>
          ) : (
            <span />
          )}
          <span className="font-semibold">
            {onSale ? `From ${rupees(movie.from_price)}` : movie.release_date && dayMonth(movie.release_date)}
          </span>
        </p>
      </div>
    </Link>
  );
}

export const MovieGrid = ({ movies, days }: { movies: (Movie | MovieSummary)[]; days?: string[] | null }) => (
  <ul className={GRID}>
    {movies.map((movie) => (
      <li key={movie.movie_id}>
        <MovieCard movie={movie} days={days} />
      </li>
    ))}
  </ul>
);
