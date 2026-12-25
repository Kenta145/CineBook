import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useParams } from "react-router";
import { ApiError, type Booking, post, queries } from "../api";
import { rupees } from "../format";
import { ErrorNote, Loaded, PageTitle } from "../ui";

/** Stands in for a payment provider's own page. */
export function PaymentPage() {
  const { reference = "" } = useParams();
  const navigate = useNavigate();
  const client = useQueryClient();
  const payment = useQuery({ ...queries.payment(reference), refetchOnMount: "always" });
  const checkout = `/shows/${payment.data?.screening_id}/checkout`;

  const answer = useMutation({
    mutationFn: (outcome: "approve" | "decline") =>
      post<Booking>(`/payments/${encodeURIComponent(reference)}/simulate`, { outcome }),
    onSuccess: (booking) => {
      client.setQueryData(queries.booking(booking.reference).queryKey, booking);
      client.invalidateQueries({ queryKey: queries.bookings().queryKey, exact: true });
      navigate(`/tickets/${booking.reference}`, { replace: true, state: { isNew: true } });
    },
    onError: (error) => {
      if (error instanceof ApiError && error.status === 402) {
        navigate(checkout, { replace: true, state: { problem: error.message } });
      } else {
        client.invalidateQueries({ queryKey: queries.payment(reference).queryKey });
      }
    },
  });

  return (
    <Loaded query={payment}>
      {({ amount, movie_title, seats, status, screening_id }) => (
        <div className="narrow stack">
          <PageTitle title="Payment">Pay {rupees(amount)}</PageTitle>
          <p className="note">
            <strong>This is a test payment.</strong> No money moves, and you are not asked for card or bank details.
          </p>
          <p>
            {movie_title}, {seats.length === 1 ? "seat" : "seats"} {seats.join(", ")}
          </p>
          <ErrorNote error={answer.error} />
          {status === "pending" ? (
            <>
              <button className="button" disabled={answer.isPending} onClick={() => answer.mutate("approve")}>
                Approve payment
              </button>
              <button
                className="button button-quiet"
                disabled={answer.isPending}
                onClick={() => answer.mutate("decline")}
              >
                Decline payment
              </button>
            </>
          ) : (
            <>
              {!answer.error && !answer.isSuccess && <p>This payment is already finished.</p>}
              <Link className="button" to={status === "paid" || !screening_id ? "/tickets" : `/shows/${screening_id}`}>
                {status === "paid" || !screening_id ? "See my tickets" : "Choose seats again"}
              </Link>
            </>
          )}
        </div>
      )}
    </Loaded>
  );
}
