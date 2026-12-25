import Autoplay from "embla-carousel-autoplay";
import useEmblaCarousel from "embla-carousel-react";
import { ChevronLeft, ChevronRight, Clock, Pause, Play, TrendingUp } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router";
import type { MovieSummary } from "../api";
import { cn } from "../cn";
import { Poster, tintOf } from "../Poster";
import { Button } from "./button";
import { Skeleton } from "./skeleton";

const FRAME = "relative h-[60vh] max-h-[40rem] min-h-[26rem] overflow-hidden md:h-[70vh]";
const ROUND = "rounded-full bg-black/40 text-white hover:bg-black/60";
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
    <section aria-roledescription="carousel" aria-label="Featured movies" className={FRAME}>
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
              <div className="absolute inset-0 bg-linear-to-t from-background via-background/70 to-transparent" />
              <div className="absolute inset-0 bg-linear-to-r from-background/90 via-background/30 to-transparent" />
              <div className="absolute inset-0 container mx-auto flex items-end justify-between gap-12 px-4 pb-16">
                <div className="max-w-xl">
                  <p className="mb-3 flex items-center gap-2 text-sm font-medium text-link">
                    <TrendingUp className="size-5" aria-hidden="true" /> Featured movie
                  </p>
                  <h2 className="mb-4 text-4xl font-bold tracking-tight md:text-5xl lg:text-6xl">{movie.title}</h2>
                  <p className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-foreground/80">
                    {movie.duration_minutes && (
                      <span className="flex items-center gap-1">
                        <Clock className="size-4" aria-hidden="true" /> {movie.duration_minutes} min
                      </span>
                    )}
                    {movie.genre && <span>{movie.genre}</span>}
                    {movie.language && <span>{movie.language}</span>}
                  </p>
                  {movie.description && <p className="mb-6 line-clamp-2 text-foreground/90">{movie.description}</p>}
                  <Button size="lg" className="min-h-11" asChild>
                    <Link to={`/movies/${movie.movie_id}`} aria-label={`Book tickets for ${movie.title}`}>
                      Book tickets <ChevronRight />
                    </Link>
                  </Button>
                </div>
                <div className="hidden w-56 shrink-0 overflow-hidden rounded-lg border border-white/15 lg:block xl:w-64">
                  <Poster title={movie.title} url={movie.poster_url} />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
      {several && (
        <div className="absolute inset-x-0 bottom-3 container mx-auto flex items-center gap-1 px-4">
          <Button size="icon" className={ROUND} variant="ghost" aria-label={paused ? "Play slides" : "Pause slides"} onClick={() => setPaused(!paused)}>
            {paused ? <Play /> : <Pause />}
          </Button>
          <Button size="icon" className={ROUND} variant="ghost" aria-label="Previous movie" onClick={() => carousel?.scrollPrev()}>
            <ChevronLeft />
          </Button>
          <Button size="icon" className={ROUND} variant="ghost" aria-label="Next movie" onClick={() => carousel?.scrollNext()}>
            <ChevronRight />
          </Button>
          <span className="ml-2 text-sm text-foreground/80" aria-live={paused ? "polite" : "off"}>
            {current + 1} of {movies.length}
          </span>
        </div>
      )}
    </section>
  );
}

function Backdrop({ movie }: { movie: MovieSummary }) {
  const [broken, setBroken] = useState(false);
  const picture = movie.banner_url ?? movie.poster_url;
  return picture && !broken ? (
    <img src={picture} alt="" onError={() => setBroken(true)} className="absolute inset-0 size-full object-cover" />
  ) : (
    <div className={cn("absolute inset-0 bg-linear-to-bl", tintOf(movie.title))} />
  );
}
