import { useMutation } from "@tanstack/react-query";
import { type FormEvent, useEffect, useRef } from "react";
import { type Booking, post } from "../../api";
import { plural } from "../../format";
import { Field, formValues, PageTitle } from "../../ui";

export function CheckInPage() {
  const form = useRef<HTMLFormElement>(null);
  const focusInput = () => form.current?.querySelector("input")?.focus();
  useEffect(focusInput, []);
  const checkIn = useMutation({
    mutationFn: (reference: string) => post<Booking>("/agency/check-in", { reference }),
  });
  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    checkIn.mutate(formValues(event.currentTarget).reference ?? "");
    event.currentTarget.reset(); // ready for the next scan
    focusInput();
  };
  const ticket = checkIn.data;
  return (
    <div className="narrow stack">
      <PageTitle title="Check in tickets">Check in tickets</PageTitle>
      <form ref={form} className="stack" onSubmit={onSubmit}>
        <Field
          label="Ticket number"
          name="reference"
          placeholder="CB-"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          hint="Type it, or scan the QR code with a connected barcode scanner."
          required
        />
        <button className="button">Check in</button>
      </form>
      <div role="status">
        {ticket && (
          <div className="verdict verdict-yes">
            <strong>Let in {plural(ticket.seats.length, "person").replace("persons", "people")}</strong>
            <p>
              {ticket.movie_title}, {ticket.theater_name}, screen {ticket.screen_number}, seats {ticket.seats.join(", ")}
            </p>
          </div>
        )}
        {checkIn.error && (
          <div className="verdict verdict-no">
            <strong>Do not let in</strong>
            <p>
              {checkIn.variables}: {checkIn.error.message}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
