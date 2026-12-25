import { Film } from "lucide-react";
import { useState } from "react";
import { cn } from "./cn";

// For movies without a picture: deep versions of the design's chart colours.
const TINTS = [
  "from-[hsl(217_70%_38%)] to-[hsl(217_60%_12%)]",
  "from-[hsl(173_58%_26%)] to-[hsl(173_50%_9%)]",
  "from-[hsl(340_60%_38%)] to-[hsl(340_50%_12%)]",
  "from-[hsl(27_70%_34%)] to-[hsl(27_55%_11%)]",
  "from-[hsl(262_50%_42%)] to-[hsl(262_45%_13%)]",
];

export function tintOf(title: string) {
  let sum = 0;
  for (const letter of title) sum = (sum * 31 + letter.charCodeAt(0)) >>> 0;
  return TINTS[sum % TINTS.length]!;
}

/** The movie's poster, or a plain one with its title. Decorative: the title is always beside it. */
export function Poster({ title, url, className }: { title: string; url: string | null; className?: string }) {
  const [broken, setBroken] = useState(false);
  const shape = cn("block aspect-[2/3] w-full object-cover", className);
  if (url && !broken) {
    return <img className={shape} src={url} alt="" loading="lazy" onError={() => setBroken(true)} />;
  }
  return (
    <div
      aria-hidden="true"
      className={cn(
        shape,
        "@container relative flex flex-col justify-end overflow-hidden bg-linear-to-br text-white",
        tintOf(title),
      )}
    >
      <Film className="absolute -top-[8%] -right-[14%] h-auto w-3/4 text-white/10" strokeWidth={1} />
      <span className="relative p-[8cqw] text-[13cqw] leading-[1.1] font-bold tracking-tight text-balance">{title}</span>
    </div>
  );
}
