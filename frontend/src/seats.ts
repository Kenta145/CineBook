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
