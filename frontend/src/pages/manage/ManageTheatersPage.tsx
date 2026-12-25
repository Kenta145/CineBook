import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { type FormEvent, useState } from "react";
import { post, queries, remove, type Screen, type Theater } from "../../api";
import { plural } from "../../format";
import { ConfirmButton, Dialog, ErrorNote, Field, formValues, Loaded, PageTitle, Select, useAnnounce } from "../../ui";

export function ManageTheatersPage() {
  const theaters = useQuery(queries.theaters());
  const [adding, setAdding] = useState(false);
  return (
    <>
      <div className="row">
        <PageTitle title="Theaters">Theaters</PageTitle>
        <button className="button" onClick={() => setAdding(true)}>
          Add theater
        </button>
      </div>
      <Loaded query={theaters}>
        {(all) =>
          all.length > 0 ? (
            <ul className="panels">
              {all.map((theater) => (
                <TheaterPanel key={theater.theater_id} theater={theater} />
              ))}
            </ul>
          ) : (
            <p className="empty">Add your first theater to start scheduling shows.</p>
          )
        }
      </Loaded>
      {adding && <AddTheater onClose={() => setAdding(false)} />}
    </>
  );
}

function TheaterPanel({ theater }: { theater: Theater }) {
  const client = useQueryClient();
  const screens = useQuery(queries.screens(theater.theater_id));
  const refresh = () => client.invalidateQueries({ queryKey: ["agency"] });
  const url = `/agency/theaters/${theater.theater_id}`;
  return (
    <li className="panel stack">
      <div className="row">
        <div>
          <h2>{theater.name}</h2>
          <p className="muted">
            {theater.address}, {theater.city_name}
          </p>
        </div>
        <ConfirmButton
          label="Delete"
          about={theater.name}
          question={`Delete ${theater.name}?`}
          explanation="Its screens and shows are deleted too. Customers with tickets are refunded, and see that you cancelled under My tickets."
          action="Delete theater"
          done="Theater deleted"
          run={async () => {
            await remove(url);
            await refresh();
          }}
        />
      </div>
      <Loaded query={screens}>
        {(all) => (
          <>
            {all.length > 0 ? (
              <ul className="list list-compact">
                {all.map((screen) => (
                  <li key={screen.screen_id} className="list-item">
                    <div className="list-text">
                      Screen {screen.screen_number}, {plural(screen.capacity, "seat")}
                    </div>
                    <ConfirmButton
                      label="Delete"
                      about={`screen ${screen.screen_number} at ${theater.name}`}
                      question={`Delete screen ${screen.screen_number}?`}
                      explanation="Its shows are deleted too. Customers with tickets are refunded, and see that you cancelled under My tickets."
                      action="Delete screen"
                      done="Screen deleted"
                      run={async () => {
                        await remove(`${url}/screens/${screen.screen_id}`);
                        await refresh();
                      }}
                    />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted">No screens yet. Add one to schedule shows here.</p>
            )}
            <AddScreen key={all.length} url={`${url}/screens`} screens={all} />
          </>
        )}
      </Loaded>
    </li>
  );
}

function AddScreen({ url, screens }: { url: string; screens: Screen[] }) {
  const client = useQueryClient();
  const announce = useAnnounce();
  const add = useMutation({
    mutationFn: (values: Record<string, string>) => post(url, values),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ["agency", "screens"] });
      announce("Screen added");
    },
  });
  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    add.mutate(formValues(event.currentTarget));
  };
  return (
    <form className="inline-form" onSubmit={onSubmit}>
      <Field
        label="Screen number"
        name="screen_number"
        type="number"
        min={1}
        max={999}
        defaultValue={Math.max(0, ...screens.map((screen) => screen.screen_number)) + 1}
        required
      />
      <Field label="Seats" name="capacity" type="number" min={1} max={1000} defaultValue={100} required />
      <button className="button button-quiet" disabled={add.isPending}>
        Add screen
      </button>
      <ErrorNote error={add.error} />
    </form>
  );
}

function AddTheater({ onClose }: { onClose: () => void }) {
  const client = useQueryClient();
  const announce = useAnnounce();
  const cities = useQuery(queries.cities());
  const add = useMutation({
    mutationFn: (values: Record<string, string>) => post("/agency/theaters", values),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: queries.theaters().queryKey });
      announce("Theater added");
      onClose();
    },
  });
  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    add.mutate(formValues(event.currentTarget));
  };
  return (
    <Dialog title="Add a theater" onClose={onClose}>
      <form className="stack" onSubmit={onSubmit}>
        <Field label="Name" name="name" maxLength={255} required />
        <Field label="Address" name="address" maxLength={1000} required />
        <Select label="City" name="city_id" options={(cities.data ?? []).map((c) => ({ value: c.city_id, label: c.name }))} />
        <ErrorNote error={add.error ?? cities.error} />
        <button className="button" disabled={add.isPending}>
          Add theater
        </button>
      </form>
    </Dialog>
  );
}
