import { Star } from "lucide-react";
import { useState } from "react";
import { cn } from "../cn";
import { plural } from "../format";

const FULL = "fill-amber-400 text-amber-500";
const EMPTY = "text-muted-foreground";

/** Five stars, read out as "4 out of 5 stars". */
export const Stars = ({ rating, className }: { rating: number; className?: string }) => (
  <span role="img" aria-label={`${rating} out of 5 stars`} className="inline-flex shrink-0 gap-0.5">
    {[1, 2, 3, 4, 5].map((star) => (
      <Star key={star} className={cn("size-4", star <= Math.round(rating) ? FULL : EMPTY, className)} aria-hidden="true" />
    ))}
  </span>
);

/** One star and the average, where space is short. */
export const Rating = ({ rating, count }: { rating: number; count: number }) => (
  // relative keeps the hidden text inside, where scrolling rows can clip it
  <span className="relative flex items-center gap-1">
    <Star className={cn("size-3.5", FULL)} aria-hidden="true" />
    <span aria-hidden="true">{rating.toFixed(1)}</span>
    <span className="sr-only">{`Rated ${rating} out of 5 in ${plural(count, "review")}`}</span>
  </span>
);

const WORDS = ["Bad", "Not great", "Fine", "Good", "Great"];

/** Radio buttons that look like stars, so arrow keys and screen readers work as usual. */
export function StarInput({ name, initial }: { name: string; initial?: number }) {
  const [chosen, setChosen] = useState(initial ?? 0);
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-medium">Your rating</legend>
      <div className="flex items-center">
        {WORDS.map((word, index) => {
          const value = index + 1;
          return (
            <label key={word} className="relative cursor-pointer rounded-md p-1.5 has-focus-visible:ring-2 has-focus-visible:ring-link">
              <input
                type="radio"
                name={name}
                value={value}
                required
                checked={chosen === value}
                onChange={() => setChosen(value)}
                className="sr-only"
              />
              <span className="sr-only">{`${plural(value, "star")}, ${word.toLowerCase()}`}</span>
              <Star className={cn("size-8", value <= chosen ? FULL : EMPTY)} aria-hidden="true" />
            </label>
          );
        })}
        <span aria-hidden="true" className="ml-3 text-sm text-muted-foreground">
          {WORDS[chosen - 1]}
        </span>
      </div>
    </fieldset>
  );
}
