import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Film, Plus } from "lucide-react";
import { type FormEvent, useId, useState } from "react";
import { post, queries, remove } from "../../api";
import { AgencyHeader, Nothing } from "../../components/agency-page";
import { Button } from "../../components/button";
import { Card } from "../../components/card";
import { dayMonth, nowInIndia } from "../../format";
import { Poster } from "../../Poster";
import { ConfirmButton, Dialog, ErrorNote, Field, formValues, Loaded, selectStyle, useAnnounce } from "../../ui";

export function ManageMoviesPage() {
  const client = useQueryClient();
  const movies = useQuery(queries.agencyMovies());
  const [adding, setAdding] = useState(false);
  return (
    <>
      <AgencyHeader
        title="Your movies"
        about="The movies you can schedule"
        action={<Button className="min-h-11" onClick={() => setAdding(true)}><Plus /> Add movie</Button>}
      />
      <Loaded query={movies}>
        {(all) =>
          all.length > 0 ? (
            <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-3">
              {all.map((movie) => (
                <li key={movie.movie_id}>
                  <Card data-testid="movie" className="flex h-full gap-4 p-3 md:p-4">
                    <div className="w-20 shrink-0 self-start overflow-hidden rounded-md">
                      <Poster movie={movie} />
                    </div>
                    <div className="flex min-w-0 flex-1 flex-col gap-1">
                      <h2 className="font-semibold">{movie.title}</h2>
                      <p className="text-sm text-muted-foreground">
                        {[movie.genre, movie.language, movie.duration_minutes && `${movie.duration_minutes} min`].filter(Boolean).join(", ")}
                      </p>
                      {movie.release_date && movie.release_date > nowInIndia() && (
                        <p className="text-sm font-medium text-link">Coming on {dayMonth(movie.release_date)}</p>
                      )}
                      <div className="mt-auto self-end">
                        <ConfirmButton
                          label="Remove"
                          name={`Remove ${movie.title}`}
                          question="Remove this movie?"
                          explanation={`${movie.title} leaves your list. Shows you already scheduled stay on sale.`}
                          action="Remove movie"
                          done="Movie removed"
                          run={async () => {
                            await remove(`/agency/movies/${movie.movie_id}`);
                            await client.invalidateQueries({ queryKey: queries.agencyMovies().queryKey });
                          }}
                        />
                      </div>
                    </div>
                  </Card>
                </li>
              ))}
            </ul>
          ) : (
            <Nothing icon={Film} title="No movies yet">Add the movies you want to show.</Nothing>
          )
        }
      </Loaded>
      {adding && <AddMovie onClose={() => setAdding(false)} />}
    </>
  );
}

function AddMovie({ onClose }: { onClose: () => void }) {
  const client = useQueryClient();
  const announce = useAnnounce();
  const descriptionId = useId();
  const add = useMutation({
    mutationFn: (values: Record<string, string>) => post("/agency/movies", values),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: queries.agencyMovies().queryKey });
      announce("Movie added");
      onClose();
    },
  });
  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    add.mutate(formValues(event.currentTarget));
  };
  return (
    <Dialog title="Add a movie" onClose={onClose}>
      <form className="space-y-4" onSubmit={onSubmit}>
        <Field label="Title" name="title" maxLength={255} hint="If another agency already added it, you share its details." required />
        <div className="space-y-1.5">
          <label htmlFor={descriptionId} className="block text-sm font-medium">Description (optional)</label>
          <textarea id={descriptionId} name="description" rows={3} maxLength={5000} className={`${selectStyle} h-auto! py-2`} />
        </div>
        <Field label="Genre (optional)" name="genre" maxLength={100} hint="Separate several with commas" />
        <Field label="Language (optional)" name="language" maxLength={50} />
        <Field label="Release date (optional)" name="release_date" type="date" hint="A future date lists it under Coming soon until its first show." />
        <Field label="Length in minutes (optional)" name="duration_minutes" type="number" min={1} max={1000} hint="Used to keep shows from overlapping. 120 if left empty." />
        <Field label="Poster address (optional)" name="poster_url" type="url" placeholder="https://" maxLength={255} hint="Without one, a poster is made from the title." />
        <Field label="Banner address (optional)" name="banner_url" type="url" placeholder="https://" maxLength={255} hint="A wide picture for the top of the home page." />
        <ErrorNote error={add.error} />
        <Button size="lg" className="min-h-11 w-full" disabled={add.isPending}>Add movie</Button>
      </form>
    </Dialog>
  );
}
