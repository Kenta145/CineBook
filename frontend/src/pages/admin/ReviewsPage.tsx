import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { Star } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { queries, remove } from "../../api";
import { AgencyHeader, Nothing } from "../../components/agency-page";
import { Card } from "../../components/card";
import { Pager } from "../../components/pager";
import { Stars } from "../../components/stars";
import { fullDate } from "../../format";
import { ConfirmButton, Loaded } from "../../ui";

export function ReviewsPage() {
  const client = useQueryClient();
  const [page, setPage] = useState(1);
  const reviews = useQuery({ ...queries.adminReviews(page), refetchOnMount: "always", placeholderData: keepPreviousData });
  return (
    <>
      <AgencyHeader title="Reviews" about="What customers wrote, the newest first" />
      <Loaded query={reviews}>
        {({ found, total, page_size }) => (
          <div className="space-y-6">
            {found.length === 0 && (
              <Nothing icon={Star} title="No reviews yet">
                They appear here once customers rate a movie they have seen.
              </Nothing>
            )}
            <ul className="space-y-3">
              {found.map((review) => (
                <li key={review.review_id}>
                  <Card data-testid="review" className="flex flex-wrap items-start gap-4 p-4">
                    <div className="min-w-0 flex-1 basis-56 space-y-1.5">
                      <h2 className="font-semibold">
                        <Link to={`/movies/${review.movie_id}`} className="underline-offset-4 hover:underline">
                          {review.movie_title}
                        </Link>
                      </h2>
                      <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
                        <Stars rating={review.rating} />
                        <span className="wrap-anywhere">{review.name}</span>
                        <span>{fullDate(review.created_at)}</span>
                      </p>
                      {review.text && <p className="whitespace-pre-line wrap-anywhere">{review.text}</p>}
                    </div>
                    <div className="ml-auto">
                      <ConfirmButton
                        label="Remove"
                        name={`Remove the review of ${review.movie_title} by ${review.name}`}
                        question="Remove this review?"
                        explanation={`${review.name} can write a new one. To stop someone completely, block them under Users.`}
                        action="Remove review"
                        done="Review removed"
                        run={async () => {
                          await remove(`/admin/reviews/${review.review_id}`);
                          await Promise.all(
                            ["admin", "reviews", "movies"].map((key) => client.invalidateQueries({ queryKey: [key] })),
                          );
                        }}
                      />
                    </div>
                  </Card>
                </li>
              ))}
            </ul>
            <Pager page={page} total={total} pageSize={page_size} onChange={setPage} />
          </div>
        )}
      </Loaded>
    </>
  );
}
