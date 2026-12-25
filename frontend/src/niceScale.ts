/** The top of a chart axis: the smallest round number that fits the largest value. */
export function niceTop(largest: number): number {
  if (largest <= 0) return 100;
  const power = 10 ** Math.floor(Math.log10(largest));
  return [1, 2, 4, 5, 10].map((step) => step * power).find((top) => top >= largest)!;
}
