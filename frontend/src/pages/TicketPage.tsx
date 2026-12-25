import { useQuery } from "@tanstack/react-query";
import { Calendar, Clapperboard, Clock, MapPin, Printer } from "lucide-react";
import { Link, useLocation, useParams } from "react-router";
import { queries } from "../api";
import { Button } from "../components/button";
import { Card } from "../components/card";
import { Fact, NewTime, SeatChips } from "../components/facts";
import { longDate, nowInIndia, rupees, time, version } from "../format";
import { groupSeats, SEAT_TYPES } from "../seats";
import { Loaded, PageTitle } from "../ui";

export function TicketPage() {
  const { reference = "" } = useParams();
  const isNew = Boolean(useLocation().state?.isNew);
  const booking = useQuery(queries.booking(reference));
  return (
    <div className="container mx-auto max-w-3xl space-y-6 px-4 py-6 md:py-10">
      <Loaded query={booking}>
        {(ticket) => (
          <>
            <PageTitle title="Ticket">{isNew ? "You’re booked" : "Your ticket"}</PageTitle>
            <Card data-testid="ticket" className="flex flex-col overflow-hidden md:flex-row print:border-black print:bg-white print:text-black">
              <div className="flex flex-col items-center justify-center gap-3 bg-linear-to-br from-blue-600 to-blue-900 p-6 text-center text-white print:bg-none print:text-black">
                <img
                  src={`/api/bookings/${ticket.reference}/qr.svg`}
                  alt={`QR code for ticket ${ticket.reference}`}
                  width="200"
                  height="200"
                  className="rounded-md bg-white"
                />
                <strong className="font-mono tracking-wider">{ticket.reference}</strong>
                <span className="text-sm">{ticket.checked_in_at ? "This ticket has been used" : "Show this at the entrance"}</span>
              </div>
              <div className="min-w-0 flex-1 space-y-5 p-6">
                <h2 className="text-2xl font-bold text-balance">{ticket.movie_title}</h2>
                {ticket.end_time > nowInIndia() && <NewTime booking={ticket} />}
                <div className="space-y-2 text-muted-foreground print:text-black">
                  <Fact icon={Calendar}>{longDate(ticket.start_time)}</Fact>
                  <Fact icon={Clock}>{time(ticket.start_time)}</Fact>
                  <Fact icon={Clapperboard}>{version(ticket)}</Fact>
                  <Fact icon={MapPin}>
                    {ticket.theater_name}, screen {ticket.screen_number}
                    <br />
                    {ticket.theater_address}
                  </Fact>
                </div>
                <div className="flex flex-wrap items-end justify-between gap-4 border-t pt-5">
                  <div className="space-y-3">
                    {groupSeats(ticket.seat_details).map(({ category, price, seats }) => (
                      <div key={category + price} className="space-y-1.5">
                        <h3 className="text-sm text-muted-foreground print:text-black">
                          {SEAT_TYPES[category].name} {seats.length === 1 ? "seat" : "seats"}
                        </h3>
                        <SeatChips seats={seats} />
                      </div>
                    ))}
                  </div>
                  <p className="text-right">
                    <span className="block text-sm text-muted-foreground print:text-black">Total paid</span>
                    <strong className="text-xl">{rupees(ticket.total)}</strong>
                    {Number(ticket.discount) > 0 && (
                      <span className="block text-sm text-muted-foreground print:text-black">after {rupees(ticket.discount)} off</span>
                    )}
                  </p>
                </div>
              </div>
            </Card>
            <div className="flex flex-wrap gap-3 print:hidden">
              <Button className="min-h-11" asChild>
                <Link to="/tickets">All my tickets</Link>
              </Button>
              <Button variant="outline" className="min-h-11" onClick={() => window.print()}>
                <Printer /> Print or save
              </Button>
            </div>
          </>
        )}
      </Loaded>
    </div>
  );
}
