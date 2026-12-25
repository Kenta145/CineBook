import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Monitor, Plus, Store, Trash2 } from "lucide-react";
import { type FormEvent, useState } from "react";
import { post, queries, remove, type Screen, type Theater } from "../../api";
import { EditScreenButton } from "../../components/screen-editor";
import { plural } from "../../format";
import { countTypes } from "../../seats";
import { AgencyHeader, Nothing } from "../../components/agency-page";
import { Button } from "../../components/button";
import { Card } from "../../components/card";
import { ConfirmButton, Dialog, ErrorNote, Field, formValues, Loaded, Select, useAnnounce } from "../../ui";

export function ManageTheatersPage() {
  const theaters = useQuery(queries.theaters());
  const [adding, setAdding] = useState(false);
  return (
    <>
      <AgencyHeader
        title="Theaters"
        about="Your theaters and the screens inside them"
        action={<Button className="min-h-11" onClick={() => setAdding(true)}><Plus /> Add theater</Button>}
      />
      <Loaded query={theaters}>
        {(all) =>
          all.length > 0 ? (
            <ul className="grid grid-cols-1 items-start gap-4 md:gap-6 xl:grid-cols-2">
              {all.map((theater) => (
                <li key={theater.theater_id}>
                  <TheaterCard theater={theater} />
                </li>
              ))}
            </ul>
          ) : (
            <Nothing icon={Store} title="No theaters yet">Add your first theater to start scheduling shows.</Nothing>
          )
        }
      </Loaded>
      {adding && <AddTheater onClose={() => setAdding(false)} />}
    </>
  );
}

function TheaterCard({ theater }: { theater: Theater }) {
  const client = useQueryClient();
  const screens = useQuery(queries.screens(theater.theater_id));
  const refresh = () => client.invalidateQueries({ queryKey: ["agency"] });
  const url = `/agency/theaters/${theater.theater_id}`;
  return (
    <Card data-testid="theater" className="space-y-5 p-4 md:p-6">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold">{theater.name}</h2>
          <p className="text-sm text-muted-foreground">{theater.address}, {theater.city_name}</p>
        </div>
        <ConfirmButton
          label={<Trash2 aria-hidden="true" />}
          name={`Delete ${theater.name}`}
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
              <ul className="space-y-2">
                {all.map((screen) => (
                  <li key={screen.screen_id} className="flex items-center gap-3 rounded-md bg-muted py-2 pr-2 pl-4">
                    <Monitor className="size-5 text-link" aria-hidden="true" />
                    <div className="min-w-0 flex-1">
                      <p>Screen {screen.screen_number}, {plural(screen.capacity, "seat")}</p>
                      <p className="text-sm text-muted-foreground">{countTypes(screen.capacity, screen.rows)}</p>
                      <p className="text-sm text-muted-foreground">{screen.formats.join(", ")}</p>
                    </div>
                    <EditScreenButton url={`${url}/screens/${screen.screen_id}`} screen={screen} where={theater.name} />
                    <ConfirmButton
                      label={<Trash2 aria-hidden="true" />}
                      name={`Delete screen ${screen.screen_number} at ${theater.name}`}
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
              <p className="text-muted-foreground">No screens yet. Add one to schedule shows here.</p>
            )}
            <AddScreen key={all.length} url={`${url}/screens`} screens={all} />
          </>
        )}
      </Loaded>
    </Card>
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
    <form className="grid grid-cols-2 items-end gap-3 border-t pt-5 sm:grid-cols-[1fr_1fr_auto]" onSubmit={onSubmit}>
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
      <Button variant="outline" className="col-span-2 min-h-11 sm:col-span-1 md:min-h-10" disabled={add.isPending}><Plus /> Add screen</Button>
      <div className="col-span-full empty:hidden"><ErrorNote error={add.error} /></div>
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
      <form className="space-y-4" onSubmit={onSubmit}>
        <Field label="Name" name="name" maxLength={255} required />
        <Field label="Address" name="address" maxLength={1000} required />
        <Select label="City" name="city_id" options={(cities.data ?? []).map((c) => ({ value: c.city_id, label: c.name }))} />
        <ErrorNote error={add.error ?? cities.error} />
        <Button size="lg" className="min-h-11 w-full" disabled={add.isPending}>Add theater</Button>
      </form>
    </Dialog>
  );
}
