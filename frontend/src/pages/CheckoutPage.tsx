import { useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router";
import { type Payment, post, queries, type ShowDetails } from "../api";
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
  const problem = useLocation().state?.problem as string | undefined;
  const secondsLeft = useSecondsUntil(holdEndsAt);
  const seatsPage = `/shows/${show.screening_id}`;

  const pay = useMutation({
    mutationFn: () => post<Payment>("/payments", { screening_id: show.screening_id }),
    onSuccess: (payment) => navigate(`/pay/${payment.reference}`),
  });

  if (seats.length === 0 || (secondsLeft === 0 && !pay.isPending)) {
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
      <PageTitle title="Check your booking">Check your booking</PageTitle>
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
      <ErrorNote error={pay.error ?? problem} />
      <button className="button" disabled={pay.isPending} onClick={() => pay.mutate()}>
        Pay {rupees(seats.length * Number(show.price))}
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
