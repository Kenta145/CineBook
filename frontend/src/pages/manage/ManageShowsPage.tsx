import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { type FormEvent, useState } from "react";
import { type AgencyShow, post, queries, remove } from "../../api";
import { longDate, nowInIndia, rupees, time } from "../../format";
import { ConfirmButton, Dialog, ErrorNote, Field, formValues, Loaded, PageTitle, Select, useAnnounce } from "../../ui";

export function ManageShowsPage() {
  const shows = useQuery(queries.agencyShows());
  const [adding, setAdding] = useState(false);
  return (
    <>
      <div className="row">
        <PageTitle title="Shows">Shows</PageTitle>
        <button className="button" onClick={() => setAdding(true)}>
          Add show
        </button>
      </div>
      <Loaded query={shows}>
        {(all) => {
          const now = nowInIndia();
          const upcoming = all.filter((show) => show.end_time > now);
          const past = all.filter((show) => show.end_time <= now).reverse();
          return (
            <>
              {upcoming.length > 0 ? (
                <ShowsByDay shows={upcoming} />
              ) : (
                <p className="empty">No upcoming shows. Add a theater with a screen, then a movie, then schedule a show.</p>
              )}
              {past.length > 0 && (
                <details>
                  <summary>Past shows ({past.length})</summary>
                  <ShowsByDay shows={past} />
                </details>
              )}
            </>
          );
        }}
      </Loaded>
      {adding && <AddShow onClose={() => setAdding(false)} />}
    </>
  );
}

function ShowsByDay({ shows }: { shows: AgencyShow[] }) {
  const client = useQueryClient();
  const days = Map.groupBy(shows, (show) => show.start_time.slice(0, 10));
  return [...days].map(([day, dayShows]) => (
    <section key={day}>
      <h2 className="day-heading">{longDate(day)}</h2>
      <ul className="list list-compact">
        {dayShows.map((show) => (
          <li key={show.screening_id} className="list-item">
            <strong className="list-time">{time(show.start_time)}</strong>
            <div className="list-text">
              <h3>{show.movie_title}</h3>
              <p className="muted">
                {show.theater_name}, screen {show.screen_number}, {rupees(show.price)}
              </p>
            </div>
            <ConfirmButton
              label="Delete"
              about={`${show.movie_title}, ${longDate(day)} ${time(show.start_time)}`}
              question="Delete this show?"
              explanation={`${show.movie_title}, ${longDate(day)}, ${time(show.start_time)}. Customers with tickets are refunded, and see that you cancelled it under My tickets.`}
              action="Delete show"
              done="Show deleted"
              run={async () => {
                await remove(`/agency/screenings/${show.screening_id}`);
                await client.invalidateQueries({ queryKey: queries.agencyShows().queryKey });
              }}
            />
          </li>
        ))}
      </ul>
    </section>
  ));
}

function AddShow({ onClose }: { onClose: () => void }) {
  const client = useQueryClient();
  const announce = useAnnounce();
  const movies = useQuery(queries.agencyMovies());
  const theaters = useQuery(queries.theaters());
  const [theaterId, setTheaterId] = useState("");
  const screens = useQuery({ ...queries.screens(theaterId), enabled: Boolean(theaterId) });
  const add = useMutation({
    mutationFn: (values: Record<string, string>) => post("/agency/screenings", values),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: queries.agencyShows().queryKey });
      announce("Show added");
      onClose();
    },
  });
  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    add.mutate(formValues(event.currentTarget));
  };
  return (
    <Dialog title="Add a show" onClose={onClose}>
      <form className="stack" onSubmit={onSubmit}>
        <Select
          label="Movie"
          name="movie_id"
          options={(movies.data ?? []).map((m) => ({ value: m.movie_id, label: m.title }))}
        />
        <Select
          label="Theater"
          name="theater_id"
          value={theaterId}
          onChange={setTheaterId}
          options={(theaters.data ?? []).map((t) => ({ value: t.theater_id, label: `${t.name}, ${t.city_name}` }))}
        />
        <Select
          key={theaterId}
          label="Screen"
          name="screen_id"
          disabled={!screens.data?.length}
          options={(screens.data ?? []).map((s) => ({
            value: s.screen_id,
            label: `Screen ${s.screen_number}, ${s.capacity} seats`,
          }))}
        />
        {screens.data?.length === 0 && <p className="note">This theater has no screens yet. Add one under Theaters.</p>}
        <Field label="Starts" name="start_time" type="datetime-local" min={nowInIndia().slice(0, 16)} hint="India time" required />
        <Field label="Ticket price in rupees" name="price" type="number" min="1" step="0.01" inputMode="decimal" required />
        <ErrorNote error={add.error ?? movies.error ?? theaters.error ?? screens.error} />
        <button className="button" disabled={add.isPending}>
          Add show
        </button>
      </form>
    </Dialog>
  );
}
