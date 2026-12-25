import { useQuery } from "@tanstack/react-query";
import { MapPin } from "lucide-react";
import { Link } from "react-router";
import { queries, type TheaterListing } from "../api";
import { useCity, useCityName } from "../city";
import { dayParts, time } from "../format";
import { Poster } from "../Poster";
import { Card } from "./card";

const MOST = 6;

export function TheaterSection() {
  const { cityId } = useCity();
  const cityName = useCityName();
  const { data: theaters } = useQuery(queries.theatersIn(cityId));
  if (!theaters?.length) return null;
  return (
    <section aria-labelledby="theaters-title">
      <h2 id="theaters-title" className="mb-4 text-xl font-bold md:text-2xl">Theaters in {cityName}</h2>
      <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 md:gap-6 xl:grid-cols-3">
        {theaters.slice(0, MOST).map((theater) => (
          <li key={theater.theater_id}>
            <Theater theater={theater} />
          </li>
        ))}
      </ul>
      {theaters.length > MOST && (
        <p className="mt-4 text-muted-foreground">
          And {theaters.length - MOST} more. Choose your city at the top to see those near you.
        </p>
      )}
    </section>
  );
}

function Theater({ theater }: { theater: TheaterListing }) {
  const shown = theater.movies.slice(0, 4);
  const more = theater.movies.length - shown.length;
  const next = theater.movies[0]!;
  return (
    <Card className="h-full p-4 md:p-5">
      <h3 className="text-lg font-semibold">{theater.name}</h3>
      <p className="mt-1 flex items-start gap-1.5 text-sm text-muted-foreground">
        <MapPin className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        {theater.address}, {theater.city_name}
      </p>
      <p className="mt-3 text-sm">
        Next: <strong className="font-semibold">{next.title}</strong>, {dayParts(next.next_show).name.toLowerCase()} at{" "}
        {time(next.next_show)}
      </p>
      <ul className="mt-3 grid grid-cols-4 gap-2">
        {shown.map((movie) => (
          <li key={movie.movie_id}>
            <Link
              to={`/movies/${movie.movie_id}?day=${movie.next_show.slice(0, 10)}`}
              aria-label={movie.title}
              className="block overflow-hidden rounded-md focus-visible:ring-2 focus-visible:ring-link focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none"
            >
              <Poster movie={movie} />
            </Link>
          </li>
        ))}
      </ul>
      {more > 0 && <p className="mt-2 text-sm text-muted-foreground">and {more} more</p>}
    </Card>
  );
}
