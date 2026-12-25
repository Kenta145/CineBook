/** Splits a title into poster lines, keeping words like "of" with the next word. */
export function posterLines(title: string): string[] {
  const lines: string[] = [];
  let carried = "";
  for (const word of title.trim().split(/\s+/)) {
    const line = carried ? `${carried} ${word}` : word;
    carried = "";
    if (word.length <= 3) carried = line;
    else lines.push(line);
  }
  if (carried) lines.push(carried);
  return lines;
}
