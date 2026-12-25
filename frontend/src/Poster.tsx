import {
  Compass,
  Drama,
  Film,
  Ghost,
  Heart,
  Laugh,
  type LucideIcon,
  Music,
  Rocket,
  Search,
  Swords,
  Trophy,
  Zap,
} from "lucide-react";
import { useState } from "react";
import { cn } from "./cn";
import { genresOf } from "./filters";

type Subject = { movie_id: number; title: string; genre?: string | null; poster_url: string | null };

// For movies without a picture. Neighbouring movies get clearly different colours.
const TINTS = [
  "from-[hsl(217_75%_42%)] to-[hsl(222_65%_13%)]",
  "from-[hsl(340_65%_42%)] to-[hsl(335_55%_13%)]",
  "from-[hsl(173_60%_28%)] to-[hsl(180_55%_9%)]",
  "from-[hsl(27_75%_38%)] to-[hsl(18_60%_12%)]",
  "from-[hsl(262_52%_48%)] to-[hsl(258_48%_15%)]",
  "from-[hsl(0_62%_40%)] to-[hsl(355_55%_12%)]",
  "from-[hsl(199_75%_33%)] to-[hsl(205_65%_11%)]",
  "from-[hsl(142_50%_28%)] to-[hsl(150_50%_9%)]",
];
const MOTIFS: Record<string, LucideIcon> = {
  action: Swords,
  adventure: Compass,
  comedy: Laugh,
  drama: Drama,
  horror: Ghost,
  music: Music,
  mystery: Search,
  romance: Heart,
  "sci-fi": Rocket,
  sports: Trophy,
  thriller: Zap,
};

export const tintOf = (movie: { movie_id: number }) => TINTS[movie.movie_id % TINTS.length]!;

export const genreIcon = (genre: string): LucideIcon => MOTIFS[genre.toLowerCase()] ?? Film;

export const motifOf = (movie: { genre?: string | null }) => genreIcon(genresOf({ genre: movie.genre ?? null })[0] ?? "");

/** The movie's poster, or a plain one with its title. Decorative: the title is always beside it. */
export function Poster({ movie, className }: { movie: Subject; className?: string }) {
  const [broken, setBroken] = useState(false);
  const shape = cn("block aspect-[2/3] w-full object-cover", className);
  if (movie.poster_url && !broken) {
    return <img className={shape} src={movie.poster_url} alt="" loading="lazy" onError={() => setBroken(true)} />;
  }
  const Motif = motifOf(movie);
  return (
    <div
      aria-hidden="true"
      className={cn(
        shape,
        "@container relative flex flex-col justify-end overflow-hidden bg-linear-to-b text-white",
        tintOf(movie),
      )}
    >
      <Motif className="absolute top-[12%] left-1/2 h-auto w-1/2 -translate-x-1/2 text-white/20" strokeWidth={1} />
      <span className="relative p-[8cqw] text-[13cqw] leading-[1.1] font-bold tracking-tight text-balance">
        {movie.title}
      </span>
    </div>
  );
}
