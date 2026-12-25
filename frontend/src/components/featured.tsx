import Autoplay from "embla-carousel-autoplay";
import useEmblaCarousel from "embla-carousel-react";
import { ChevronLeft, ChevronRight, Pause, Play, TrendingUp } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router";
import type { MovieSummary } from "../api";
import { cn } from "../cn";
import { rupees } from "../format";
import { motifOf, Poster, tintOf } from "../Poster";
import { Button } from "./button";
import { Skeleton } from "./skeleton";

const FRAME = "relative h-[30rem] overflow-hidden md:h-[34rem]";
// Positioned with !, because the button's hover effect sets its own position.
const ROUND = "absolute! top-1/2 hidden size-12 -translate-y-1/2 rounded-full bg-black/40 text-white hover:bg-black/60 md:inline-flex";
const stillness = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

export const FeaturedLoading = () => <Skeleton className={cn(FRAME, "rounded-none")} />;

export function Featured({ movies }: { movies: MovieSummary[] }) {
  const [plugins] = useState(() => [
    Autoplay({ delay: 6000, playOnInit: !stillness(), stopOnInteraction: false, stopOnMouseEnter: true, stopOnFocusIn: true }),
  ]);
  const [ref, carousel] = useEmblaCarousel({ loop: true, duration: stillness() ? 0 : 25 }, plugins);
  const [current, setCurrent] = useState(0);
  const [paused, setPaused] = useState(stillness);
  const several = movies.length > 1;

  useEffect(() => {
    if (!carousel) return;
    const update = () => setCurrent(carousel.selectedScrollSnap());
    carousel.on("select", update).on("reInit", update);
    return () => {
      carousel.off("select", update).off("reInit", update);
    };
  }, [carousel]);

  // The autoplay add-on restarts after hovering, so a real pause has to hold it back.
  useEffect(() => {
    const autoplay = carousel?.plugins().autoplay;
    if (!carousel || !autoplay) return;
    const hold = () => autoplay.stop();
    if (paused) {
      hold();
      carousel.on("autoplay:play", hold);
    } else {
      autoplay.play();
    }
    return () => {
      carousel.off("autoplay:play", hold);
    };
  }, [carousel, paused]);

  return (
    <section aria-roledescription="carousel" aria-label="Featured movies" className={cn("dark bg-background text-foreground", FRAME)}>
      <div ref={ref} className="h-full overflow-hidden">
        <div className="flex h-full">
          {movies.map((movie, index) => (
            <div
              key={movie.movie_id}
              role="group"
              aria-roledescription="slide"
              aria-label={`${index + 1} of ${movies.length}`}
              inert={index !== current}
              className="relative h-full min-w-0 flex-[0_0_100%]"
            >
              <Backdrop movie={movie} />
              <div className="absolute inset-0 container mx-auto flex items-end gap-12 px-4 pb-16 md:items-center md:px-20 md:pb-8">
                <div className="min-w-0 flex-1">
                  <p className="mb-3 flex items-center gap-2 text-sm font-medium text-link">
                    <TrendingUp className="size-5" aria-hidden="true" /> Featured movie
                  </p>
                  <h2 className="mb-4 text-4xl font-bold tracking-tight text-balance md:text-5xl lg:text-6xl">{movie.title}</h2>
                  <p className="mb-4 flex flex-wrap items-center gap-2 text-sm">
                    {[movie.duration_minutes && `${movie.duration_minutes} min`, movie.genre, movie.language].filter(Boolean).map((fact) => (
                      <span key={fact} className="rounded-md bg-white/15 px-2.5 py-1 font-medium">{fact}</span>
                    ))}
                  </p>
                  {movie.description && <p className="mb-6 line-clamp-2 max-w-xl text-lg text-foreground/90">{movie.description}</p>}
                  <p className="flex flex-wrap items-center gap-4">
                    <Button size="lg" className="min-h-12 text-base" asChild>
                      <Link to={`/movies/${movie.movie_id}`} aria-label={`Book tickets for ${movie.title}`}>
                        Book tickets <ChevronRight />
                      </Link>
                    </Button>
                    <span className="text-foreground/90">From {rupees(movie.from_price)}</span>
                  </p>
                </div>
                <div className="hidden w-60 shrink-0 overflow-hidden rounded-lg border border-white/20 shadow-2xl shadow-black md:block lg:w-72">
                  <Poster movie={movie} />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
      {several && (
        <>
          <Button size="icon" className={cn(ROUND, "left-4")} variant="ghost" aria-label="Previous movie" onClick={() => carousel?.scrollPrev()}>
            <ChevronLeft className="size-6!" />
          </Button>
          <Button size="icon" className={cn(ROUND, "right-4")} variant="ghost" aria-label="Next movie" onClick={() => carousel?.scrollNext()}>
            <ChevronRight className="size-6!" />
          </Button>
          <div className="absolute inset-x-0 bottom-2 flex items-center justify-center">
            <Button size="icon" className="size-10" variant="ghost" aria-label={paused ? "Play slides" : "Pause slides"} onClick={() => setPaused(!paused)}>
              {paused ? <Play /> : <Pause />}
            </Button>
            {movies.map((movie, index) => (
              <button
                key={movie.movie_id}
                aria-label={`Show ${movie.title}`}
                aria-current={index === current}
                onClick={() => carousel?.scrollTo(index)}
                className="group/dot grid h-10 w-8 place-items-center rounded-md focus-visible:ring-2 focus-visible:ring-link focus-visible:outline-none"
              >
                <span className="h-1.5 w-5 rounded-full bg-white/40 transition-colors group-aria-[current=true]/dot:bg-white" />
              </button>
            ))}
          </div>
          <p className="sr-only" aria-live={paused ? "polite" : "off"}>
            {current + 1} of {movies.length}: {movies[current]?.title}
          </p>
        </>
      )}
    </section>
  );
}

function Backdrop({ movie }: { movie: MovieSummary }) {
  const [broken, setBroken] = useState(false);
  const Motif = motifOf(movie);
  // A poster is too narrow to fill a banner sharply, so it is only used blurred.
  const picture = movie.banner_url ?? movie.poster_url;
  return (
    <div className="absolute inset-0 overflow-hidden">
      {picture && !broken ? (
        <img
          src={picture}
          alt=""
          onError={() => setBroken(true)}
          className={cn("size-full object-cover", !movie.banner_url && "scale-110 blur-xl")}
        />
      ) : (
        <div className={cn("size-full bg-linear-to-br", tintOf(movie))}>
          <Motif className="absolute top-1/2 left-1/2 h-auto w-[34rem] -translate-1/2 text-white/8" strokeWidth={0.75} />
        </div>
      )}
      <div className="absolute inset-0 bg-black/35" />
      <div className="absolute inset-0 bg-linear-to-t from-black/70 via-transparent to-transparent md:bg-linear-to-r md:from-black/60" />
    </div>
  );
}
