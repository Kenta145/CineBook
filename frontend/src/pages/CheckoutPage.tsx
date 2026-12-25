import { useMutation, useQuery } from "@tanstack/react-query";
import { Clock, CreditCard, Ticket } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router";
import { type DiscountCheck, type Payment, post, queries, type ShowDetails } from "../api";
import { Button } from "../components/button";
import { Card, CardContent, CardHeader } from "../components/card";
import { Bill, DiscountLine, SeatChips } from "../components/facts";
import { DiscountForm } from "../components/discount-form";
import { ShowHeader } from "../components/show-header";
import { countdown, rupees } from "../format";
import { groupSeats, seatRows } from "../seats";
import { Poster } from "../Poster";
import { ErrorNote, Loaded, PageTitle } from "../ui";

export function CheckoutPage() {
  const { showId = "" } = useParams();
  const show = useQuery(queries.show(showId));
  const seats = useQuery({ ...queries.seats(showId), refetchOnMount: "always" });
  return (
    <Loaded page query={show}>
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
  const rowTypes = new Map(seatRows(show.capacity).flatMap((row, index) => row.seats.map((seat) => [seat, show.rows[index]!] as const)));
  const bill = groupSeats(
    seats.map((seat) => {
      const category = rowTypes.get(seat) ?? "regular";
      return { seat, category, price: show.prices[category] ?? "0" };
    }),
  );
  const [discount, setDiscount] = useState<DiscountCheck | null>(null);
  const total = rupees(discount?.total ?? bill.reduce((sum, group) => sum + group.total, 0));

  const pay = useMutation({
    mutationFn: () => post<Payment>("/payments", { screening_id: show.screening_id, code: discount?.code }),
    onSuccess: (payment) => navigate(`/pay/${payment.reference}`),
  });

  if (seats.length === 0 || (secondsLeft === 0 && !pay.isPending)) {
    return (
      <div className="container mx-auto max-w-md px-4 py-12">
        <Card className="flex flex-col items-center gap-4 p-8 text-center">
          <Clock className="size-12 text-muted-foreground" aria-hidden="true" />
          <PageTitle title="Seats released">Your seats are no longer held</PageTitle>
          <p className="text-muted-foreground">Seats are held for 5 minutes. They may still be free, so choose them again.</p>
          <Button className="min-h-11" asChild>
            <Link to={seatsPage}>Choose seats</Link>
          </Button>
        </Card>
      </div>
    );
  }
  return (
    <>
      <ShowHeader show={show} title="Checkout" back={seatsPage}>Checkout</ShowHeader>
      <div className="container mx-auto grid max-w-5xl grid-cols-1 gap-6 px-4 py-6 md:grid-cols-2 md:py-8">
        <Card>
          <CardHeader>
            <h2 className="flex items-center gap-2 text-xl font-semibold">
              <Ticket className="size-5" aria-hidden="true" /> Booking summary
            </h2>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="flex gap-4">
              <div className="w-24 shrink-0 self-start overflow-hidden rounded-md">
                <Poster movie={{ ...show, title: show.movie_title }} />
              </div>
              <div className="min-w-0 space-y-2">
                <h3 className="text-lg font-semibold">{show.movie_title}</h3>
                <p className="text-sm text-muted-foreground">{show.theater_address}, {show.city_name}</p>
              </div>
            </div>
            <div className="space-y-3 border-t pt-5">
              <h3 className="font-medium">Selected seats</h3>
              <SeatChips seats={seats} />
              <Bill groups={bill} />
              {discount && <DiscountLine amount={discount.discount} code={discount.code} />}
            </div>
            <p className="flex justify-between border-t pt-5 text-lg font-semibold">
              <span>Total</span>
              <span>{total}</span>
            </p>
          </CardContent>
        </Card>
        <Card className="self-start">
          <CardHeader>
            <h2 className="flex items-center gap-2 text-xl font-semibold">
              <CreditCard className="size-5" aria-hidden="true" /> Payment
            </h2>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="flex items-center gap-3 rounded-md bg-muted p-3">
              <Clock className="size-5 shrink-0 text-link" aria-hidden="true" />
              <span>
                Your seats are held for <strong role="timer" className="tabular-nums">{countdown(secondsLeft)}</strong>
              </span>
            </p>
            <p className="flex items-start gap-3 rounded-md bg-green-600/10 p-3">
              <Ticket className="mt-0.5 size-5 shrink-0 text-green-700 dark:text-green-400" aria-hidden="true" />
              <span>
                <strong className="font-medium">Your ticket is ready at once</strong>
                <span className="block text-sm text-muted-foreground">You get a QR code to show at the entrance.</span>
              </span>
            </p>
            <DiscountForm
              showId={show.screening_id}
              applied={discount}
              onChange={(check) => {
                setDiscount(check);
                pay.reset();
              }}
            />
            <ErrorNote error={pay.error ?? problem} />
            <Button size="lg" className="min-h-12 w-full text-base" disabled={pay.isPending} onClick={() => pay.mutate()}>
              <CreditCard /> Pay {total}
            </Button>
            <Button variant="outline" className="min-h-11 w-full" asChild>
              <Link to={seatsPage}>Change seats</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    </>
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
