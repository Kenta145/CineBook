import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FlaskConical } from "lucide-react";
import { Link, useNavigate, useParams } from "react-router";
import { ApiError, type Booking, post, queries } from "../api";
import { Button } from "../components/button";
import { Card } from "../components/card";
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
    <div className="container mx-auto max-w-md px-4 py-8 md:py-12">
      <Loaded query={payment}>
        {({ amount, movie_title, seats, status, screening_id }) => (
          <Card className="space-y-5 p-6">
            <div className="space-y-1 text-center">
              <PageTitle title="Payment">Pay {rupees(amount)}</PageTitle>
              <p className="text-muted-foreground">
                {movie_title}, {seats.length === 1 ? "seat" : "seats"} {seats.join(", ")}
              </p>
            </div>
            <p className="flex items-start gap-3 rounded-md bg-muted p-4 text-sm">
              <FlaskConical className="mt-0.5 size-5 shrink-0 text-link" aria-hidden="true" />
              <span>
                <strong>This is a test payment.</strong> No money moves, and you are not asked for card or bank details.
              </span>
            </p>
            <ErrorNote error={answer.error} />
            {status === "pending" ? (
              <div className="space-y-3">
                <Button size="lg" className="min-h-12 w-full text-base" disabled={answer.isPending} onClick={() => answer.mutate("approve")}>
                  Approve payment
                </Button>
                <Button variant="outline" className="min-h-11 w-full" disabled={answer.isPending} onClick={() => answer.mutate("decline")}>
                  Decline payment
                </Button>
              </div>
            ) : (
              <>
                {!answer.error && !answer.isSuccess && <p className="text-center">This payment is already finished.</p>}
                <Button className="min-h-11 w-full" asChild>
                  <Link to={status === "paid" || !screening_id ? "/tickets" : `/shows/${screening_id}`}>
                    {status === "paid" || !screening_id ? "See my tickets" : "Choose seats again"}
                  </Link>
                </Button>
              </>
            )}
          </Card>
        )}
      </Loaded>
    </div>
  );
}
