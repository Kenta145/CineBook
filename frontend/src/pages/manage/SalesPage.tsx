import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { queries, type SalesDay } from "../../api";
import { dateAndTime, dayParts, longDate, plural, rupees } from "../../format";
import { niceTop } from "../../niceScale";
import { Loaded, PageTitle } from "../../ui";

const PERIODS = [7, 30, 90];

export function SalesPage() {
  const [days, setDays] = useState(30);
  const sales = useQuery({ ...queries.sales(days), refetchOnMount: "always", placeholderData: keepPreviousData });
  return (
    <>
      <div className="row">
        <PageTitle title="Sales">Sales</PageTitle>
        <select className="period" aria-label="Period" value={days} onChange={(event) => setDays(Number(event.target.value))}>
          {PERIODS.map((period) => (
            <option key={period} value={period}>
              Last {period} days
            </option>
          ))}
        </select>
      </div>
      <Loaded query={sales}>
        {(report) => (
          <div className="stack sales">
            <p className="sales-total">
              <strong>{rupees(report.revenue)}</strong>
              <span>
                from {plural(report.tickets, "ticket")} in {plural(report.bookings, "booking")}
              </span>
            </p>
            <section className="panel stack">
              <h2>Sales by day</h2>
              <DailyChart days={report.days} />
              <details>
                <summary>Show as a table</summary>
                <table>
                  <thead>
                    <tr><th scope="col">Day</th><th scope="col">Tickets</th><th scope="col">Sales</th></tr>
                  </thead>
                  <tbody>
                    {report.days.filter((day) => day.tickets > 0).reverse().map((day) => (
                      <tr key={day.date}>
                        <th scope="row">{longDate(day.date)}</th><td>{day.tickets}</td><td>{rupees(day.revenue)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="muted">Days without sales are left out.</p>
              </details>
            </section>
            <section className="panel stack">
              <h2>Sales by movie</h2>
              {report.movies.length > 0 ? (
                <table>
                  <thead>
                    <tr><th scope="col">Movie</th><th scope="col">Tickets</th><th scope="col">Sales</th></tr>
                  </thead>
                  <tbody>
                    {report.movies.map((movie) => (
                      <tr key={movie.title}>
                        <th scope="row">{movie.title}</th><td>{movie.tickets}</td><td>{rupees(movie.revenue)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <p className="muted">No sales in this period.</p>
              )}
            </section>
            <section className="panel stack">
              <h2>How full the next shows are</h2>
              {report.upcoming.length > 0 ? (
                <ul className="fill-list">
                  {report.upcoming.map((show) => (
                    <li key={show.screening_id}>
                      <div className="row">
                        <strong>{show.movie_title}</strong>
                        <span>{show.sold} of {show.capacity} seats</span>
                      </div>
                      <progress
                        value={show.sold}
                        max={show.capacity}
                        aria-label={`${show.movie_title}, ${dateAndTime(show.start_time)}, seats sold`}
                      />
                      <span className="muted">
                        {dateAndTime(show.start_time)}, {show.theater_name}, screen {show.screen_number}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="muted">No upcoming shows.</p>
              )}
            </section>
          </div>
        )}
      </Loaded>
    </>
  );
}

function DailyChart({ days }: { days: SalesDay[] }) {
  const [pointed, setPointed] = useState<SalesDay | null>(null);
  const top = niceTop(Math.max(...days.map((day) => Number(day.revenue))));
  const best = days.reduce((a, b) => (Number(b.revenue) > Number(a.revenue) ? b : a));
  const summary =
    Number(best.revenue) > 0
      ? `Best day: ${longDate(best.date)}, ${rupees(best.revenue)}`
      : "No sales in this period";
  return (
    <figure className="chart" onPointerLeave={() => setPointed(null)}>
      <figcaption>
        {pointed
          ? `${longDate(pointed.date)}: ${rupees(pointed.revenue)}, ${plural(pointed.tickets, "ticket")}`
          : summary}
      </figcaption>
      <div className="chart-plot" role="img" aria-label={`Sales per day. ${summary}. The table below has every day.`}>
        {[top, top / 2, 0].map((value) => (
          <span key={value} className="chart-line" style={{ bottom: `${(value / top) * 100}%` }}>
            {rupees(value)}
          </span>
        ))}
        <div className="chart-bars" data-dense={days.length > 45 || undefined}>
          {days.map((day) => (
            <div
              key={day.date}
              className="chart-day"
              data-pointed={day === pointed || undefined}
              onPointerEnter={() => setPointed(day)}
              onPointerDown={() => setPointed(day)}
            >
              <div style={{ height: `${(Number(day.revenue) / top) * 100}%` }} />
            </div>
          ))}
        </div>
      </div>
      <div className="chart-dates" aria-hidden="true">
        <span>{dayParts(days[0]!.date).date}</span>
        <span>{dayParts(days[Math.floor(days.length / 2)]!.date).date}</span>
        <span>Today</span>
      </div>
    </figure>
  );
}
