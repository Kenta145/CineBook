import { useState } from "react";
import type { Movie } from "../api";
import { cn } from "../cn";
import { motifOf, tintOf } from "../Poster";

type Subject = Pick<Movie, "movie_id" | "genre" | "poster_url" | "banner_url">;

/** The wide picture behind a movie's title. Text on it is always light. */
export function Backdrop({ movie }: { movie: Subject }) {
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
