import { CalendarDays } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "../cn";
import { dayParts } from "../format";
import { genreIcon } from "../Poster";

const CHIP =
  "hover-elevate active-elevate-2 inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full border px-4 text-sm font-medium whitespace-nowrap focus-visible:ring-2 focus-visible:ring-link focus-visible:outline-none md:min-h-9 [&_svg]:size-4";
const CHOSEN = "border-primary-border bg-primary text-primary-foreground";

function Chip({ chosen, onChoose, children }: { chosen: boolean; onChoose: () => void; children: ReactNode }) {
  return (
    <button aria-pressed={chosen} onClick={onChoose} className={cn(CHIP, chosen ? CHOSEN : "border-input")}>
      {children}
    </button>
  );
}

const Chips = ({ label, children }: { label: string; children: ReactNode }) => (
  <div role="group" aria-label={label} className="-mx-4 flex gap-2 overflow-x-auto px-4 py-1 [scrollbar-width:none] md:flex-wrap">
    {children}
  </div>
);

const QUICK_DAYS = [
  ["today", "Today"],
  ["tomorrow", "Tomorrow"],
  ["weekend", "This weekend"],
] as const;

type FilterBarProps = {
  day: string;
  genre: string;
  days: string[];
  genres: string[];
  format: string;
  formats: string[];
  set: (name: string, value: string) => void;
};

/** Day, format and genre buttons. Pressing a chosen one again clears it. */
export function FilterBar({ day, genre, days, genres, format, formats, set }: FilterBarProps) {
  const otherDay = day && !QUICK_DAYS.some(([value]) => value === day) ? day : "";
  const dates = otherDay && !days.includes(otherDay) ? [otherDay, ...days] : days;
  return (
    <div className="space-y-2">
      <Chips label="Day">
        {QUICK_DAYS.map(([value, label]) => (
          <Chip key={value} chosen={day === value} onChoose={() => set("day", day === value ? "" : value)}>
            {label}
          </Chip>
        ))}
        <span className={cn(CHIP, "relative p-0", otherDay ? CHOSEN : "border-input")}>
          <CalendarDays className="pointer-events-none absolute left-4" aria-hidden="true" />
          <select
            aria-label="Another day"
            value={otherDay}
            onChange={(event) => set("day", event.target.value)}
            className="h-full min-h-11 cursor-pointer rounded-full bg-transparent pr-3 pl-10 outline-none md:min-h-9 [&>option]:bg-popover [&>option]:text-popover-foreground"
          >
            <option value="">Another day</option>
            {dates.map((date) => (
              <option key={date} value={date}>
                {dayParts(date).name}, {dayParts(date).date}
              </option>
            ))}
          </select>
        </span>
      </Chips>
      {genres.length + formats.length > 0 && (
        <Chips label="Genre and format">
          {formats.map((name) => (
            <Chip key={name} chosen={format === name} onChoose={() => set("format", format === name ? "" : name)}>
              {name}
            </Chip>
          ))}
          {genres.map((name) => {
            const Icon = genreIcon(name);
            return (
              <Chip key={name} chosen={genre === name} onChoose={() => set("genre", genre === name ? "" : name)}>
                <Icon aria-hidden="true" /> {name}
              </Chip>
            );
          })}
        </Chips>
      )}
    </div>
  );
}
