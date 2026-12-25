import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Calendar, Plus, Trash2 } from "lucide-react";
import { type FormEvent, useState } from "react";
import { useSearchParams } from "react-router";
import { type AgencyShow, post, queries, remove } from "../../api";
import { longDate, nowInIndia, plural, rupees, time } from "../../format";
import { SEAT_TYPES, TYPE_ORDER } from "../../seats";
import { AgencyHeader, Nothing } from "../../components/agency-page";
import { Button } from "../../components/button";
import { Card } from "../../components/card";
import { Poster } from "../../Poster";
import { ConfirmButton, Dialog, ErrorNote, Field, formValues, Loaded, Select, useAnnounce } from "../../ui";

export function ManageShowsPage() {
  const shows = useQuery(queries.agencyShows());
  const [params, setParams] = useSearchParams();
  const adding = params.has("add"); // so the dashboard can link straight to it
  const setAdding = (open: boolean) => setParams(open ? { add: "" } : {}, { replace: true });
  return (
    <>
      <AgencyHeader
        title="Shows"
        about="Schedule movies on your screens"
        action={<Button className="min-h-11" onClick={() => setAdding(true)}><Plus /> Add show</Button>}
      />
      <Loaded query={shows}>
        {(all) => {
          const now = nowInIndia();
          const upcoming = all.filter((show) => show.end_time > now);
          const past = all.filter((show) => show.end_time <= now).reverse();
          return (
            <div className="space-y-8">
              {upcoming.length > 0 ? (
                <ShowsByDay shows={upcoming} />
              ) : (
                <Nothing icon={Calendar} title="No shows scheduled">
                  Add a theater with a screen, then a movie, then your first show.
                </Nothing>
              )}
              {past.length > 0 && (
                <details>
                  <summary className="cursor-pointer rounded-sm py-2 font-medium">Past shows ({past.length})</summary>
                  <div className="mt-4"><ShowsByDay shows={past} /></div>
                </details>
              )}
            </div>
          );
        }}
      </Loaded>
      {adding && <AddShow onClose={() => setAdding(false)} />}
    </>
  );
}

function ShowsByDay({ shows }: { shows: AgencyShow[] }) {
  const days = Map.groupBy(shows, (show) => show.start_time.slice(0, 10));
  return (
    <div className="space-y-8">
      {[...days].map(([day, dayShows]) => (
        <section key={day}>
          <h2 className="mb-3 text-lg font-semibold">{longDate(day)}</h2>
          <ul className="space-y-3">
            {dayShows.map((show) => (
              <ShowCard key={show.screening_id} show={show} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function ShowCard({ show }: { show: AgencyShow }) {
  const client = useQueryClient();
  const when = `${longDate(show.start_time)}, ${time(show.start_time)}`;
  return (
    <li>
      <Card data-testid="show" className="flex items-center gap-4 p-3 md:p-4">
        <div className="hidden w-12 shrink-0 overflow-hidden rounded-sm sm:block">
          <Poster movie={{ ...show, title: "" }} />
        </div>
        <div className="grid min-w-0 flex-1 gap-x-6 gap-y-1 md:grid-cols-[6rem_1fr_auto] md:items-center">
          <strong className="text-lg tabular-nums">{time(show.start_time)}</strong>
          <div className="min-w-0">
            <h3 className="font-semibold">{show.movie_title}</h3>
            <p className="text-sm text-muted-foreground">{show.theater_name}, screen {show.screen_number}</p>
          </div>
          <p className="text-sm md:text-right">
            <span className="font-medium">{TYPE_ORDER.flatMap((type) => show.prices[type] ?? []).map(rupees).join(" / ")}</span>
            <span className="text-muted-foreground md:block"> {show.sold} of {show.capacity} sold</span>
          </p>
        </div>
        <ConfirmButton
          label={<Trash2 aria-hidden="true" />}
          name={`Delete ${show.movie_title}, ${when}`}
          question="Delete this show?"
          explanation={`${show.movie_title}, ${when}. Customers with tickets are refunded, and see that you cancelled it under My tickets.`}
          action="Delete show"
          done="Show deleted"
          run={async () => {
            await remove(`/agency/screenings/${show.screening_id}`);
            await client.invalidateQueries({ queryKey: ["agency"] });
          }}
        />
      </Card>
    </li>
  );
}

function AddShow({ onClose }: { onClose: () => void }) {
  const client = useQueryClient();
  const announce = useAnnounce();
  const movies = useQuery(queries.agencyMovies());
  const theaters = useQuery(queries.theaters());
  const [theaterId, setTheaterId] = useState("");
  const [screenId, setScreenId] = useState("");
  const screens = useQuery({ ...queries.screens(theaterId), enabled: Boolean(theaterId) });
  const types = screens.data?.find((screen) => String(screen.screen_id) === screenId)?.rows ?? [];
  const add = useMutation({
    mutationFn: (values: Record<string, string>) => post("/agency/screenings", values),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ["agency"] });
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
      <form className="space-y-4" onSubmit={onSubmit}>
        <Select
          label="Movie"
          name="movie_id"
          options={(movies.data ?? []).map((m) => ({ value: m.movie_id, label: m.title }))}
        />
        <Select
          label="Theater"
          name="theater_id"
          value={theaterId}
          onChange={(id) => {
            setTheaterId(id);
            setScreenId("");
          }}
          options={(theaters.data ?? []).map((t) => ({ value: t.theater_id, label: `${t.name}, ${t.city_name}` }))}
        />
        <Select
          label="Screen"
          name="screen_id"
          value={screenId}
          onChange={setScreenId}
          disabled={!screens.data?.length}
          options={(screens.data ?? []).map((s) => ({
            value: s.screen_id,
            label: `Screen ${s.screen_number}, ${plural(s.capacity, "seat")}`,
          }))}
        />
        {screens.data?.length === 0 && <p className="rounded-md bg-muted p-3 text-sm">This theater has no screens yet. Add one under Theaters.</p>}
        <Field label="Starts" name="start_time" type="datetime-local" min={nowInIndia().slice(0, 16)} hint="India time" required />
        <fieldset>
          <legend className="mb-1.5 text-sm font-medium">Price per seat, in rupees</legend>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {TYPE_ORDER.filter((type) => type === "regular" || types.includes(type)).map((type) => (
              <Field
                key={type}
                label={SEAT_TYPES[type].name}
                name={type === "regular" ? "price" : `${type}_price`}
                type="number"
                min="1"
                step="0.01"
                inputMode="decimal"
                required
              />
            ))}
          </div>
        </fieldset>
        <ErrorNote error={add.error ?? movies.error ?? theaters.error ?? screens.error} />
        <Button size="lg" className="min-h-11 w-full" disabled={add.isPending}>Add show</Button>
      </form>
    </Dialog>
  );
}
