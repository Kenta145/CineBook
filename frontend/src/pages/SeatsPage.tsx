import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";
import { post, queries, type SeatStatus, type ShowDetails } from "../api";
import { dateAndTime, plural, rupees } from "../format";
import { MAX_SEATS, seatRows } from "../seats";
import { ErrorNote, Loaded, PageTitle } from "../ui";

export function SeatsPage() {
  const { showId = "" } = useParams();
  const show = useQuery(queries.show(showId));
  // Checked again regularly, so seats other people take disappear from the map.
  const seats = useQuery({ ...queries.seats(showId), refetchInterval: 10_000, refetchOnMount: "always" });
  return (
    <Loaded query={show}>
      {(details) => (
        <>
          <p className="back">
            <Link to={`/movies/${details.movie_id}?day=${details.start_time.slice(0, 10)}`}>Other showtimes</Link>
          </p>
          <PageTitle title={`Seats for ${details.movie_title}`}>{details.movie_title}</PageTitle>
          <p className="muted">
            {dateAndTime(details.start_time)}, {details.theater_name}, screen {details.screen_number}
          </p>
          <Loaded query={seats}>{(status) => <SeatPicker show={details} status={status} />}</Loaded>
        </>
      )}
    </Loaded>
  );
}

function SeatPicker({ show, status }: { show: ShowDetails; status: SeatStatus }) {
  const showId = String(show.screening_id);
  const navigate = useNavigate();
  const client = useQueryClient();
  const { data: session } = useQuery(queries.session());
  const [params] = useSearchParams();
  // Starts from seats picked before logging in, or seats still held from a moment ago.
  const [picked, setPicked] = useState<string[]>(
    () => params.get("seats")?.split(",").filter(Boolean) ?? status.yours,
  );
  const [problem, setProblem] = useState("");

  const rows = seatRows(show.capacity);
  const taken = new Set([...status.booked, ...status.held]);
  const exists = new Set(rows.flatMap((row) => row.seats));
  const selected = picked.filter((seat) => exists.has(seat) && !taken.has(seat)).slice(0, MAX_SEATS);
  const lost = picked.filter((seat) => taken.has(seat));

  const hold = useMutation({
    mutationFn: () => post("/holds", { screening_id: show.screening_id, seats: selected }),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: queries.seats(showId).queryKey });
      navigate(`/shows/${showId}/checkout`);
    },
    onError: () => client.invalidateQueries({ queryKey: queries.seats(showId).queryKey }),
  });

  const toggle = (seat: string) => {
    hold.reset();
    if (selected.includes(seat)) {
      setPicked(selected.filter((other) => other !== seat));
    } else if (selected.length >= MAX_SEATS) {
      setProblem(`One booking can have up to ${MAX_SEATS} seats.`);
      return;
    } else {
      setPicked([...selected, seat]);
    }
    setProblem("");
  };

  const proceed = () => {
    if (session?.user) hold.mutate();
    else navigate(`/login?next=${encodeURIComponent(`/shows/${showId}?seats=${selected.join(",")}`)}`);
  };

  return (
    <>
      <div className="hall">
        <svg className="hall-screen" viewBox="0 0 300 34" aria-hidden="true">
          <path d="M6 28 Q150 -8 294 28" />
          <text x="150" y="32">Screen this way</text>
        </svg>
        <div className="seat-map" role="group" aria-label="Seats, front row first">
          {rows.map((row) => (
            <div className="seat-row" key={row.name}>
              <span className="row-name" aria-hidden="true">
                {row.name}
              </span>
              {row.seats.map((seat, index) => (
                <button
                  key={seat}
                  className="seat"
                  aria-label={`Row ${row.name}, seat ${index + 1}${taken.has(seat) ? ", taken" : ""}`}
                  aria-pressed={selected.includes(seat)}
                  disabled={taken.has(seat)}
                  onClick={() => toggle(seat)}
                >
                  {index + 1}
                </button>
              ))}
            </div>
          ))}
        </div>
        <ul className="legend">
          <li><i className="seat" /> Free</li>
          <li><i className="seat" data-look="selected" /> Yours</li>
          <li><i className="seat" data-look="taken" /> Taken</li>
        </ul>
      </div>
      <div className="action-bar">
        <div className="page action-bar-inner">
          <div>
            <p role="status">
              {selected.length > 0 ? (
                <>
                  <strong>{rupees(selected.length * Number(show.price))}</strong> for{" "}
                  {plural(selected.length, "seat")}: {selected.join(", ")}
                </>
              ) : (
                <>Choose your seats, {rupees(show.price)} each</>
              )}
            </p>
            <ErrorNote error={hold.error ?? (problem || (lost.length > 0 && `Someone else took ${lost.join(", ")}.`))} />
          </div>
          <button className="button" disabled={selected.length === 0 || hold.isPending} onClick={proceed}>
            {session?.user ? "Hold seats" : "Log in to book"}
          </button>
        </div>
      </div>
    </>
  );
}
