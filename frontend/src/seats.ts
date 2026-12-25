import type { SeatDetail, SeatType } from "./api";

export const SEATS_PER_ROW = 10;
export const MAX_SEATS = 10;

export type SeatRow = { name: string; seats: string[] };

/** Rows of ten from the front: A1-A10 ... Z1-Z10, AA1 ... The server checks seats
 *  with the same layout (backend/cinebook/seats.py). */
export function seatRows(capacity: number): SeatRow[] {
  return Array.from({ length: Math.ceil(capacity / SEATS_PER_ROW) }, (_, index) => {
    const name = rowName(index);
    const count = Math.min(SEATS_PER_ROW, capacity - index * SEATS_PER_ROW);
    return { name, seats: Array.from({ length: count }, (_, seat) => `${name}${seat + 1}`) };
  });
}

function rowName(index: number): string {
  let name = "";
  for (let row = index + 1; row > 0; row = Math.floor((row - 1) / 26)) {
    name = String.fromCharCode(65 + ((row - 1) % 26)) + name;
  }
  return name;
}

/** The seat types in order, with their names and colours. White text is readable on each. */
export const SEAT_TYPES: Record<SeatType, { name: string; colour: string }> = {
  regular: { name: "Regular", colour: "bg-slate-600" },
  premium: { name: "Premium", colour: "bg-amber-700" },
  recliner: { name: "Recliner", colour: "bg-purple-600" },
};
export const TYPE_ORDER = Object.keys(SEAT_TYPES) as SeatType[];

export type Group = { category: SeatType; price: string; seats: string[]; total: number };

/** Seats bought together, by type and price, for a bill. */
export function groupSeats(details: SeatDetail[]): Group[] {
  const groups = Map.groupBy(details, (detail) => `${TYPE_ORDER.indexOf(detail.category)} ${detail.price}`);
  return [...groups]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([, members]) => ({
      category: members[0]!.category,
      price: members[0]!.price,
      seats: members.map((member) => member.seat),
      total: members.reduce((sum, member) => sum + Number(member.price), 0),
    }));
}

/** "40 regular, 20 premium" for a screen. */
export function countTypes(capacity: number, rows: SeatType[]): string {
  const counts = new Map<SeatType, number>();
  seatRows(capacity).forEach((row, index) => {
    const type = rows[index] ?? "regular";
    counts.set(type, (counts.get(type) ?? 0) + row.seats.length);
  });
  return TYPE_ORDER.filter((type) => counts.has(type))
    .map((type) => `${counts.get(type)} ${type}`)
    .join(", ");
}
