import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { rupees } from "../format";
import { type Group, SEAT_TYPES } from "../seats";

/** A detail with its icon, such as a place or a time. */
export const Fact = ({ icon: Icon, children }: { icon: LucideIcon; children: ReactNode }) => (
  <span className="flex min-w-0 items-start gap-2">
    <Icon className="mt-[0.2em] size-4 shrink-0" aria-hidden="true" />
    <span className="min-w-0">{children}</span>
  </span>
);

export const SeatChips = ({ seats }: { seats: string[] }) => (
  <ul className="flex flex-wrap gap-1.5">
    {seats.map((seat) => (
      <li key={seat} className="rounded-md bg-link/12 px-2.5 py-0.5 text-sm font-medium">
        {seat}
      </li>
    ))}
  </ul>
);

/** What each type of seat adds to the price. */
export const Bill = ({ groups }: { groups: Group[] }) => (
  <ul className="space-y-2 text-sm">
    {groups.map(({ category, price, seats, total }) => (
      <li key={category + price} className="flex justify-between gap-4">
        <span>{SEAT_TYPES[category].name}, {seats.length} × {rupees(price)}</span>
        <span>{rupees(total)}</span>
      </li>
    ))}
  </ul>
);
