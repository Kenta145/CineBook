import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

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
