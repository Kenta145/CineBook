import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Ticket } from "lucide-react";
import { Fragment, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router";
import { post, queries, type SeatStatus, type ShowDetails } from "../api";
import { cn } from "../cn";
import { Button } from "../components/button";
import { Card } from "../components/card";
import { ShowHeader } from "../components/show-header";
import { plural, rupees } from "../format";
import { MAX_SEATS, SEAT_TYPES, seatRows, TYPE_ORDER } from "../seats";
import { ErrorNote, Loaded } from "../ui";

export function SeatsPage() {
  const { showId = "" } = useParams();
  const show = useQuery(queries.show(showId));
  // Checked again regularly, so seats other people take disappear from the map.
  const seats = useQuery({ ...queries.seats(showId), refetchInterval: 10_000, refetchOnMount: "always" });
  return (
    <Loaded page query={show}>
      {(details) => (
        <>
          <ShowHeader
            show={details}
            title={`Seats for ${details.movie_title}`}
            back={`/movies/${details.movie_id}?day=${details.start_time.slice(0, 10)}`}
          >
            {details.movie_title}
          </ShowHeader>
          <Loaded query={seats}>{(status) => <SeatPicker show={details} status={status} />}</Loaded>
        </>
      )}
    </Loaded>
  );
}

const SEAT = "relative grid aspect-square place-items-center rounded-t-md rounded-b-xs text-xs font-medium text-white";
const CHOSEN = "bg-green-700 ring-2 ring-green-500 dark:ring-green-400";
const TAKEN = "bg-red-500/25 text-foreground/70";

function SeatPicker({ show, status }: { show: ShowDetails; status: SeatStatus }) {
  const showId = String(show.screening_id);
  const navigate = useNavigate();
  const client = useQueryClient();
  const { data: session } = useQuery(queries.session());
  const [params] = useSearchParams();
  // Starts from seats picked before logging in, or seats still held from a moment ago.
  const [picked, setPicked] = useState<string[]>(() => params.get("seats")?.split(",").filter(Boolean) ?? status.yours);
  const [problem, setProblem] = useState("");

  const rows = seatRows(show.capacity);
  const taken = new Set([...status.booked, ...status.held]);
  const typeOf = new Map(rows.flatMap((row, index) => row.seats.map((seat) => [seat, show.rows[index]!] as const)));
  const priceOf = (seat: string) => Number(show.prices[typeOf.get(seat)!]);
  const types = TYPE_ORDER.filter((type) => type in show.prices);
  const cheapest = Math.min(...Object.values(show.prices).map(Number));
  const selected = picked.filter((seat) => typeOf.has(seat) && !taken.has(seat)).slice(0, MAX_SEATS);
  const lost = picked.filter((seat) => taken.has(seat));
  const total = selected.reduce((sum, seat) => sum + priceOf(seat), 0);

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
      <div className="container mx-auto max-w-5xl px-4 pt-6 pb-44">
        <Card className="px-3 py-6 md:px-6">
          <h2 className="mb-6 text-center text-xl font-semibold">Select your seats</h2>
          <div className="mx-auto max-w-lg">
            <div aria-hidden="true" className="mb-10">
              <div className="grid h-8 place-items-center rounded-t-[100%] bg-linear-to-b from-slate-400 to-slate-300 text-xs font-medium text-slate-800 dark:from-slate-600 dark:to-slate-700 dark:text-slate-200">
                Screen
              </div>
              <div className="h-3 bg-linear-to-b from-slate-300 to-transparent dark:from-slate-700" />
            </div>
            <div
              role="group"
              aria-label="Seats, front row first"
              data-testid="seat-map"
              className="space-y-1.5 md:space-y-2"
            >
              {rows.map((row, rowIndex) => {
                const type = show.rows[rowIndex]!;
                const suffix = type === "regular" ? "" : `, ${type}`;
                return (
                  <Fragment key={row.name}>
                    {types.length > 1 && type !== show.rows[rowIndex - 1] && (
                      <p className="pt-3 pb-1 text-center text-xs font-medium text-muted-foreground first:pt-0">
                        {SEAT_TYPES[type].name}, {rupees(show.prices[type]!)}
                      </p>
                    )}
                    <div className="grid grid-cols-[1.25rem_repeat(5,minmax(0,1fr))_0.5rem_repeat(5,minmax(0,1fr))_1.25rem] items-center gap-1 md:gap-2">
                      <span aria-hidden="true" className="text-sm font-medium text-muted-foreground">
                        {row.name}
                      </span>
                      {row.seats.map((seat, index) => (
                        <button
                          key={seat}
                          data-testid="seat"
                          aria-label={`Row ${row.name}, seat ${index + 1}${suffix}${taken.has(seat) ? ", taken" : ""}`}
                          aria-pressed={selected.includes(seat)}
                          disabled={taken.has(seat)}
                          onClick={() => toggle(seat)}
                          className={cn(
                            SEAT,
                            "transition-transform focus-visible:ring-2 focus-visible:ring-link focus-visible:ring-offset-2 focus-visible:ring-offset-card focus-visible:outline-none",
                            index === 5 && "col-start-8", // after the aisle
                            taken.has(seat)
                              ? cn(TAKEN, "cursor-not-allowed")
                              : selected.includes(seat)
                                ? CHOSEN
                                : cn(SEAT_TYPES[type].colour, "hover:bg-green-700 motion-safe:hover:scale-105"),
                          )}
                        >
                          {taken.has(seat) ? "×" : index + 1}
                        </button>
                      ))}
                      <span
                        aria-hidden="true"
                        className="col-start-13 text-right text-sm font-medium text-muted-foreground"
                      >
                        {row.name}
                      </span>
                    </div>
                  </Fragment>
                );
              })}
            </div>
            <ul className="mt-8 flex flex-wrap justify-center gap-x-6 gap-y-3 text-sm">
              {types.map((type) => (
                <li key={type} className="flex items-center gap-2">
                  <i className={cn(SEAT, SEAT_TYPES[type].colour, "size-6")} /> {SEAT_TYPES[type].name} (
                  {rupees(show.prices[type]!)})
                </li>
              ))}
              <li className="flex items-center gap-2">
                <i className={cn(SEAT, CHOSEN, "size-6")} /> Selected
              </li>
              <li className="flex items-center gap-2">
                <i className={cn(SEAT, TAKEN, "size-6 not-italic")}>×</i> Taken
              </li>
            </ul>
          </div>
        </Card>
      </div>
      <div data-testid="summary" className="fixed inset-x-0 bottom-(--tabs-height) z-40 border-t bg-card shadow-lg">
        <div className="container mx-auto max-w-5xl space-y-2 px-4 py-3">
          <ErrorNote error={hold.error ?? (problem || (lost.length > 0 && `Someone else took ${lost.join(", ")}.`))} />
          <div className="flex items-center justify-between gap-4">
            <div role="status" className="flex min-w-0 items-center gap-3">
              <Ticket className="hidden size-5 shrink-0 text-link sm:block" aria-hidden="true" />
              {selected.length > 0 ? (
                <p className="min-w-0 text-sm">
                  <strong className="block text-xl leading-tight">{rupees(total)}</strong>
                  <span className="text-muted-foreground">{plural(selected.length, "seat")}: </span>
                  {selected.join(", ")}
                </p>
              ) : (
                <p className="text-sm text-muted-foreground">
                  Choose your seats, {types.length > 1 ? `from ${rupees(cheapest)}` : `${rupees(cheapest)} each`}
                </p>
              )}
            </div>
            <Button
              size="lg"
              className="min-h-12 shrink-0 px-5"
              disabled={selected.length === 0 || hold.isPending}
              onClick={proceed}
            >
              {session?.user ? "Proceed to payment" : "Log in to book"}
            </Button>
          </div>
        </div>
      </div>
    </>
  );
}
