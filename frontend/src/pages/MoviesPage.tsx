import { useQuery } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router";
import { queries } from "../api";
import { CitySelect, useCity } from "../city";
import { allDays, allGenres, filterMovies } from "../filters";
import { dayParts, plural, rupees } from "../format";
import { Poster } from "../Poster";
import { Loaded, PageTitle } from "../ui";

export function MoviesPage() {
  const { cityId } = useCity();
  const movies = useQuery(queries.movies(cityId));
  const [params, setParams] = useSearchParams();
  const filters = {
    search: params.get("q") ?? "",
    genre: params.get("genre") ?? "",
    day: params.get("day") ?? "",
  };
  const filtering = Boolean(filters.search || filters.genre || filters.day);
  const set = (name: string, value: string) =>
    setParams(
      (current) => {
        if (value) current.set(name, value);
        else current.delete(name);
        return current;
      },
      { replace: true },
    );

  return (
    <>
      <PageTitle title="Movies">
        Movies in <CitySelect />
      </PageTitle>
      <Loaded query={movies}>
        {(all) => {
          const found = filterMovies(all, filters);
          // Keep a chosen filter visible even when this city has nothing for it.
          const days = [...new Set([...allDays(all), ...(filters.day ? [filters.day] : [])])].sort();
          const genres = [...new Set([...allGenres(all), ...(filters.genre ? [filters.genre] : [])])].sort();
          return (
            <>
              <search className="filters">
                <input
                  type="search"
                  aria-label="Search movies"
                  placeholder="Search by title or genre"
                  value={filters.search}
                  onChange={(event) => set("q", event.target.value)}
                />
                <select aria-label="Day" value={filters.day} onChange={(event) => set("day", event.target.value)}>
                  <option value="">Any day</option>
                  {days.map((day) => {
                    const { name, date } = dayParts(day);
                    return (
                      <option key={day} value={day}>
                        {name}, {date}
                      </option>
                    );
                  })}
                </select>
                <select aria-label="Genre" value={filters.genre} onChange={(event) => set("genre", event.target.value)}>
                  <option value="">Any genre</option>
                  {genres.map((genre) => (
                    <option key={genre}>{genre}</option>
                  ))}
                </select>
              </search>
              <p className="muted" role="status">
                {filtering && found.length > 0 && `${plural(found.length, "movie")} found`}
              </p>
              {found.length > 0 ? (
                <ul className="movie-grid">
                  {found.map((movie) => (
                    <li key={movie.movie_id}>
                      <Link className="movie-card" to={`/movies/${movie.movie_id}${filters.day && `?day=${filters.day}`}`}>
                        <Poster title={movie.title} url={movie.poster_url} />
                        <strong>{movie.title}</strong>
                        <span className="muted">
                          {movie.genre && <>{movie.genre}, </>}
                          {movie.genre ? "from" : "From"} {rupees(movie.from_price)}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="empty stack">
                  <p>
                    {filtering
                      ? "No movie matches all of that. Try fewer filters."
                      : "Nothing is showing here yet. Try another city."}
                  </p>
                  {filtering && (
                    <button className="button button-quiet" onClick={() => setParams({}, { replace: true })}>
                      Clear filters
                    </button>
                  )}
                </div>
              )}
            </>
          );
        }}
      </Loaded>
    </>
  );
}
