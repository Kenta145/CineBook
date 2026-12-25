import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { type FormEvent, useId, useState } from "react";
import { post, queries, remove } from "../../api";
import { Poster } from "../../Poster";
import { ConfirmButton, Dialog, ErrorNote, Field, formValues, Loaded, PageTitle, useAnnounce } from "../../ui";

export function ManageMoviesPage() {
  const client = useQueryClient();
  const movies = useQuery(queries.agencyMovies());
  const [adding, setAdding] = useState(false);
  return (
    <>
      <div className="row">
        <PageTitle title="Your movies">Your movies</PageTitle>
        <button className="button" onClick={() => setAdding(true)}>
          Add movie
        </button>
      </div>
      <Loaded query={movies}>
        {(all) =>
          all.length > 0 ? (
            <ul className="list">
              {all.map((movie) => (
                <li key={movie.movie_id} className="list-item">
                  <div className="thumb">
                    <Poster title={movie.title} url={movie.poster_url} />
                  </div>
                  <div className="list-text">
                    <h2>{movie.title}</h2>
                    <p className="muted">
                      {[movie.genre, movie.duration_minutes && `${movie.duration_minutes} minutes`].filter(Boolean).join(", ")}
                    </p>
                  </div>
                  <ConfirmButton
                    label="Remove"
                    about={movie.title}
                    question="Remove this movie?"
                    explanation={`${movie.title} leaves your list. Shows you already scheduled stay on sale.`}
                    action="Remove movie"
                    done="Movie removed"
                    run={async () => {
                      await remove(`/agency/movies/${movie.movie_id}`);
                      await client.invalidateQueries({ queryKey: queries.agencyMovies().queryKey });
                    }}
                  />
                </li>
              ))}
            </ul>
          ) : (
            <p className="empty">Add the movies you want to show.</p>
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
      <form className="stack" onSubmit={onSubmit}>
        <Field label="Title" name="title" maxLength={255} hint="If another agency already added it, you share its details." required />
        <div className="field">
          <label htmlFor={descriptionId}>Description (optional)</label>
          <textarea id={descriptionId} name="description" rows={3} maxLength={5000} />
        </div>
        <Field label="Genre (optional)" name="genre" maxLength={100} hint="Separate several with commas" />
        <Field label="Language (optional)" name="language" maxLength={50} />
        <Field label="Release date (optional)" name="release_date" type="date" hint="A future date lists it under Coming soon until its first show." />
        <Field label="Length in minutes (optional)" name="duration_minutes" type="number" min={1} max={1000} hint="Used to keep shows from overlapping. 120 if left empty." />
        <Field label="Poster address (optional)" name="poster_url" type="url" placeholder="https://" maxLength={255} hint="Without one, a poster is made from the title." />
        <Field label="Banner address (optional)" name="banner_url" type="url" placeholder="https://" maxLength={255} hint="A wide picture for the top of the home page." />
        <ErrorNote error={add.error} />
        <button className="button" disabled={add.isPending}>
          Add movie
        </button>
      </form>
    </Dialog>
  );
}
