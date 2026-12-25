import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router";
import { type Booking, queries, type Refund, remove } from "../api";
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
      <Refunds />
    </>
  );
}

const REASONS: Record<Refund["reason"], string> = {
  customer: "You cancelled this booking",
  theater: "The theater cancelled this show",
  seats: "Someone else got these seats before the payment finished",
};

function Refunds() {
  const { data: refunds } = useQuery({ ...queries.refunds(), refetchOnMount: "always" });
  if (!refunds?.length) return null;
  const now = nowInIndia();
  // A show that will not happen is news, so it is not tucked away.
  const news = refunds.filter((refund) => refund.reason === "theater" && refund.start_time > now);
  const rest = refunds.filter((refund) => !news.includes(refund));
  const list = (items: Refund[]) => (
    <ul className="list">
      {items.map((refund) => (
        <li key={refund.reference} className="list-item">
          <div className="list-text">
            <h3>{refund.movie_title}</h3>
            <p>{REASONS[refund.reason]}. {rupees(refund.amount)} refunded.</p>
            <p className="muted">
              {dateAndTime(refund.start_time)}, {refund.theater_name}, {refund.seats.join(", ")}
            </p>
          </div>
        </li>
      ))}
    </ul>
  );
  return (
    <>
      {news.length > 0 && (
        <section className="note note-error">
          <h2>Cancelled by the theater</h2>
          {list(news)}
        </section>
      )}
      {rest.length > 0 && (
        <details>
          <summary>Refunds ({rest.length})</summary>
          {list(rest)}
        </details>
      )}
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
                explanation={`${booking.movie_title}, ${dateAndTime(booking.start_time)}. This gives up all its seats (${booking.seats.join(", ")}), and ${rupees(booking.total)} is refunded.`}
                action="Cancel booking"
                done="Booking cancelled"
                run={async () => {
                  await remove(`/bookings/${booking.reference}`);
                  await Promise.all([
                    client.invalidateQueries({ queryKey: queries.bookings().queryKey, exact: true }),
                    client.invalidateQueries({ queryKey: queries.refunds().queryKey }),
                  ]);
                }}
              />
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}
