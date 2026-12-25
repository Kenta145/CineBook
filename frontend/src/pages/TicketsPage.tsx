import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router";
import { type Booking, queries, remove } from "../api";
import { dateAndTime, nowInIndia, rupees } from "../format";
import { Poster } from "../Poster";
import { ConfirmButton, Loaded, PageTitle } from "../ui";

export function TicketsPage() {
  const bookings = useQuery({ ...queries.bookings(), refetchOnMount: "always" });
  return (
    <>
      <PageTitle title="My tickets">My tickets</PageTitle>
      <Loaded query={bookings}>
        {(all) => {
          const now = nowInIndia();
          const upcoming = all.filter((b) => b.end_time > now).sort((a, b) => a.start_time.localeCompare(b.start_time));
          const past = all.filter((b) => b.end_time <= now);
          return (
            <>
              {upcoming.length > 0 ? (
                <BookingList bookings={upcoming} now={now} />
              ) : (
                <div className="empty stack">
                  <p>You have no upcoming tickets.</p>
                  <Link className="button" to="/">
                    Find a movie
                  </Link>
                </div>
              )}
              {past.length > 0 && (
                <details>
                  <summary>Past tickets ({past.length})</summary>
                  <BookingList bookings={past} now={now} />
                </details>
              )}
            </>
          );
        }}
      </Loaded>
    </>
  );
}

function BookingList({ bookings, now }: { bookings: Booking[]; now: string }) {
  const client = useQueryClient();
  return (
    <ul className="list">
      {bookings.map((booking) => (
        <li key={booking.reference} className="list-item">
          <div className="thumb">
            <Poster title={booking.movie_title} url={booking.poster_url} />
          </div>
          <div className="list-text">
            <h2>{booking.movie_title}</h2>
            <p>{dateAndTime(booking.start_time)}</p>
            <p className="muted">
              {booking.theater_name}, {booking.seats.length === 1 ? "seat" : "seats"} {booking.seats.join(", ")},{" "}
              {rupees(booking.total)}
            </p>
            <p className="muted">{booking.reference}</p>
          </div>
          <div className="button-row">
            <Link className="button button-small" to={`/tickets/${booking.reference}`} aria-label={`Open ticket ${booking.reference}`}>
              Open ticket
            </Link>
            {!booking.checked_in_at && booking.start_time > now && (
              <ConfirmButton
                label="Cancel"
                about={`booking ${booking.reference}`}
                question="Cancel this booking?"
                explanation={`${booking.movie_title}, ${dateAndTime(booking.start_time)}. This gives up all its seats: ${booking.seats.join(", ")}.`}
                action="Cancel booking"
                done="Booking cancelled"
                run={async () => {
                  await remove(`/bookings/${booking.reference}`);
                  await client.invalidateQueries({ queryKey: queries.bookings().queryKey, exact: true });
                }}
              />
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}
