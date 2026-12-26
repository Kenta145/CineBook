// Show times arrive as the theater's local time without a zone, like
// "2027-01-31T18:00:00", and are shown exactly as they are, wherever the visitor is.

const date = (iso: string) => new Date(iso.length === 10 ? `${iso}T12:00:00` : iso);
const format = (iso: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-IN", options).format(date(iso));

export const time = (iso: string) =>
  format(iso, { hour: "numeric", minute: "2-digit", hour12: true }).replace(/\s/g, "\u00a0"); // never wraps before "pm"

export const longDate = (iso: string) => format(iso, { weekday: "long", day: "numeric", month: "long" });

export const fullDate = (iso: string) => format(iso, { day: "numeric", month: "long", year: "numeric" });

export const dayMonth = (iso: string) => format(iso, { day: "numeric", month: "short" });

export const dateAndTime = (iso: string) =>
  `${format(iso, { weekday: "short", day: "numeric", month: "short", year: "numeric" }).replaceAll(",", "")}, ${time(iso)}`;

/** The current time at the theaters, comparable with show times as text. */
export function nowInIndia(now = new Date()): string {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Kolkata",
    dateStyle: "short",
    timeStyle: "medium",
  })
    .format(now)
    .replace(" ", "T");
}

export function addDays(day: string, count: number): string {
  const moved = new Date(`${day}T12:00:00Z`);
  moved.setUTCDate(moved.getUTCDate() + count);
  return moved.toISOString().slice(0, 10);
}

export function dayParts(iso: string, now = new Date()): { name: string; date: string } {
  const today = nowInIndia(now).slice(0, 10);
  const tomorrow = nowInIndia(new Date(now.getTime() + 86_400_000)).slice(0, 10);
  const day = iso.slice(0, 10);
  const name = day === today ? "Today" : day === tomorrow ? "Tomorrow" : format(day, { weekday: "short" });
  return { name, date: format(day, { day: "numeric", month: "short" }) };
}

export function rupees(amount: string | number): string {
  const value = Number(amount);
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: Number.isInteger(value) ? 0 : 2,
  }).format(value);
}

export const countdown = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

export const plural = (count: number, word: string, many = `${word}s`) => `${count} ${count === 1 ? word : many}`;

/** "3D, Tamil": how a show is shown. */
export const version = ({ format, language }: { format: string; language: string | null }) =>
  [format, language].filter(Boolean).join(", ");
