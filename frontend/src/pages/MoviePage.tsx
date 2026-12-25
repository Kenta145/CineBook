import { useQuery } from "@tanstack/react-query";
import { Link, useParams, useSearchParams } from "react-router";
import { queries, type Show } from "../api";
import { CitySelect, useCity } from "../city";
import { dayParts, longDate, nowInIndia, rupees, time } from "../format";
import { Poster } from "../Poster";
import { Loaded, PageTitle } from "../ui";

export function MoviePage() {
  const { movieId = "" } = useParams();
  const { cityId } = useCity();
  const movie = useQuery(queries.movie(movieId, cityId));
  return (
    <Loaded query={movie}>
      {(data) => (
        <div className="movie-layout">
          <div className="movie-poster">
            <Poster title={data.title} url={data.poster_url} />
          </div>
          <div className="stack">
            <PageTitle title={data.title}>{data.title}</PageTitle>
            <p className="muted">
              {[data.genre, data.language, data.duration_minutes && `${data.duration_minutes} minutes`].filter(Boolean).join(", ")}
            </p>
            {data.description && <p className="prose">{data.description}</p>}
            <h2>
              Showtimes in <CitySelect />
            </h2>
            <Showtimes shows={data.screenings} releaseDate={data.release_date} />
          </div>
        </div>
      )}
    </Loaded>
  );
}

function Showtimes({ shows, releaseDate }: { shows: Show[]; releaseDate: string | null }) {
  const [params, setParams] = useSearchParams();
  const days = [...new Set(shows.map((show) => show.start_time.slice(0, 10)))];
  if (days.length === 0) {
    return (
      <p className="empty">
        {releaseDate && releaseDate > nowInIndia()
          ? `Coming on ${longDate(releaseDate)}. Showtimes are not on sale yet.`
          : "No upcoming shows here. Try another city."}
      </p>
    );
  }
  const wanted = params.get("day") ?? "";
  const day = days.includes(wanted) ? wanted : days[0]!;
  const theaters = new Map<number, Show[]>();
  for (const show of shows.filter((show) => show.start_time.startsWith(day))) {
    theaters.set(show.theater_id, [...(theaters.get(show.theater_id) ?? []), show]);
  }
  return (
    <>
      <div className="days" role="group" aria-label="Day">
        {days.map((option) => {
          const { name, date } = dayParts(option);
          return (
            <button
              key={option}
              className="day"
              aria-pressed={option === day}
              onClick={() => setParams({ day: option }, { replace: true })}
            >
              <strong>{name}</strong> {date}
            </button>
          );
        })}
      </div>
      <ul className="theaters">
        {[...theaters.values()].map((theaterShows) => {
          const theater = theaterShows[0]!;
          return (
            <li key={theater.theater_id}>
              <h3>{theater.theater_name}</h3>
              <p className="muted">
                {theater.theater_address}, {theater.city_name}
              </p>
              <div className="times">
                {theaterShows.map((show) => (
                  <Link
                    key={show.screening_id}
                    className="time"
                    to={`/shows/${show.screening_id}`}
                  >
                    <strong>{time(show.start_time)}</strong>
                    <span>{rupees(show.price)}</span>
                    <span className="visually-hidden">
                      {longDate(show.start_time)}, screen {show.screen_number}
                    </span>
                  </Link>
                ))}
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}
