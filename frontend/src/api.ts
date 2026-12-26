import { queryOptions } from "@tanstack/react-query";

export type City = { city_id: number; name: string };
export type Person = { id: number; name: string };
export type AccountKind = "user" | "agency" | "admin";
export type Session = Record<AccountKind, Person | null>;

export type Movie = {
  movie_id: number;
  title: string;
  description: string | null;
  genre: string | null;
  duration_minutes: number | null;
  release_date: string | null;
  poster_url: string | null;
  banner_url: string | null;
  language: string | null;
};
export type MovieSummary = Movie & {
  show_dates: string[];
  from_price: string;
  languages: string[]; // of the shows on sale, which can be dubbed
  formats: Format[];
  rating: number | null;
  review_count: number;
};

type OwnReview = { review_id: number; rating: number; text: string | null; created_at: string };
export type Review = OwnReview & { name: string };
export type MovieReviews = Page<Review> & {
  average: number | null;
  spread: number[]; // how many gave one star, two stars, ...
  mine: OwnReview | null;
  can_review: boolean;
};
export type AdminReview = Review & { movie_id: number; movie_title: string };
export type Profile = { name: string; email: string };

export type Format = "2D" | "3D" | "IMAX" | "4DX";
export const FORMATS: Format[] = ["2D", "3D", "IMAX", "4DX"];
export type Version = { format: Format; language: string | null };

export type SeatType = "regular" | "premium" | "recliner";
export type Prices = Partial<Record<SeatType, string>>; // only the types the screen has
export type SeatDetail = { seat: string; category: SeatType; price: string };

export type Show = Version & {
  movie_id: number;
  screening_id: number;
  start_time: string;
  end_time: string;
  prices: Prices;
  rows: SeatType[]; // front to back
  screen_number: number;
  capacity: number;
  theater_id: number;
  theater_name: string;
  theater_address: string;
  city_name: string;
};
export type MovieDetails = Movie & { screenings: (Show & { seats_left: number; from_price: string })[] };
export type ShowDetails = Show & { movie_title: string; genre: string | null; poster_url: string | null };
export type SeatStatus = { booked: string[]; held: string[]; yours: string[]; seconds_left: number };

export type Booking = Version & {
  reference: string;
  total: string; // after the discount
  discount: string;
  checked_in_at: string | null;
  rescheduled_from: string | null; // the time it was bought for, if the show has moved
  movie_id: number;
  genre: string | null;
  screening_id: number;
  start_time: string;
  end_time: string;
  screen_number: number;
  movie_title: string;
  poster_url: string | null;
  theater_name: string;
  theater_address: string;
  seats: string[];
  seat_details: SeatDetail[];
  my_rating: number | null;
};

export type Payment = {
  reference: string;
  screening_id: number | null;
  status: "pending" | "paid" | "declined" | "refunded";
  amount: string; // after the discount
  discount: string;
  discount_code: string | null;
  movie_title: string;
  theater_name: string;
  start_time: string;
  seats: string[];
};
export type Refund = Payment & { reason: "customer" | "theater" | "seats"; refunded_at: string };

export type SalesDay = { date: string; revenue: string; tickets: number };
export type Sales = {
  revenue: string;
  tickets: number;
  bookings: number;
  days: SalesDay[];
  movies: { title: string; tickets: number; revenue: string }[];
  categories: { category: SeatType; tickets: number; revenue: string }[];
  upcoming: Omit<AgencyShow, "end_time" | "prices" | "format" | "language" | "formats" | "movie_id" | "genre" | "poster_url">[];
  upcoming_count: number;
  occupancy: number;
  recent: {
    movie_title: string;
    theater_name: string;
    start_time: string;
    created_at: string;
    tickets: number;
    total: string;
  }[];
};

type Sold = { name: string; tickets: number; revenue: string };
export type AdminReport = Sales & { agencies: Sold[]; discounts: string; user_count: number; agency_count: number };

type Account = { id: number; name: string; email: string; blocked_at: string | null; bookings: number };
export type UserAccount = Account & { spent: string };
export type AgencyAccount = Account & { theaters: number; revenue: string };
export type Page<T> = { total: number; page_size: number; found: T[] };

export type Discount = {
  discount_id: number;
  code: string;
  percent: number | null; // either this
  amount: string | null; // or this
  starts_on: string | null;
  ends_on: string | null;
  max_uses: number | null;
  active: boolean;
  uses: number;
  given: string;
};
export type DiscountCheck = { code: string; discount: string; total: string };

export type TheaterListing = Theater & {
  movies: (Pick<Movie, "movie_id" | "title" | "genre" | "poster_url"> & { next_show: string })[];
};
export type Theater = { theater_id: number; name: string; address: string; city_name: string };
export type Screen = { screen_id: number; screen_number: number; capacity: number; rows: SeatType[]; formats: Format[] };
export type AgencyShow = Version & {
  formats: Format[]; // what its screen can show
  screening_id: number;
  movie_title: string;
  screen_number: number;
  theater_name: string;
  start_time: string;
  end_time: string;
  prices: Prices;
  capacity: number;
  sold: number;
  movie_id: number;
  genre: string | null;
  poster_url: string | null;
};

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

async function send<T>(method: string, path: string, body?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, "Could not reach CineBook. Check your connection and try again.");
  }
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new ApiError(response.status, result.error ?? "Something went wrong. Try again.");
  }
  return result as T;
}

export const get = <T>(path: string) => send<T>("GET", path);
export const post = <T = unknown>(path: string, body: unknown = {}) => send<T>("POST", path, body);
export const put = (path: string, body: unknown) => send<unknown>("PUT", path, body);
export const remove = (path: string) => send<unknown>("DELETE", path);

const query = <T>(path: string, ...key: (string | number)[]) =>
  queryOptions({ queryKey: key, queryFn: () => get<T>(path) });

const inCity = (cityId: string) => (cityId ? `?city_id=${encodeURIComponent(cityId)}` : "");

export const queries = {
  session: () => query<Session>("/session", "session"),
  cities: () => query<City[]>("/cities", "cities"),
  movies: (cityId: string) => query<MovieSummary[]>(`/movies${inCity(cityId)}`, "movies", "now", cityId),
  comingSoon: (cityId: string) => query<Movie[]>(`/movies/coming-soon${inCity(cityId)}`, "movies", "soon", cityId),
  theatersIn: (cityId: string) => query<TheaterListing[]>(`/theaters${inCity(cityId)}`, "movies", "theaters", cityId),
  movie: (id: string, cityId: string) =>
    query<MovieDetails>(`/movies/${encodeURIComponent(id)}${inCity(cityId)}`, "movie", id, cityId),
  show: (id: string) => query<ShowDetails>(`/screenings/${encodeURIComponent(id)}`, "show", id),
  seats: (id: string) => query<SeatStatus>(`/screenings/${encodeURIComponent(id)}/seats`, "seats", id),
  reviews: (movieId: number, page: number) =>
    query<MovieReviews>(`/movies/${movieId}/reviews?page=${page}`, "reviews", movieId, page),
  profile: (kind: "user" | "agency") => query<Profile>(`/${kind}/profile`, "profile", kind),
  adminReviews: (page: number) => query<Page<AdminReview>>(`/admin/reviews?page=${page}`, "admin", "reviews", page),
  bookings: () => query<Booking[]>("/user/bookings", "bookings"),
  booking: (reference: string) =>
    query<Booking>(`/bookings/${encodeURIComponent(reference)}`, "bookings", reference),
  payment: (reference: string) =>
    query<Payment>(`/payments/${encodeURIComponent(reference)}`, "payment", reference),
  refunds: () => query<Refund[]>("/user/refunds", "refunds"),
  sales: (days: number) => query<Sales>(`/agency/sales?days=${days}`, "agency", "sales", days),
  theaters: () => query<Theater[]>("/agency/theaters", "agency", "theaters"),
  screens: (theaterId: string | number) =>
    query<Screen[]>(`/agency/theaters/${theaterId}/screens`, "agency", "screens", String(theaterId)),
  agencyMovies: () => query<Movie[]>("/agency/movies", "agency", "movies"),
  adminReport: (days: number) => query<AdminReport>(`/admin/report?days=${days}`, "admin", "report", days),
  adminUsers: (search: string, page: number) =>
    query<Page<UserAccount>>(`/admin/users?q=${encodeURIComponent(search)}&page=${page}`, "admin", "users", search, page),
  adminAgencies: (search: string, page: number) =>
    query<Page<AgencyAccount>>(`/admin/agencies?q=${encodeURIComponent(search)}&page=${page}`, "admin", "agencies", search, page),
  discounts: () => query<Discount[]>("/admin/discounts", "admin", "discounts"),
  agencyShows: () => query<AgencyShow[]>("/agency/screenings", "agency", "shows"),
};
