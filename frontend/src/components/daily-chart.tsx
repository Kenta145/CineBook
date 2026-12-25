import { useState } from "react";
import type { SalesDay } from "../api";
import { cn } from "../cn";
import { dayParts, longDate, plural, rupees } from "../format";
import { niceTop } from "../niceScale";

export function DailyChart({ days }: { days: SalesDay[] }) {
  const [pointed, setPointed] = useState<SalesDay | null>(null);
  const top = niceTop(Math.max(...days.map((day) => Number(day.revenue))));
  const best = days.reduce((a, b) => (Number(b.revenue) > Number(a.revenue) ? b : a));
  const dense = days.length > 45;
  const summary =
    Number(best.revenue) > 0
      ? `Best day: ${longDate(best.date)}, ${rupees(best.revenue)}`
      : "No sales in this period";
  return (
    <figure onPointerLeave={() => setPointed(null)}>
      <figcaption className="mb-4 text-sm text-muted-foreground">
        {pointed
          ? `${longDate(pointed.date)}: ${rupees(pointed.revenue)}, ${plural(pointed.tickets, "ticket")}`
          : summary}
      </figcaption>
      <div role="img" aria-label={`Sales per day. ${summary}. The table below has every day.`} className="flex h-48 gap-3">
        <div className="flex w-16 flex-col justify-between text-xs text-muted-foreground">
          {[top, top / 2, 0].map((value) => (
            <span key={value} className="h-0 leading-0">{rupees(value)}</span>
          ))}
        </div>
        <div className="relative flex-1">
          {[0, 50, 100].map((height) => (
            <span key={height} className="absolute inset-x-0 border-t" style={{ bottom: `${height}%` }} />
          ))}
          <div className="absolute inset-0 flex">
            {days.map((day) => (
              <div
                key={day.date}
                data-testid="chart-day"
                className={cn("flex flex-1 items-end justify-center hover:bg-muted", dense ? "px-[0.5px]" : "px-px")}
                onPointerEnter={() => setPointed(day)}
                onPointerDown={() => setPointed(day)}
              >
                <div
                  className={cn("w-full max-w-6 bg-primary", dense ? "rounded-t-xs" : "rounded-t-sm")}
                  style={{ height: `${(Number(day.revenue) / top) * 100}%` }}
                />
              </div>
            ))}
          </div>
        </div>
      </div>
      <div aria-hidden="true" className="mt-2 ml-19 flex justify-between text-xs text-muted-foreground">
        <span>{dayParts(days[0]!.date).date}</span>
        <span>{dayParts(days[Math.floor(days.length / 2)]!.date).date}</span>
        <span>Today</span>
      </div>
    </figure>
  );
}
