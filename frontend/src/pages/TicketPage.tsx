import { useQuery } from "@tanstack/react-query";
import { Link, useLocation, useParams } from "react-router";
import { queries } from "../api";
import { dateAndTime, rupees } from "../format";
import { Loaded, PageTitle } from "../ui";

export function TicketPage() {
  const { reference = "" } = useParams();
  const isNew = Boolean(useLocation().state?.isNew);
  const booking = useQuery(queries.booking(reference));
  return (
    <Loaded query={booking}>
      {(ticket) => (
        <div className="narrow stack">
          <PageTitle title="Ticket">{isNew ? "You’re booked" : "Your ticket"}</PageTitle>
          <article className={isNew ? "ticket ticket-new" : "ticket"}>
            <div className="ticket-main">
              <h2>{ticket.movie_title}</h2>
              <p>{dateAndTime(ticket.start_time)}</p>
              <p>
                {ticket.theater_name}, screen {ticket.screen_number}
                <br />
                {ticket.theater_address}
              </p>
              <p className="ticket-seats">
                {ticket.seats.length === 1 ? "Seat" : "Seats"} <strong>{ticket.seats.join(", ")}</strong>
              </p>
              <p>{rupees(ticket.total)}</p>
            </div>
            <div className="ticket-stub">
              <img
                src={`/api/bookings/${ticket.reference}/qr.svg`}
                alt={`QR code for ticket ${ticket.reference}`}
                width="180"
                height="180"
              />
              <strong>{ticket.reference}</strong>
              <span>{ticket.checked_in_at ? "This ticket has been used" : "Show this at the entrance"}</span>
            </div>
          </article>
          <Link className="button button-quiet" to="/tickets">
            All my tickets
          </Link>
        </div>
      )}
    </Loaded>
  );
}
