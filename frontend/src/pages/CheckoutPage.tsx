import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { type Booking, post, queries, type ShowDetails } from "../api";
import { countdown, dateAndTime, rupees } from "../format";
import { ErrorNote, Loaded, PageTitle } from "../ui";

export function CheckoutPage() {
  const { showId = "" } = useParams();
  const show = useQuery(queries.show(showId));
  const seats = useQuery({ ...queries.seats(showId), refetchOnMount: "always" });
  return (
    <Loaded query={show}>
      {(details) => (
        <Loaded query={seats}>
          {(status) => (
            <Checkout
              key={details.screening_id}
              show={details}
              seats={status.yours}
              holdEndsAt={seats.dataUpdatedAt + status.seconds_left * 1000}
            />
          )}
        </Loaded>
      )}
    </Loaded>
  );
}

type CheckoutProps = { show: ShowDetails; seats: string[]; holdEndsAt: number };

function Checkout({ show, seats, holdEndsAt }: CheckoutProps) {
  const navigate = useNavigate();
  const client = useQueryClient();
  const secondsLeft = useSecondsUntil(holdEndsAt);
  const seatsPage = `/shows/${show.screening_id}`;

  const book = useMutation({
    mutationFn: () => post<Booking>("/bookings", { screening_id: show.screening_id, seats }),
    onSuccess: (booking) => {
      client.setQueryData(queries.booking(booking.reference).queryKey, booking);
      navigate(`/tickets/${booking.reference}`, { replace: true, state: { isNew: true } });
      client.invalidateQueries({ queryKey: queries.bookings().queryKey, exact: true });
      client.invalidateQueries({ queryKey: queries.seats(String(show.screening_id)).queryKey, refetchType: "none" });
    },
  });

  if (seats.length === 0 || (secondsLeft === 0 && !book.isPending)) {
    return (
      <div className="narrow stack">
        <PageTitle title="Seats released">Your seats are no longer held</PageTitle>
        <p>Seats are held for 5 minutes. They may still be free, so choose them again.</p>
        <Link className="button" to={seatsPage}>
          Choose seats
        </Link>
      </div>
    );
  }
  return (
    <div className="narrow stack">
      <PageTitle title="Confirm booking">Confirm your booking</PageTitle>
      <p>
        Your seats are held for <strong role="timer">{countdown(secondsLeft)}</strong>
      </p>
      <dl className="facts">
        <dt>Movie</dt>
        <dd>{show.movie_title}</dd>
        <dt>When</dt>
        <dd>{dateAndTime(show.start_time)}</dd>
        <dt>Where</dt>
        <dd>
          {show.theater_name}, screen {show.screen_number}
        </dd>
        <dt>Seats</dt>
        <dd>{seats.join(", ")}</dd>
        <dt>Total</dt>
        <dd>
          <strong>{rupees(seats.length * Number(show.price))}</strong>
        </dd>
      </dl>
      <ErrorNote error={book.error} />
      <button className="button" disabled={book.isPending} onClick={() => book.mutate()}>
        Confirm booking
      </button>
      <Link className="button button-quiet" to={seatsPage}>
        Change seats
      </Link>
    </div>
  );
}

function useSecondsUntil(end: number) {
  const left = () => Math.max(0, Math.round((end - Date.now()) / 1000));
  const [, tick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => tick((count) => count + 1), 1000);
    return () => clearInterval(timer);
  }, []);
  return left();
}
