import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useId, useState } from "react";
import { type MovieReviews, put, queries, remove } from "../api";
import { fullDate, plural } from "../format";
import { ConfirmButton, Dialog, ErrorNote, formValues, Loaded, useAnnounce } from "../ui";
import { Button } from "./button";
import { Card } from "./card";
import { Pager } from "./pager";
import { StarInput, Stars } from "./stars";

/** Ratings appear on cards, tickets and movie pages, so all of them are asked for again. */
function useRefresh() {
  const client = useQueryClient();
  return () =>
    Promise.all(
      ["reviews", "movies", "bookings", "admin"].map((key) => client.invalidateQueries({ queryKey: [key] })),
    );
}

export function Reviews({ movieId, title }: { movieId: number; title: string }) {
  const [page, setPage] = useState(1);
  const reviews = useQuery({ ...queries.reviews(movieId, page), placeholderData: keepPreviousData });
  const refresh = useRefresh();
  return (
    <section className="space-y-4">
      <h2 className="text-xl font-semibold">Reviews</h2>
      <Loaded query={reviews}>
        {(data) => (
          <>
            <Card className="flex flex-col gap-6 p-4 sm:flex-row sm:items-center md:p-6">
              {data.average !== null && <Summary reviews={data} average={data.average} />}
              <div className="flex flex-1 flex-col items-start gap-3 sm:items-end sm:text-right">
                {data.average === null && <p className="font-medium">No reviews yet</p>}
                {data.can_review || data.mine ? (
                  <div className="flex flex-wrap gap-2">
                    {data.can_review && (
                      <ReviewButton movieId={movieId} title={title} label={data.mine ? "Edit your review" : "Write a review"} />
                    )}
                    {data.mine && (
                      <ConfirmButton
                        label="Delete"
                        name="Delete your review"
                        question="Delete your review?"
                        explanation="Your stars and text are removed."
                        action="Delete review"
                        done="Review deleted"
                        run={async () => {
                          await remove(`/movies/${movieId}/review`);
                          setPage(1);
                          await refresh();
                        }}
                      />
                    )}
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">You can review a movie once you have seen it with a CineBook ticket.</p>
                )}
              </div>
            </Card>
            {data.found.length > 0 && (
              <ul className="space-y-3">
                {data.found.map((review) => (
                  <li key={review.review_id}>
                    <Card data-testid="review" className="space-y-2 p-4">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        <h3 className="font-semibold wrap-anywhere">{review.name}</h3>
                        <Stars rating={review.rating} />
                        <span className="text-sm text-muted-foreground">{fullDate(review.created_at)}</span>
                      </div>
                      {review.text && <p className="max-w-3xl whitespace-pre-line wrap-anywhere">{review.text}</p>}
                    </Card>
                  </li>
                ))}
              </ul>
            )}
            <Pager page={page} total={data.total} pageSize={data.page_size} onChange={setPage} />
          </>
        )}
      </Loaded>
    </section>
  );
}

function Summary({ reviews, average }: { reviews: MovieReviews; average: number }) {
  return (
    <div className="flex flex-wrap items-center gap-x-8 gap-y-4">
      <div className="space-y-1">
        <p className="text-4xl font-bold">{average.toFixed(1)}</p>
        <Stars rating={average} />
        <p className="text-sm text-muted-foreground">{plural(reviews.total, "review")}</p>
      </div>
      <ul className="w-56 space-y-1 text-sm">
        {[5, 4, 3, 2, 1].map((stars) => (
          <li key={stars} className="flex items-center gap-2">
            <span className="w-14">{plural(stars, "star")}</span>
            <progress
              value={reviews.spread[stars - 1]}
              max={reviews.total}
              aria-label={plural(stars, "star")}
              className="h-2 flex-1 appearance-none overflow-hidden rounded-full bg-muted [&::-moz-progress-bar]:bg-amber-500 [&::-webkit-progress-bar]:bg-muted [&::-webkit-progress-value]:bg-amber-500"
            />
            <span className="w-6 text-right tabular-nums">{reviews.spread[stars - 1]}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function ReviewButton({ movieId, title, label }: { movieId: number; title: string; label: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button className="min-h-11 md:min-h-10" onClick={() => setOpen(true)}>
        {label}
      </Button>
      {open && <ReviewDialog movieId={movieId} title={title} onClose={() => setOpen(false)} />}
    </>
  );
}

function ReviewDialog({ movieId, title, onClose }: { movieId: number; title: string; onClose: () => void }) {
  const reviews = useQuery(queries.reviews(movieId, 1));
  const announce = useAnnounce();
  const refresh = useRefresh();
  const textId = useId();
  const save = useMutation({
    mutationFn: (values: Record<string, string>) => put(`/movies/${movieId}/review`, values),
    onSuccess: async () => {
      await refresh();
      announce("Review saved");
      onClose();
    },
  });
  return (
    <Dialog title={`Review ${title}`} onClose={onClose}>
      <Loaded query={reviews}>
        {({ mine }) => (
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              save.mutate(formValues(event.currentTarget));
            }}
          >
            <StarInput name="rating" initial={mine?.rating} />
            <div className="space-y-1.5">
              <label htmlFor={textId} className="block text-sm font-medium">
                Your review (optional)
              </label>
              <textarea
                id={textId}
                name="text"
                rows={5}
                maxLength={1000}
                defaultValue={mine?.text ?? ""}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-base focus-visible:ring-2 focus-visible:ring-link focus-visible:outline-none md:text-sm"
              />
              <p className="text-xs text-muted-foreground">Everyone can see your review and your username.</p>
            </div>
            <ErrorNote error={save.error} />
            <Button size="lg" className="min-h-11 w-full" disabled={save.isPending}>
              Save review
            </Button>
          </form>
        )}
      </Loaded>
    </Dialog>
  );
}
