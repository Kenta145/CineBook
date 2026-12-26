import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Calendar, CircleAlert, Clock, MapPin, QrCode, Ticket } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router";
import { type Booking, queries, type Refund, remove } from "../api";
import { cn } from "../cn";
import { Badge } from "../components/badge";
import { Button } from "../components/button";
import { Card } from "../components/card";
import { Fact, NewTime, SeatChips } from "../components/facts";
import { ReviewButton } from "../components/reviews";
import { Stars } from "../components/stars";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../components/tabs";
import { dateAndTime, longDate, nowInIndia, plural, rupees, time, version } from "../format";
import { Poster } from "../Poster";
import { ConfirmButton, Loaded, PageTitle } from "../ui";

export function TicketsPage() {
  const bookings = useQuery({ ...queries.bookings(), refetchOnMount: "always" });
  const { data: refunds = [] } = useQuery({ ...queries.refunds(), refetchOnMount: "always" });
  const now = nowInIndia();
  // A show that will not happen is news, so it is not left for people to find in a tab.
  const news = refunds.filter((refund) => refund.reason === "theater" && refund.start_time > now);
  return (
    <div className="container mx-auto max-w-5xl space-y-6 px-4 py-6 md:py-10">
      <PageTitle title="My tickets" className="flex items-center gap-3">
        <Ticket className="size-8 text-link" aria-hidden="true" /> My tickets
      </PageTitle>
      {news.length > 0 && (
        <section data-testid="cancelled-shows" className="space-y-2 rounded-lg bg-alarm-soft p-4 text-alarm">
          <h2 className="flex items-center gap-2 font-semibold">
            <CircleAlert className="size-5" aria-hidden="true" /> Cancelled by the theater
          </h2>
          <ul className="space-y-1 text-sm">
            {news.map((refund) => (
              <li key={refund.reference}>
                <strong>{refund.movie_title}</strong>, {dateAndTime(refund.start_time)}. {rupees(refund.amount)} refunded.
              </li>
            ))}
          </ul>
        </section>
      )}
      <Loaded query={bookings}>
        {(all) => {
          const upcoming = all.filter((b) => b.end_time > now).sort((a, b) => a.start_time.localeCompare(b.start_time));
          const past = all.filter((b) => b.end_time <= now);
          return (
            <Tabs defaultValue="upcoming" className="space-y-6">
              <TabsList className="w-full sm:w-auto">
                <TabsTrigger className="flex-1" value="upcoming">Upcoming ({upcoming.length})</TabsTrigger>
                <TabsTrigger className="flex-1" value="past">Past ({past.length})</TabsTrigger>
                <TabsTrigger className="flex-1" value="cancelled">Cancelled ({refunds.length})</TabsTrigger>
              </TabsList>
              <Panel value="upcoming" empty="No upcoming tickets. Book a movie to see your tickets here.">
                {upcoming.map((booking) => <BookingCard key={booking.reference} booking={booking} now={now} />)}
              </Panel>
              <Panel value="past" empty="No past tickets yet.">
                {past.map((booking) => <BookingCard key={booking.reference} booking={booking} now={now} />)}
              </Panel>
              <Panel value="cancelled" empty="No cancelled tickets.">
                {refunds.map((refund) => <RefundCard key={refund.reference} refund={refund} />)}
              </Panel>
            </Tabs>
          );
        }}
      </Loaded>
    </div>
  );
}

function Panel({ value, empty, children }: { value: string; empty: string; children: ReactNode[] }) {
  return (
    <TabsContent value={value} tabIndex={-1}>
      {children.length > 0 ? (
        <ul className="space-y-4">{children}</ul>
      ) : (
        <div className="flex flex-col items-center gap-4 py-14 text-center text-muted-foreground">
          <Ticket className="size-14" aria-hidden="true" />
          <p>{empty}</p>
          {value === "upcoming" && (
            <Button className="min-h-11" asChild>
              <Link to="/">Find a movie</Link>
            </Button>
          )}
        </div>
      )}
    </TabsContent>
  );
}

function BookingCard({ booking, now }: { booking: Booking; now: string }) {
  const client = useQueryClient();
  const isPast = booking.end_time <= now;
  const cancellable = !booking.checked_in_at && booking.start_time > now;
  return (
    <li>
      <Card data-testid="booking" className="flex flex-col overflow-hidden md:flex-row">
        <Link
          to={`/tickets/${booking.reference}`}
          aria-label={`Open ticket ${booking.reference}`}
          className={cn(
            "flex items-center justify-center gap-3 p-4 text-white focus-visible:ring-4 focus-visible:ring-link focus-visible:outline-none focus-visible:ring-inset md:w-36 md:flex-col",
            isPast ? "bg-slate-600" : "bg-linear-to-br from-blue-600 to-blue-900",
          )}
        >
          <QrCode className="size-10 md:size-16" aria-hidden="true" />
          <span className="font-mono text-xs break-all">{booking.reference}</span>
        </Link>
        <div className="flex min-w-0 flex-1 gap-4 p-4 md:p-6">
          <div className="hidden w-20 shrink-0 self-start overflow-hidden rounded-md sm:block">
            <Poster movie={{ ...booking, title: booking.movie_title }} />
          </div>
          <div className="min-w-0 flex-1 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <h2 className="min-w-0 text-lg font-semibold">{booking.movie_title}</h2>
              <Badge variant={isPast || booking.checked_in_at ? "secondary" : "default"}>
                {booking.checked_in_at ? "Used" : isPast ? "Past" : "Upcoming"}
              </Badge>
            </div>
            {!isPast && <NewTime booking={booking} />}
            <div className="grid gap-2 text-sm text-muted-foreground sm:grid-cols-2">
              <Fact icon={MapPin}>{booking.theater_name}</Fact>
              <Fact icon={Calendar}>{longDate(booking.start_time)}</Fact>
              <Fact icon={Clock}>{time(booking.start_time)}</Fact>
              <Fact icon={Ticket}>Screen {booking.screen_number}, {version(booking)}</Fact>
            </div>
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="space-y-1.5">
                <p className="text-sm text-muted-foreground">{booking.seats.length === 1 ? "Seat" : "Seats"}</p>
                <SeatChips seats={booking.seats} />
              </div>
              <p className="text-right">
                <span className="block text-sm text-muted-foreground">Total paid</span>
                <strong className="text-lg">{rupees(booking.total)}</strong>
              </p>
            </div>
            {isPast && (
              <div className="flex flex-wrap items-center justify-end gap-3 border-t pt-4">
                {booking.my_rating && <Stars rating={booking.my_rating} />}
                <ReviewButton
                  movieId={booking.movie_id}
                  title={booking.movie_title}
                  label={booking.my_rating ? "Edit your review" : "Rate this movie"}
                />
              </div>
            )}
            {cancellable && (
              <div className="flex justify-end border-t pt-4">
                <ConfirmButton
                  label="Cancel booking"
                  name={`Cancel booking ${booking.reference}`}
                  question="Cancel this booking?"
                  explanation={`${booking.movie_title}, ${dateAndTime(booking.start_time)}. This gives up ${plural(booking.seats.length, "seat")} (${booking.seats.join(", ")}), and ${rupees(booking.total)} is refunded.`}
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
              </div>
            )}
          </div>
        </div>
      </Card>
    </li>
  );
}

const REASONS: Record<Refund["reason"], string> = {
  customer: "You cancelled this booking",
  theater: "The theater cancelled this show",
  seats: "Someone else got these seats before the payment finished",
};

const RefundCard = ({ refund }: { refund: Refund }) => (
  <li>
    <Card className="space-y-2 p-4 md:p-6">
      <div className="flex items-start justify-between gap-2">
        <h2 className="min-w-0 text-lg font-semibold">{refund.movie_title}</h2>
        <Badge variant="secondary">Refunded</Badge>
      </div>
      <p>{REASONS[refund.reason]}. {rupees(refund.amount)} refunded.</p>
      <p className="text-sm text-muted-foreground">
        {dateAndTime(refund.start_time)}, {refund.theater_name}, {refund.seats.join(", ")}
      </p>
    </Card>
  </li>
);
