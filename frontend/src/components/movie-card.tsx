import { Clock } from "lucide-react";
import { Link } from "react-router";
import type { Movie, MovieSummary } from "../api";
import { dayMonth, rupees } from "../format";
import { Poster } from "../Poster";
import { Badge } from "./badge";
import { Skeleton } from "./skeleton";

const GRID = "grid grid-cols-2 gap-4 md:grid-cols-3 md:gap-6 lg:grid-cols-4 xl:grid-cols-5";

export function MovieCard({ movie, day = "" }: { movie: Movie | MovieSummary; day?: string }) {
  const onSale = "from_price" in movie;
  return (
    <Link
      to={`/movies/${movie.movie_id}${day && `?day=${day}`}`}
      className="movie-card group block h-full overflow-hidden rounded-md border border-card-border bg-card text-card-foreground transition-transform duration-300 focus-visible:ring-2 focus-visible:ring-link focus-visible:outline-none motion-safe:hover:-translate-y-1"
    >
      <div className="relative overflow-hidden">
        <Poster
          title={movie.title}
          url={movie.poster_url}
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
        {!onSale && (
          <div className="absolute top-2 left-2">
            <Badge className="bg-amber-400 text-black">Coming soon</Badge>
          </div>
        )}
      </div>
      <div className="p-3">
        <h2 className="mb-1 truncate text-sm font-semibold">{movie.title}</h2>
        <p className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
          {movie.genre && <span>{movie.genre}</span>}
          {movie.duration_minutes && (
            <span className="flex items-center gap-1">
              <Clock className="size-3" aria-hidden="true" />
              {movie.duration_minutes} min
            </span>
          )}
        </p>
        <p className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs">
          {movie.language ? <Badge variant="outline">{movie.language}</Badge> : <span />}
          <span className="font-medium">
            {onSale ? `From ${rupees(movie.from_price)}` : movie.release_date && dayMonth(movie.release_date)}
          </span>
        </p>
      </div>
    </Link>
  );
}

export const MovieGrid = ({ movies, day }: { movies: (Movie | MovieSummary)[]; day?: string }) => (
  <ul className={GRID}>
    {movies.map((movie) => (
      <li key={movie.movie_id}>
        <MovieCard movie={movie} day={day} />
      </li>
    ))}
  </ul>
);

export const MovieGridLoading = () => (
  <div role="status" aria-label="Loading movies" className={GRID}>
    {Array.from({ length: 10 }, (_, index) => (
      <div key={index} className="space-y-3">
        <Skeleton className="aspect-[2/3]" />
        <Skeleton className="h-4 w-3/4" />
        <Skeleton className="h-3 w-1/2" />
      </div>
    ))}
  </div>
);
