import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { Link } from "react-router";
import type { Movie, MovieSummary } from "../api";
import { Button } from "./button";
import { MovieCard } from "./movie-card";
import { Skeleton } from "./skeleton";

const ROW = "flex gap-4 md:gap-6";
const ITEM = "w-[42vw] max-w-52 shrink-0 snap-start md:w-52";

/** A row of movies to scroll sideways: by swiping, with the arrows, or with the keyboard. */
export function MovieRow({ title, all, movies }: { title: string; all: string; movies: (Movie | MovieSummary)[] }) {
  const list = useRef<HTMLUListElement>(null);
  const [more, setMore] = useState({ before: false, after: false });
  const titleId = useId();

  useEffect(() => {
    const element = list.current!;
    const update = () =>
      setMore({
        before: element.scrollLeft > 8,
        after: element.scrollLeft + element.clientWidth < element.scrollWidth - 8,
      });
    update();
    const resized = new ResizeObserver(update);
    resized.observe(element);
    element.addEventListener("scroll", update, { passive: true });
    return () => {
      resized.disconnect();
      element.removeEventListener("scroll", update);
    };
  }, [movies.length]);

  const move = (direction: 1 | -1) => {
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    list.current!.scrollBy({ left: direction * list.current!.clientWidth * 0.8, behavior: calm ? "auto" : "smooth" });
  };

  return (
    <section aria-labelledby={titleId}>
      <div className="mb-2 flex items-center gap-2">
        <h2 id={titleId} className="mr-auto text-xl font-bold md:text-2xl">{title}</h2>
        <Button variant="ghost" className="min-h-10 text-link" asChild>
          <Link to={all} aria-label={`See all: ${title}`}>See all</Link>
        </Button>
        {(more.before || more.after) && (
          <div className="hidden gap-2 md:flex">
            <Button variant="outline" size="icon" aria-label={`${title}: earlier`} disabled={!more.before} onClick={() => move(-1)}>
              <ChevronLeft />
            </Button>
            <Button variant="outline" size="icon" aria-label={`${title}: more`} disabled={!more.after} onClick={() => move(1)}>
              <ChevronRight />
            </Button>
          </div>
        )}
      </div>
      {/* Padding leaves room for cards to lift and for focus rings, which scrolling areas cut off. */}
      <ul ref={list} className={`${ROW} -mx-4 snap-x scroll-px-4 overflow-x-auto px-4 py-2 [scrollbar-width:none]`}>
        {movies.map((movie) => (
          <li key={movie.movie_id} className={ITEM}>
            <MovieCard movie={movie} />
          </li>
        ))}
      </ul>
    </section>
  );
}

export const MovieRowLoading = () => (
  <div role="status" aria-label="Loading movies">
    <Skeleton className="mb-4 h-8 w-48" />
    <div className={`${ROW} overflow-hidden`}>
      {Array.from({ length: 6 }, (_, index) => (
        <div key={index} className={`${ITEM} space-y-3`}>
          <Skeleton className="aspect-[2/3]" />
          <Skeleton className="h-4 w-3/4" />
        </div>
      ))}
    </div>
  </div>
);
