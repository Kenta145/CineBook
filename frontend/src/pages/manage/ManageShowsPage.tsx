import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Calendar, Pencil, Plus, Trash2 } from "lucide-react";
import { type FormEvent, useState } from "react";
import { useSearchParams } from "react-router";
import { type AgencyShow, type Format, post, type Prices, put, queries, remove, type SeatType } from "../../api";
import { longDate, nowInIndia, plural, rupees, time, version } from "../../format";
import { SEAT_TYPES, TYPE_ORDER } from "../../seats";
import { AgencyHeader, Nothing } from "../../components/agency-page";
import { Button } from "../../components/button";
import { Card } from "../../components/card";
import { Poster } from "../../Poster";
import {
  ConfirmButton,
  Dialog,
  ErrorNote,
  Field,
  formValues,
  Loaded,
  Select,
  selectStyle,
  useAnnounce,
} from "../../ui";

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
        action={
          <Button className="min-h-11" onClick={() => setAdding(true)}>
            <Plus /> Add show
          </Button>
        }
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
                  <div className="mt-4">
                    <ShowsByDay shows={past} />
                  </div>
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
  const [editing, setEditing] = useState(false);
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
            <p className="text-sm text-muted-foreground">
              {show.theater_name}, screen {show.screen_number}, {version(show)}
            </p>
          </div>
          <p className="text-sm md:text-right">
            <span className="font-medium">
              {TYPE_ORDER.flatMap((type) => show.prices[type] ?? [])
                .map(rupees)
                .join(" / ")}
            </span>
            <span className="text-muted-foreground md:block">
              {" "}
              {show.sold} of {show.capacity} sold
            </span>
          </p>
        </div>
        <div className="flex shrink-0 flex-col gap-2 sm:flex-row">
          {show.start_time > nowInIndia() && (
            <Button
              variant="outline"
              className="min-h-10 min-w-10 px-3"
              aria-label={`Edit ${show.movie_title}, ${when}`}
              onClick={() => setEditing(true)}
            >
              <Pencil aria-hidden="true" />
            </Button>
          )}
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
        </div>
      </Card>
      {editing && <EditShow show={show} onClose={() => setEditing(false)} />}
    </li>
  );
}

type ShowFieldsProps = {
  formats: Format[];
  types: SeatType[]; // of the seats on the screen
  show?: AgencyShow;
};

/** What can be chosen for a new show and changed later. */
function ShowFields({ formats, types, show }: ShowFieldsProps) {
  const prices: Prices = show?.prices ?? {};
  return (
    <>
      <Field
        label="Starts"
        name="start_time"
        type="datetime-local"
        min={nowInIndia().slice(0, 16)}
        defaultValue={show?.start_time.slice(0, 16)}
        hint="India time"
        required
      />
      <div className="grid grid-cols-2 items-start gap-3">
        <label className="space-y-1.5 text-sm font-medium">
          <span className="block">Format</span>
          <select key={formats.join()} name="format" className={selectStyle} defaultValue={show?.format ?? formats[0]}>
            {formats.map((format) => (
              <option key={format}>{format}</option>
            ))}
          </select>
        </label>
        <Field
          label="Language"
          name="language"
          maxLength={50}
          defaultValue={show?.language ?? ""}
          hint="Empty uses the movie’s own"
        />
      </div>
      <fieldset>
        <legend className="mb-1.5 text-sm font-medium">Price per seat, in rupees</legend>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {TYPE_ORDER.filter((type) => types.includes(type)).map((type) => (
            <Field
              key={type}
              label={SEAT_TYPES[type].name}
              name={priceField(type)}
              type="number"
              min="1"
              step="0.01"
              inputMode="decimal"
              defaultValue={prices[type]}
              required
            />
          ))}
        </div>
      </fieldset>
    </>
  );
}

const priceField = (type: SeatType) => (type === "regular" ? "price" : `${type}_price`);

/** The form's values. A screen without regular seats has no field for their price, but a show needs one. */
function showValues(form: HTMLFormElement) {
  const values = formValues(form);
  return { ...values, price: values.price ?? values.premium_price ?? values.recliner_price };
}

function EditShow({ show, onClose }: { show: AgencyShow; onClose: () => void }) {
  const client = useQueryClient();
  const announce = useAnnounce();
  const save = useMutation({
    mutationFn: (values: Record<string, string | undefined>) => put(`/agency/screenings/${show.screening_id}`, values),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ["agency"] });
      announce("Show changed");
      onClose();
    },
  });
  // The screen may have stopped offering the format this show has. The server then asks for another.
  const formats = show.formats.includes(show.format) ? show.formats : [show.format, ...show.formats];
  return (
    <Dialog title="Edit show" onClose={onClose}>
      <p className="text-sm text-muted-foreground">
        {show.movie_title}, {show.theater_name}, screen {show.screen_number}
      </p>
      {show.sold > 0 && (
        <p className="rounded-md bg-muted p-3 text-sm">
          {plural(show.sold, "seat")} sold. Tickets keep the price paid. If you change the time, customers see the new
          time under My tickets, and can cancel for a refund until the show starts.
        </p>
      )}
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          save.mutate(showValues(event.currentTarget));
        }}
      >
        <ShowFields formats={formats} types={Object.keys(show.prices) as SeatType[]} show={show} />
        <ErrorNote error={save.error} />
        <Button size="lg" className="min-h-11 w-full" disabled={save.isPending}>
          Save changes
        </Button>
      </form>
    </Dialog>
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
  const screen = screens.data?.find((option) => String(option.screen_id) === screenId);
  const add = useMutation({
    mutationFn: (values: Record<string, string | undefined>) => post("/agency/screenings", values),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ["agency"] });
      announce("Show added");
      onClose();
    },
  });
  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    add.mutate(showValues(event.currentTarget));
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
        {screens.data?.length === 0 && (
          <p className="rounded-md bg-muted p-3 text-sm">This theater has no screens yet. Add one under Theaters.</p>
        )}
        <ShowFields formats={screen?.formats ?? ["2D"]} types={screen?.rows ?? ["regular"]} />
        <ErrorNote error={add.error ?? movies.error ?? theaters.error ?? screens.error} />
        <Button size="lg" className="min-h-11 w-full" disabled={add.isPending}>
          Add show
        </Button>
      </form>
    </Dialog>
  );
}
