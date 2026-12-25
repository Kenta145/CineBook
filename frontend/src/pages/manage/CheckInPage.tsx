import { useMutation } from "@tanstack/react-query";
import { CircleCheck, CircleX, type LucideIcon, ScanLine } from "lucide-react";
import { type FormEvent, type ReactNode, useEffect, useRef } from "react";
import { type Booking, post } from "../../api";
import { AgencyHeader } from "../../components/agency-page";
import { Button } from "../../components/button";
import { Card } from "../../components/card";
import { plural } from "../../format";
import { Field, formValues } from "../../ui";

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
    <>
      <AgencyHeader title="Check in tickets" about="Let people in at the door" />
      <div className="max-w-xl space-y-6">
        <Card className="p-4 md:p-6">
          <form ref={form} className="space-y-4" onSubmit={onSubmit}>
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
            <Button size="lg" className="min-h-12 w-full text-base"><ScanLine /> Check in</Button>
          </form>
        </Card>
        <div role="status">
          {ticket && (
            <Verdict icon={CircleCheck} colour="bg-green-800" title={`Let in ${plural(ticket.seats.length, "person").replace("persons", "people")}`}>
              {ticket.movie_title}, {ticket.theater_name}, screen {ticket.screen_number}, seats {ticket.seats.join(", ")}
            </Verdict>
          )}
          {checkIn.error && (
            <Verdict icon={CircleX} colour="bg-red-800" title="Do not let in">
              {checkIn.variables}: {checkIn.error.message}
            </Verdict>
          )}
        </div>
      </div>
    </>
  );
}

type VerdictProps = { icon: LucideIcon; colour: string; title: string; children: ReactNode };

const Verdict = ({ icon: Icon, colour, title, children }: VerdictProps) => (
  <div data-testid="verdict" className={`flex gap-4 rounded-lg p-5 text-white ${colour}`}>
    <Icon className="size-10 shrink-0" aria-hidden="true" />
    <div className="min-w-0">
      <strong className="text-2xl">{title}</strong>
      <p>{children}</p>
    </div>
  </div>
);
