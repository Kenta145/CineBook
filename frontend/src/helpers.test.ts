import { describe, expect, test } from "vitest";
import type { MovieSummary } from "./api";
import { allDays, allGenres, filterMovies } from "./filters";
import { countdown, dateAndTime, dayParts, nowInIndia, rupees, time } from "./format";
import { niceTop } from "./niceScale";
import { posterLines } from "./posterLines";
import { safeNext } from "./safeNext";
import { seatRows } from "./seats";

const movie = (title: string, genre: string | null, show_dates: string[]) =>
  ({ title, genre, show_dates }) as MovieSummary;
const movies = [
  movie("Neon Monsoon", "Action, Drama", ["2030-01-02"]),
  movie("Paper Tigers", "Comedy", ["2030-01-01", "2030-01-02"]),
  movie("Untitled", null, ["2030-01-03"]),
];
const none = { search: "", genre: "", day: "" };
const titles = (filters: object) => filterMovies(movies, { ...none, ...filters }).map((m) => m.title);

describe("filters", () => {
  test("search matches title and genre, in any order", () => {
    expect(titles({ search: "monsoon NEON" })).toEqual(["Neon Monsoon"]);
    expect(titles({ search: "comedy" })).toEqual(["Paper Tigers"]);
    expect(titles({ search: "nothing" })).toEqual([]);
  });
  test("genre and day narrow the list together", () => {
    expect(titles({ day: "2030-01-02" })).toEqual(["Neon Monsoon", "Paper Tigers"]);
    expect(titles({ day: "2030-01-02", genre: "Drama" })).toEqual(["Neon Monsoon"]);
  });
  test("choices come from the movies", () => {
    expect(allGenres(movies)).toEqual(["Action", "Comedy", "Drama"]);
    expect(allDays(movies)).toEqual(["2030-01-01", "2030-01-02", "2030-01-03"]);
  });
});

describe("format", () => {
  test("theater time is shown as sent", () => expect(time("2030-01-10T19:05:00")).toMatch(/^7:05 pm$/i));
  test("date and time", () => expect(dateAndTime("2026-12-26T19:00:00")).toMatch(/^Sat 26 Dec 2026, 7:00 pm$/i));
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

test("poster titles keep short words with their neighbour", () => {
  expect(posterLines("The Last Raga")).toEqual(["The Last", "Raga"]);
  expect(posterLines("Ocean of Stars")).toEqual(["Ocean", "of Stars"]);
  expect(posterLines("Up")).toEqual(["Up"]);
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
