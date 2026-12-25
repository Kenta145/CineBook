import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Film } from "lucide-react";
import { Link, useSearchParams } from "react-router";
import { FORMATS, type Movie, type MovieSummary, queries } from "../api";
import { useCity, useCityName } from "../city";
import { Button } from "../components/button";
import { Featured, FeaturedLoading } from "../components/featured";
import { FilterBar } from "../components/filter-bar";
import { MovieGrid } from "../components/movie-card";
import { MovieRow, MovieRowLoading } from "../components/movie-row";
import { SearchBox } from "../components/search-box";
import { TheaterSection } from "../components/theater-section";
import { allDays, allGenres, datesFor, filterMovies, themes } from "../filters";
import { plural } from "../format";
import { Loaded, PageTitle } from "../ui";

export function MoviesPage() {
  const { cityId } = useCity();
  const cityName = useCityName();
  const nowShowing = useQuery(queries.movies(cityId));
  const comingSoon = useQuery(queries.comingSoon(cityId));
  const [params, setParams] = useSearchParams();
  const read = (name: string) => params.get(name) ?? "";
  const set = (name: string, value: string) =>
    setParams(
      (current) => {
        if (value) current.set(name, value);
        else current.delete(name);
        return current;
      },
      { replace: true },
    );

  const now = nowShowing.data ?? [];
  const soon = comingSoon.data ?? [];
  const filters = {
    search: read("q"),
    genre: read("genre"),
    language: read("language"),
    format: read("format"),
    days: datesFor(read("day")),
  };
  const view = read("view"); // "now" or "soon" after pressing See all
  const browsing = !view && !filters.search && !filters.genre && !filters.language && !filters.format && !filters.days;
  // Keep a chosen genre visible even when this city has nothing for it.
  const genres = [...new Set([...allGenres([...now, ...soon]), filters.genre])].filter(Boolean).sort();
  // Almost every movie has 2D shows, so only the others help to choose.
  const formats = FORMATS.filter((name) => name !== "2D" && (filters.format === name || now.some((m) => m.formats.includes(name))));

  return (
    <>
      <PageTitle title="Movies" className="sr-only">
        Movies in {cityName}
      </PageTitle>
      {/* The banner steps aside while filtering, so results are visible at once. */}
      {browsing &&
        (nowShowing.isPending ? <FeaturedLoading /> : now.length > 0 && <Featured key={cityId} movies={now.slice(0, 5)} />)}
      <div className="container mx-auto space-y-10 px-4 py-6 md:space-y-14 md:py-8">
        <div className="space-y-4">
          <SearchBox className="md:hidden" />
          <FilterBar day={read("day")} genre={filters.genre} days={allDays(now)} genres={genres} format={filters.format} formats={formats} set={set} />
        </div>
        {nowShowing.isPending ? (
          <MovieRowLoading />
        ) : (
          <Loaded query={nowShowing}>
            {() =>
              browsing ? (
                <Rows now={now} soon={soon} cityName={cityName} />
              ) : (
                <Results
                  now={view === "soon" ? [] : filterMovies(now, filters)}
                  // Days and formats belong to shows, which upcoming movies do not have yet.
                  soon={view === "now" || filters.days || filters.format ? [] : filterMovies(soon, filters)}
                  days={filters.days}
                />
              )
            }
          </Loaded>
        )}
        {browsing && <TheaterSection />}
      </div>
    </>
  );
}

function Rows({ now, soon, cityName }: { now: MovieSummary[]; soon: Movie[]; cityName: string }) {
  return (
    <>
      {now.length > 0 ? (
        <MovieRow title="Now showing" all="/?view=now" movies={now} />
      ) : (
        <p className="flex flex-col items-center gap-4 py-8 text-center text-muted-foreground">
          <Film className="size-12" aria-hidden="true" />
          No movies are showing in {cityName} yet.
        </p>
      )}
      {soon.length > 0 && <MovieRow title="Coming soon" all="/?view=soon" movies={soon} />}
      {themes(now).map(({ kind, name }) => (
        <MovieRow
          key={kind + name}
          title={kind === "language" ? `In ${name}` : name}
          all={`/?${kind}=${encodeURIComponent(name)}`}
          movies={filterMovies(now, { search: "", genre: "", language: "", format: "", days: null, [kind]: name })}
        />
      ))}
    </>
  );
}

function Results({ now, soon, days }: { now: MovieSummary[]; soon: Movie[]; days: string[] | null }) {
  const count = now.length + soon.length;
  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Button variant="outline" className="min-h-10" asChild>
          <Link to="/"><ArrowLeft /> All movies</Link>
        </Button>
        <p role="status" className="text-muted-foreground">
          {count > 0 ? `${plural(count, "movie")} found` : "No movie matches all of that. Try fewer filters."}
        </p>
      </div>
      {now.length > 0 && (
        <section>
          <h2 className="mb-4 text-xl font-bold md:text-2xl">Now showing</h2>
          <MovieGrid movies={now} days={days} />
        </section>
      )}
      {soon.length > 0 && (
        <section>
          <h2 className="mb-4 text-xl font-bold md:text-2xl">Coming soon</h2>
          <MovieGrid movies={soon} />
        </section>
      )}
    </div>
  );
}
