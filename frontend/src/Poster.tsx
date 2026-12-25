import { useState } from "react";
import { posterLines } from "./posterLines";

// Painted-poster colours: background, rays, lettering.
const PAINTS = [
  ["#c70f62", "#ad0a53", "#ffd166"],
  ["#ffb526", "#ffc654", "#3b0f2f"],
  ["#0a6b70", "#0c7a80", "#ffe3a8"],
  ["#3b0f2f", "#521a43", "#ff8fc0"],
  ["#e8501f", "#f0632f", "#fff1cc"],
] as const;

function pick(title: string) {
  let sum = 0;
  for (const letter of title) sum = (sum * 31 + letter.charCodeAt(0)) >>> 0;
  return PAINTS[sum % PAINTS.length]!;
}

const WIDTH = 200;
const HEIGHT = 300;
const INNER = WIDTH - 24;

/** The movie's own poster, or a painted one made from its title. */
export function Poster({ title, url }: { title: string; url: string | null }) {
  const [broken, setBroken] = useState(false);
  if (url && !broken) {
    return <img className="poster" src={url} alt="" loading="lazy" onError={() => setBroken(true)} />;
  }
  const [background, ray, lettering] = pick(title);
  // Capitals, because they have no tails to run into the line below.
  const lines = posterLines(title.toUpperCase());
  const lineHeight = Math.min(78, 210 / lines.length);
  const capHeight = lineHeight * 0.86;
  const fontSize = capHeight / 0.7;
  const top = 26;

  return (
    <svg className="poster" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} aria-hidden="true">
      <rect width={WIDTH} height={HEIGHT} fill={background} />
      {Array.from({ length: 9 }, (_, index) => {
        const from = Math.PI * (index / 9);
        const to = from + Math.PI / 18;
        const point = (angle: number) => `${100 - Math.cos(angle) * 400},${HEIGHT - Math.sin(angle) * 400}`;
        return <polygon key={index} points={`100,${HEIGHT} ${point(from)} ${point(to)}`} fill={ray} />;
      })}
      <circle cx="100" cy={HEIGHT} r="34" fill={lettering} />
      {lines.map((line, index) => {
        // Choose the letter width that already nearly fills the line, then stretch the rest.
        const natural = line.length * fontSize * 0.68;
        const stretch = Math.max(50, Math.min(150, (100 * INNER) / natural));
        return (
          <text
            key={index}
            x="12"
            y={top + index * lineHeight + capHeight}
            fill={lettering}
            textLength={INNER}
            lengthAdjust="spacingAndGlyphs"
            fontSize={fontSize}
            style={{ fontStretch: `${stretch}%` }}
          >
            {line}
          </text>
        );
      })}
    </svg>
  );
}
