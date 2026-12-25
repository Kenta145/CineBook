import { useQuery } from "@tanstack/react-query";
import { Calendar, Film, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { useSearchParams } from "react-router";
import { queries } from "../api";
import { useCity, useCityName } from "../city";
import { Button } from "../components/button";
import { Featured, FeaturedLoading } from "../components/featured";
import { MovieGrid, MovieGridLoading } from "../components/movie-card";
import { SearchBox } from "../components/search-box";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../components/tabs";
import { allDays, allGenres, filterMovies } from "../filters";
import { dayParts, plural } from "../format";
import { Loaded, PageTitle } from "../ui";

const SELECT =
  "h-11 min-w-0 flex-1 rounded-md border border-input bg-background px-3 text-sm focus-visible:ring-2 focus-visible:ring-link focus-visible:outline-none md:h-9 md:flex-none";

export function MoviesPage() {
  const { cityId } = useCity();
  const cityName = useCityName();
  const nowShowing = useQuery(queries.movies(cityId));
  const comingSoon = useQuery(queries.comingSoon(cityId));
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") === "soon" ? "soon" : "now";
  const filters = { search: params.get("q") ?? "", genre: params.get("genre") ?? "", day: params.get("day") ?? "" };
  // Days belong to shows, which upcoming movies do not have yet.
  const soonFilters = { ...filters, day: "" };
  const filtering = Boolean(filters.search || filters.genre || (tab === "now" && filters.day));

  const set = (name: string, value: string) =>
    setParams(
      (current) => {
        if (value) current.set(name, value);
        else current.delete(name);
        return current;
      },
      { replace: true },
    );
  const clear = () => setParams(tab === "soon" ? { tab } : {}, { replace: true });

  const all = nowShowing.data ?? [];
  // Keep a chosen filter in its list even when this city has nothing for it.
  const days = [...new Set([...allDays(all), filters.day])].filter(Boolean).sort();
  const genres = [...new Set([...allGenres([...all, ...(comingSoon.data ?? [])]), filters.genre])].filter(Boolean).sort();

  return (
    <>
      <PageTitle title="Movies" className="sr-only">
        Movies in {cityName}
      </PageTitle>
      {/* The banner steps aside while searching, so results are visible at once. */}
      {!filtering && tab === "now" && (
        nowShowing.isPending ? <FeaturedLoading /> : all.length > 0 && <Featured key={cityId} movies={all.slice(0, 5)} />
      )}
      <Tabs
        value={tab}
        onValueChange={(value) => set("tab", value === "soon" ? value : "")}
        className="container mx-auto px-4 py-8 md:py-12"
      >
        <SearchBox className="mb-4 md:hidden" />
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <TabsList className="w-full md:w-auto">
            <TabsTrigger value="now" className="flex-1 justify-center">
              <Film className="size-4" aria-hidden="true" /> Now showing
            </TabsTrigger>
            <TabsTrigger value="soon" className="flex-1 justify-center">
              <Calendar className="size-4" aria-hidden="true" /> Coming soon
            </TabsTrigger>
          </TabsList>
          <div className="flex w-full gap-2 md:w-auto">
            {tab === "now" && (
              <select aria-label="Day" className={SELECT} value={filters.day} onChange={(event) => set("day", event.target.value)}>
                <option value="">Any day</option>
                {days.map((day) => (
                  <option key={day} value={day}>
                    {dayParts(day).name}, {dayParts(day).date}
                  </option>
                ))}
              </select>
            )}
            <select aria-label="Genre" className={SELECT} value={filters.genre} onChange={(event) => set("genre", event.target.value)}>
              <option value="">Any genre</option>
              {genres.map((genre) => (
                <option key={genre}>{genre}</option>
              ))}
            </select>
          </div>
        </div>
        {[
          { name: "now", query: nowShowing, filters, icon: Film, none: `No movies are showing in ${cityName} yet.` },
          { name: "soon", query: comingSoon, filters: soonFilters, icon: Calendar, none: `No upcoming movies in ${cityName} yet.` },
        ].map(({ name, query, filters, icon, none }) => (
          <TabsContent key={name} value={name} tabIndex={-1}>
            {query.isPending ? (
              <MovieGridLoading />
            ) : (
              <Loaded<Parameters<typeof MovieGrid>[0]["movies"]> query={query}>
                {(movies) => {
                  const found = filterMovies(movies, filters);
                  return (
                    <>
                      <p role="status" className={filtering && found.length > 0 ? "mb-4 text-sm text-muted-foreground" : "sr-only"}>
                        {filtering && `${plural(found.length, "movie")} found`}
                      </p>
                      {found.length > 0 ? (
                        <MovieGrid movies={found} day={filters.day} />
                      ) : filtering ? (
                        <Nothing icon={icon} action={<Button variant="outline" onClick={clear}>Clear filters</Button>}>
                          No movie matches all of that. Try fewer filters.
                        </Nothing>
                      ) : (
                        <Nothing icon={icon}>{none}</Nothing>
                      )}
                    </>
                  );
                }}
              </Loaded>
            )}
          </TabsContent>
        ))}
      </Tabs>
    </>
  );
}

function Nothing({ icon: Icon, children, action }: { icon: LucideIcon; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-4 py-16 text-center text-muted-foreground">
      <Icon className="size-12" aria-hidden="true" />
      <p>{children}</p>
      {action && <div className="text-foreground">{action}</div>}
    </div>
  );
}
