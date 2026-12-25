import { describe, expect, test } from "vitest";
import type { MovieSummary } from "./api";
import { allDays, allGenres, datesFor, filterMovies, themes } from "./filters";
import { countdown, dateAndTime, dayParts, nowInIndia, rupees, time } from "./format";
import { niceTop } from "./niceScale";
import { safeNext } from "./safeNext";
import { countTypes, groupSeats, seatRows } from "./seats";

const movie = (title: string, genre: string | null, show_dates: string[]) =>
  ({ title, genre, show_dates }) as MovieSummary;
const movies = [
  movie("Neon Monsoon", "Action, Drama", ["2030-01-02"]),
  movie("Paper Tigers", "Comedy", ["2030-01-01", "2030-01-02"]),
  movie("Untitled", null, ["2030-01-03"]),
];
const none = { search: "", genre: "", language: "", format: "", days: null };
const titles = (filters: object) => filterMovies(movies, { ...none, ...filters }).map((m) => m.title);

describe("filters", () => {
  test("search matches title and genre, in any order", () => {
    expect(titles({ search: "monsoon NEON" })).toEqual(["Neon Monsoon"]);
    expect(titles({ search: "comedy" })).toEqual(["Paper Tigers"]);
    expect(titles({ search: "nothing" })).toEqual([]);
  });
  test("genre and day narrow the list together", () => {
    expect(titles({ days: ["2030-01-02"] })).toEqual(["Neon Monsoon", "Paper Tigers"]);
    expect(titles({ days: ["2030-01-02"], genre: "Drama" })).toEqual(["Neon Monsoon"]);
    expect(titles({ days: ["2030-01-03", "2030-01-04"] })).toEqual(["Untitled"]);
  });
  test("day choices follow the calendar", () => {
    expect(datesFor("tomorrow", "2026-12-31")).toEqual(["2027-01-01"]);
    expect(datesFor("weekend", "2026-12-25")).toEqual(["2026-12-26", "2026-12-27"]); // a Friday
    expect(datesFor("weekend", "2026-12-26")).toEqual(["2026-12-26", "2026-12-27"]);
    expect(datesFor("weekend", "2026-12-27")).toEqual(["2026-12-27"]);
    expect(datesFor("2027-02-01")).toEqual(["2027-02-01"]);
    expect(datesFor("")).toBeNull();
  });
  test("only well-filled languages and genres get a row", () => {
    const list = ["Hindi", "Hindi", "Hindi", "Tamil"].map((language) => ({ ...movie("x", "Drama", []), language }));
    expect(themes(list)).toEqual([{ kind: "language", name: "Hindi" }]); // Drama would repeat everything
  });
  test("dubbed shows count, and formats can be filtered", () => {
    const dubbed = { ...movie("Dubbed", null, []), language: "English", languages: ["Hindi", "Tamil"], formats: ["2D", "3D"] };
    const found = (filters: object) => filterMovies([dubbed as MovieSummary], { ...none, ...filters }).length;
    expect([found({ language: "Tamil" }), found({ language: "English" })]).toEqual([1, 0]);
    expect([found({ format: "3D" }), found({ format: "IMAX" }), found({ search: "tamil 3d" })]).toEqual([1, 0, 1]);
  });
  test("choices come from the movies", () => {
    expect(allGenres(movies)).toEqual(["Action", "Comedy", "Drama"]);
    expect(allDays(movies)).toEqual(["2030-01-01", "2030-01-02", "2030-01-03"]);
  });
});

describe("format", () => {
  test("theater time is shown as sent", () => expect(time("2030-01-10T19:05:00")).toMatch(/^7:05\spm$/i));
  test("date and time", () => expect(dateAndTime("2026-12-26T19:00:00")).toMatch(/^Sat 26 Dec 2026, 7:00\spm$/i));
  test("today follows the theaters, not the visitor", () => {
    const lateEveningUtc = new Date("2030-01-10T20:00:00Z"); // already the 11th in India
    expect(nowInIndia(lateEveningUtc)).toBe("2030-01-11T01:30:00");
    expect(dayParts("2030-01-11", lateEveningUtc).name).toBe("Today");
    expect(dayParts("2030-01-12", lateEveningUtc).name).toBe("Tomorrow");
  });
  test("rupees use Indian grouping and hide empty paise", () => {
    expect(rupees("250.00")).toBe("₹250");
    expect(rupees("123456.50")).toBe("₹1,23,456.50");
  });
  test("countdown", () => expect(countdown(65)).toBe("1:05"));
});

test("seat rows match the server", () => {
  const rows = seatRows(265);
  expect(rows[0]).toEqual({ name: "A", seats: ["A1", "A2", "A3", "A4", "A5", "A6", "A7", "A8", "A9", "A10"] });
  expect(rows[25]?.name).toBe("Z");
  expect(rows[26]).toEqual({ name: "AA", seats: ["AA1", "AA2", "AA3", "AA4", "AA5"] });
});

test("chart axes end on round numbers", () => {
  expect([0, 250, 400, 401, 6100].map(niceTop)).toEqual([100, 400, 400, 500, 10000]);
});

test("login only returns to pages of this site", () => {
  expect(safeNext("/shows/4?seats=A1")).toBe("/shows/4?seats=A1");
  for (const bad of ["https://evil.example", "//evil.example", "/\\evil.example", null]) {
    expect(safeNext(bad)).toBe("/");
  }
});

describe("seat types", () => {
  test("a bill lists each type once, regular first", () => {
    const seat = (name: string, category: "regular" | "recliner", price: string) => ({ seat: name, category, price });
    const bill = groupSeats([seat("C1", "recliner", "500.00"), seat("A1", "regular", "200.00"), seat("A2", "regular", "200.00")]);
    expect(bill).toEqual([
      { category: "regular", price: "200.00", seats: ["A1", "A2"], total: 400 },
      { category: "recliner", price: "500.00", seats: ["C1"], total: 500 },
    ]);
  });
  test("a short last row counts its real seats", () => {
    expect(countTypes(25, ["regular", "premium", "recliner"])).toBe("10 regular, 10 premium, 5 recliner");
  });
});
