import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Calendar, ChevronRight, Film, IndianRupee, type LucideIcon, ScanLine, Store, Ticket, Users } from "lucide-react";
import { type ReactNode, useState } from "react";
import { Link } from "react-router";
import { queries, type Sales } from "../../api";
import { AgencyHeader } from "../../components/agency-page";
import { Card } from "../../components/card";
import { DailyChart } from "../../components/daily-chart";
import { cn } from "../../cn";
import { dateAndTime, longDate, plural, rupees } from "../../format";
import { SEAT_TYPES } from "../../seats";
import { Loaded, selectStyle } from "../../ui";

const PERIODS = [7, 30, 90];

export function DashboardPage() {
  const [days, setDays] = useState(30);
  const sales = useQuery({ ...queries.sales(days), refetchOnMount: "always", placeholderData: keepPreviousData });
  return (
    <>
      <AgencyHeader
        title="Dashboard"
        about="How your theaters are doing"
        action={
          <select aria-label="Period" className={`${selectStyle} w-auto!`} value={days} onChange={(event) => setDays(Number(event.target.value))}>
            {PERIODS.map((period) => (
              <option key={period} value={period}>
                Last {period} days
              </option>
            ))}
          </select>
        }
      />
      <Loaded query={sales}>
        {(report) => (
          <div className="space-y-4 md:space-y-6">
            <Figures report={report} />
            <div className="grid grid-cols-1 gap-4 md:gap-6 xl:grid-cols-[2fr_1fr]">
              <Panel title="Sales by day">
                <DailyChart days={report.days} />
                <details className="mt-4">
                  <summary className="cursor-pointer rounded-sm py-1 text-sm font-medium">Show as a table</summary>
                  <SalesTable
                    first="Day"
                    rows={report.days.filter((day) => day.tickets > 0).reverse().map((day) => [longDate(day.date), day.tickets, day.revenue])}
                  />
                  <p className="mt-2 text-sm text-muted-foreground">Days without sales are left out.</p>
                </details>
              </Panel>
              <QuickActions />
              <Panel title="Sales by movie">
                {report.movies.length > 0 ? (
                  <SalesTable first="Movie" rows={report.movies.map((movie) => [movie.title, movie.tickets, movie.revenue])} />
                ) : (
                  <p className="text-muted-foreground">No sales in this period.</p>
                )}
              </Panel>
              <Panel title="Sales by seat type">
                {report.categories.length > 0 ? (
                  <SalesTable
                    first="Type"
                    rows={report.categories.map((row) => [SEAT_TYPES[row.category].name, row.tickets, row.revenue])}
                  />
                ) : (
                  <p className="text-muted-foreground">No sales in this period.</p>
                )}
              </Panel>
              <Panel title="Latest bookings" wide>
                {report.recent.length > 0 ? (
                  <ul className="divide-y">
                    {report.recent.map((booking, index) => (
                      <li key={index} className="flex justify-between gap-3 py-3 first:pt-0 last:pb-0">
                        <div className="min-w-0">
                          <p className="font-medium">{booking.movie_title}</p>
                          <p className="text-sm text-muted-foreground">
                            {plural(booking.tickets, "ticket")}, booked {dateAndTime(booking.created_at)}
                          </p>
                        </div>
                        <strong className="font-semibold">{rupees(booking.total)}</strong>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-muted-foreground">No bookings yet. They appear here as customers buy tickets.</p>
                )}
              </Panel>
            </div>
            <Panel title="How full the next shows are">
              {report.upcoming.length > 0 ? (
                <ul className="grid gap-x-8 gap-y-5 lg:grid-cols-2">
                  {report.upcoming.map((show) => (
                    <li key={show.screening_id}>
                      <div className="flex justify-between gap-3">
                        <strong className="font-medium">{show.movie_title}</strong>
                        <span className="shrink-0 text-sm">{show.sold} of {show.capacity} seats</span>
                      </div>
                      <progress
                        value={show.sold}
                        max={show.capacity}
                        aria-label={`${show.movie_title}, ${dateAndTime(show.start_time)}, seats sold`}
                        className="my-1.5 block h-2 w-full appearance-none overflow-hidden rounded-full bg-muted [&::-moz-progress-bar]:bg-primary [&::-webkit-progress-bar]:bg-muted [&::-webkit-progress-value]:bg-primary"
                      />
                      <span className="text-sm text-muted-foreground">
                        {dateAndTime(show.start_time)}, {show.theater_name}, screen {show.screen_number}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-muted-foreground">No upcoming shows.</p>
              )}
            </Panel>
          </div>
        )}
      </Loaded>
    </>
  );
}

const Panel = ({ title, children, wide }: { title: string; children: ReactNode; wide?: boolean }) => (
  <Card className={cn("min-w-0 p-4 md:p-6", wide && "xl:col-span-2")}>
    <h2 className="mb-4 text-lg font-semibold">{title}</h2>
    {children}
  </Card>
);

function Figures({ report }: { report: Sales }) {
  const figures: [string, string, LucideIcon, string][] = [
    ["Bookings", String(report.bookings), Ticket, "text-link"],
    ["Sales", rupees(report.revenue), IndianRupee, "text-green-600 dark:text-green-400"],
    ["Seats sold for upcoming shows", `${report.occupancy}%`, Users, "text-blue-600 dark:text-blue-400"],
    ["Upcoming shows", String(report.upcoming_count), Calendar, "text-purple-600 dark:text-purple-400"],
  ];
  return (
    <dl className="grid grid-cols-2 gap-4 md:gap-6 xl:grid-cols-4">
      {figures.map(([label, value, Icon, colour]) => (
        <Card key={label} className="flex flex-col justify-between gap-2 p-4 md:p-6">
          <dt className="flex items-start justify-between gap-2 text-sm font-medium text-muted-foreground">
            {label} <Icon className={`size-4 shrink-0 ${colour}`} aria-hidden="true" />
          </dt>
          <dd className="text-2xl font-bold md:text-3xl">{value}</dd>
        </Card>
      ))}
    </dl>
  );
}

function QuickActions() {
  const actions: [string, string, LucideIcon][] = [
    ["/manage/shows?add", "Add a show", Calendar],
    ["/manage/movies", "Manage movies", Film],
    ["/manage/theaters", "Set up theaters and screens", Store],
    ["/manage/check-in", "Check in tickets", ScanLine],
  ];
  return (
    <Panel title="Quick actions">
      <ul className="space-y-3">
        {actions.map(([to, label, Icon]) => (
          <li key={to}>
            <Link to={to} className="hover-elevate flex min-h-11 items-center gap-3 rounded-md bg-muted px-4 py-2 text-sm font-medium">
              <Icon className="size-5 text-link" aria-hidden="true" />
              <span className="flex-1">{label}</span>
              <ChevronRight className="size-4" aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

function SalesTable({ first, rows }: { first: string; rows: [string, number, string][] }) {
  return (
    <table className="w-full text-sm tabular-nums [&_td]:py-2.5 [&_td]:pl-3 [&_td]:text-right [&_th]:py-2.5 [&_th]:font-normal [&_tr]:border-b">
      <thead className="text-muted-foreground">
        <tr>
          <th scope="col" className="text-left">{first}</th>
          <th scope="col" className="text-right">Tickets</th>
          <th scope="col" className="text-right">Sales</th>
        </tr>
      </thead>
      <tbody>
        {rows.map(([name, tickets, sales]) => (
          <tr key={name}>
            <th scope="row" className="text-left">{name}</th>
            <td>{tickets}</td>
            <td>{rupees(sales)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
