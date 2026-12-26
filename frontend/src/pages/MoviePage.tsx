import { useQuery } from "@tanstack/react-query";
import { Calendar, ChevronLeft, Clock } from "lucide-react";
import { Link, useParams, useSearchParams } from "react-router";
import { type MovieDetails, queries } from "../api";
import { useCity, useCityName } from "../city";
import { Backdrop } from "../components/backdrop";
import { Badge } from "../components/badge";
import { Button } from "../components/button";
import { Card } from "../components/card";
import { Reviews } from "../components/reviews";
import { cn } from "../cn";
import { languagesOf } from "../filters";
import { dayParts, longDate, nowInIndia, rupees, time, version } from "../format";
import { Poster } from "../Poster";
import { Loaded, PageTitle } from "../ui";

export function MoviePage() {
  const { movieId = "" } = useParams();
  const { cityId } = useCity();
  const movie = useQuery(queries.movie(movieId, cityId));
  return (
    <Loaded page query={movie}>
      {(data) => (
        <>
          <section className="dark relative flex min-h-80 items-end bg-background text-foreground md:min-h-[26rem]">
            <Backdrop movie={data} />
            <div className="relative container mx-auto flex max-w-6xl items-end gap-8 px-4 pt-20 pb-8">
              <Button variant="ghost" className="absolute! top-4 left-4 min-h-10 bg-black/40" asChild>
                <Link to="/">
                  <ChevronLeft /> All movies
                </Link>
              </Button>
              <div className="hidden w-52 shrink-0 overflow-hidden rounded-lg border border-white/20 shadow-2xl shadow-black md:block">
                <Poster movie={data} />
              </div>
              <div className="min-w-0 space-y-3">
                <div className="flex flex-wrap gap-2">
                  {[...languagesOf({ ...data, languages: onSale(data, "language") }), ...onSale(data, "format"), data.genre].filter(Boolean).map((fact) => (
                    <Badge key={fact} className="bg-white/15 text-white">{fact}</Badge>
                  ))}
                </div>
                <PageTitle title={data.title} className="text-3xl md:text-4xl lg:text-5xl">{data.title}</PageTitle>
                <p className="flex flex-wrap gap-x-5 gap-y-1 text-foreground/90">
                  {data.duration_minutes && (
                    <span className="flex items-center gap-1.5">
                      <Clock className="size-4" aria-hidden="true" /> {data.duration_minutes} min
                    </span>
                  )}
                  {data.release_date && (
                    <span className="flex items-center gap-1.5">
                      <Calendar className="size-4" aria-hidden="true" /> {longDate(data.release_date)}
                    </span>
                  )}
                </p>
              </div>
            </div>
          </section>
          <div className="container mx-auto max-w-6xl space-y-8 px-4 py-8">
            {data.description && (
              <section>
                <h2 className="mb-2 text-xl font-semibold">About the movie</h2>
                <p className="max-w-3xl text-muted-foreground">{data.description}</p>
              </section>
            )}
            <Showtimes movie={data} />
            <Reviews key={data.movie_id} movieId={data.movie_id} title={data.title} />
          </div>
        </>
      )}
    </Loaded>
  );
}

/** The different languages or formats this movie is shown in. */
const onSale = (movie: MovieDetails, detail: "language" | "format") =>
  [...new Set(movie.screenings.map((show) => show[detail]))].filter((value) => value !== null).sort();

function Showtimes({ movie }: { movie: MovieDetails }) {
  const cityName = useCityName();
  const [params, setParams] = useSearchParams();
  const versions = [...new Set(movie.screenings.map(version))].sort();
  const wantedVersion = params.get("version") ?? "";
  const chosenVersion = versions.includes(wantedVersion) ? wantedVersion : "";
  const shows = movie.screenings.filter((show) => !chosenVersion || version(show) === chosenVersion);
  const choose = (name: string, value: string) =>
    setParams(
      (current) => {
        if (value) current.set(name, value);
        else current.delete(name);
        return current;
      },
      { replace: true },
    );
  const days = [...new Set(shows.map((show) => show.start_time.slice(0, 10)))];
  if (days.length === 0) {
    const upcoming = movie.release_date && movie.release_date > nowInIndia();
    return (
      <Card className="flex flex-col items-center gap-3 px-4 py-14 text-center">
        <Calendar className={cn("size-12", upcoming ? "text-amber-500" : "text-muted-foreground")} aria-hidden="true" />
        <h2 className="text-xl font-semibold">{upcoming ? "Coming soon" : `No shows in ${cityName}`}</h2>
        <p className="text-muted-foreground">
          {upcoming
            ? `Coming on ${longDate(movie.release_date!)}. Showtimes are not on sale yet.`
            : "No upcoming shows here. Try another city at the top."}
        </p>
      </Card>
    );
  }
  const wanted = params.get("day") ?? "";
  const day = days.includes(wanted) ? wanted : days[0]!;
  const theaters = [...Map.groupBy(shows.filter((show) => show.start_time.startsWith(day)), (show) => show.theater_id).values()];
  return (
    <>
      {versions.length > 1 && (
        <section>
          <h2 className="mb-3 text-xl font-semibold">Format and language</h2>
          <div role="group" aria-label="Format and language" className="flex flex-wrap gap-2">
            {["", ...versions].map((option) => (
              <Button
                key={option}
                variant={option === chosenVersion ? "default" : "outline"}
                aria-pressed={option === chosenVersion}
                className="min-h-11 md:min-h-10"
                onClick={() => choose("version", option)}
              >
                {option || "All"}
              </Button>
            ))}
          </div>
        </section>
      )}
      <section>
        <h2 className="mb-3 text-xl font-semibold">Select a date</h2>
        <div role="group" aria-label="Day" className="-mx-4 flex gap-2 overflow-x-auto px-4 py-1 [scrollbar-width:none]">
          {days.map((option) => {
            const { name, date } = dayParts(option);
            return (
              <Button
                key={option}
                data-testid="day"
                variant={option === day ? "default" : "outline"}
                aria-pressed={option === day}
                className="h-auto min-w-20 shrink-0 flex-col gap-0.5 py-2.5"
                onClick={() => choose("day", option)}
              >
                <span className="text-xs">{name}</span>
                <span className="text-base font-bold">{date}</span>
              </Button>
            );
          })}
        </div>
      </section>
      <section>
        <h2 className="mb-3 text-xl font-semibold">Showtimes in {cityName}</h2>
        <ul className="space-y-4">
          {theaters.map((theaterShows) => {
            const theater = theaterShows[0]!;
            return (
              <li key={theater.theater_id}>
                <Card className="flex flex-col gap-4 p-4 md:flex-row md:items-center md:p-6">
                  <div className="min-w-0 flex-1">
                    <h3 className="text-lg font-semibold">{theater.theater_name}</h3>
                    <p className="text-sm text-muted-foreground">{theater.theater_address}, {theater.city_name}</p>
                  </div>
                  <ul className="flex flex-wrap gap-2 md:max-w-[60%] md:justify-end">
                    {theaterShows.map((show) => (
                      <li key={show.screening_id}>
                        <Showtime show={show} />
                      </li>
                    ))}
                  </ul>
                </Card>
              </li>
            );
          })}
        </ul>
      </section>
    </>
  );
}

const TIME = "flex min-w-28 flex-col items-center rounded-md border px-4 py-2 text-center";

function Showtime({ show }: { show: MovieDetails["screenings"][number] }) {
  if (show.seats_left <= 0) {
    return (
      <div className={cn(TIME, "border-red-500/30 bg-red-500/15")}>
        <span className="font-semibold">{time(show.start_time)}</span>
        <span className="text-xs">{version(show)}</span>
        <span className="text-xs">Sold out</span>
      </div>
    );
  }
  return (
    <Link
      data-testid="showtime"
      to={`/shows/${show.screening_id}`}
      className={cn(
        TIME,
        "border-input transition-colors hover:border-green-700 hover:bg-green-700 hover:text-white focus-visible:ring-2 focus-visible:ring-link focus-visible:outline-none",
      )}
    >
      <strong className="font-semibold">{time(show.start_time)}</strong>
      <span className="text-xs">{version(show)}</span>
      <span className="text-xs">
        {Object.keys(show.prices).length > 1 && "From "}
        {rupees(show.from_price)}, Screen {show.screen_number}
      </span>
      {show.seats_left <= 10 && <span className="text-xs font-medium">Only {show.seats_left} left</span>}
      <span className="sr-only">, {longDate(show.start_time)}</span>
    </Link>
  );
}
