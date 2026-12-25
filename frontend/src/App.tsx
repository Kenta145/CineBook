import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CalendarDays,
  ChartColumn,
  Clapperboard,
  Film,
  LogIn,
  LogOut,
  type LucideIcon,
  ScanLine,
  Store,
  Ticket,
  User,
} from "lucide-react";
import { lazy, Suspense, useEffect } from "react";
import { Link, Navigate, NavLink, Outlet, Route, Routes, useLocation, useNavigate } from "react-router";
import { post, queries } from "./api";
import { CityButton } from "./city";
import { cn } from "./cn";
import { Button } from "./components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "./components/dropdown-menu";
import { Footer } from "./components/footer";
import { SearchBox } from "./components/search-box";
import { AccountPage } from "./pages/AccountPage";
import { CheckoutPage } from "./pages/CheckoutPage";
import { MoviePage } from "./pages/MoviePage";
import { MoviesPage } from "./pages/MoviesPage";
import { PaymentPage } from "./pages/PaymentPage";
import { SeatsPage } from "./pages/SeatsPage";
import { TicketPage } from "./pages/TicketPage";
import { TicketsPage } from "./pages/TicketsPage";
import { ThemeToggle } from "./theme";
import { Loaded, PageTitle, useAnnounce } from "./ui";

// Customers never need these, so they are only loaded for agencies.
const CheckInPage = lazy(() => import("./pages/manage/CheckInPage").then((m) => ({ default: m.CheckInPage })));
const ManageMoviesPage = lazy(() => import("./pages/manage/ManageMoviesPage").then((m) => ({ default: m.ManageMoviesPage })));
const ManageShowsPage = lazy(() => import("./pages/manage/ManageShowsPage").then((m) => ({ default: m.ManageShowsPage })));
const ManageTheatersPage = lazy(() =>
  import("./pages/manage/ManageTheatersPage").then((m) => ({ default: m.ManageTheatersPage })),
);
const SalesPage = lazy(() => import("./pages/manage/SalesPage").then((m) => ({ default: m.SalesPage })));

export function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<MoviesPage />} />
        <Route path="movies/:movieId" element={<MoviePage />} />
        <Route path="shows/:showId" element={<SeatsPage />} />
        <Route path="login" element={<AccountPage key="login" mode="login" />} />
        <Route path="register" element={<AccountPage key="register" mode="register" />} />
        <Route element={<Require kind="user" />}>
          <Route path="shows/:showId/checkout" element={<CheckoutPage />} />
          <Route path="pay/:reference" element={<PaymentPage />} />
          <Route path="tickets" element={<TicketsPage />} />
          <Route path="tickets/:reference" element={<TicketPage />} />
        </Route>
        <Route path="manage" element={<Require kind="agency" />}>
          <Route index element={<Navigate to="shows" replace />} />
          <Route path="shows" element={<ManageShowsPage />} />
          <Route path="theaters" element={<ManageTheatersPage />} />
          <Route path="movies" element={<ManageMoviesPage />} />
          <Route path="sales" element={<SalesPage />} />
          <Route path="check-in" element={<CheckInPage />} />
        </Route>
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}

function Require({ kind }: { kind: "user" | "agency" }) {
  const session = useQuery(queries.session());
  const { pathname, search } = useLocation();
  return (
    <Loaded query={session}>
      {(data) =>
        data[kind] ? (
          <Outlet />
        ) : (
          <Navigate
            replace
            to={`/login?${kind === "agency" ? "as=agency&" : ""}next=${encodeURIComponent(pathname + search)}`}
          />
        )
      }
    </Loaded>
  );
}

function NotFound() {
  return (
    <div className="stack">
      <PageTitle title="Page not found">There is nothing at this address</PageTitle>
      <Link className="button" to="/">
        See movies
      </Link>
    </div>
  );
}

const TOP_LINK =
  "hidden items-center gap-2 rounded-md px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-link focus-visible:outline-none md:flex aria-[current=page]:bg-muted aria-[current=page]:text-foreground";
const BOTTOM_LINK =
  "flex flex-1 flex-col items-center justify-center gap-0.5 text-xs font-medium text-muted-foreground focus-visible:ring-2 focus-visible:ring-link focus-visible:outline-none focus-visible:ring-inset aria-[current=page]:text-link";

type Destination = { to: string; icon: LucideIcon; label: string; end?: boolean };
const AGENCY: Destination[] = [
  { to: "/manage/shows", icon: CalendarDays, label: "Shows" },
  { to: "/manage/theaters", icon: Store, label: "Theaters" },
  { to: "/manage/movies", icon: Film, label: "Movies" },
  { to: "/manage/sales", icon: ChartColumn, label: "Sales" },
  { to: "/manage/check-in", icon: ScanLine, label: "Check in" },
];
const CUSTOMER: Destination[] = [
  { to: "/", icon: Clapperboard, label: "Movies", end: true },
  { to: "/tickets", icon: Ticket, label: "My tickets" },
];

function Layout() {
  const { pathname } = useLocation();
  const { data: session } = useQuery(queries.session());
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  const isAgency = Boolean(session?.agency);
  const person = session?.agency ?? session?.user;
  const signedOut = session && !person;
  // Choosing seats and paying has its own bar at the bottom, and no distractions.
  const inCheckout = /^\/(shows|pay)\//.test(pathname);
  const destinations = isAgency ? AGENCY : CUSTOMER;

  return (
    <>
      <a
        href="#main"
        className="sr-only z-60 rounded-md bg-primary px-4 py-2 text-primary-foreground focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        Skip to content
      </a>
      <header className="sticky top-0 z-50 border-b bg-background/95 backdrop-blur">
        <div className="container mx-auto flex h-16 items-center gap-2 px-4 md:gap-4">
          <Link
            to={isAgency ? "/manage/shows" : "/"}
            className="flex items-center gap-2 rounded-md text-xl font-bold focus-visible:ring-2 focus-visible:ring-link focus-visible:outline-none"
          >
            <Film className="size-8 text-link" aria-hidden="true" />
            CineBook
          </Link>
          {isAgency ? (
            <nav aria-label="Main" className="hidden flex-1 md:flex">
              {AGENCY.map(({ to, label }) => (
                <NavLink key={to} to={to} className={TOP_LINK}>
                  {label}
                </NavLink>
              ))}
            </nav>
          ) : (
            <>
              <CityButton className="ml-auto px-2 md:ml-0 md:px-4" />
              <SearchBox className="mx-auto hidden max-w-xl md:block" />
              <nav aria-label="Main" className="contents">
                <NavLink to="/" end className={cn(TOP_LINK, "md:hidden lg:flex")}>
                  <Clapperboard className="size-4" aria-hidden="true" /> Movies
                </NavLink>
                <NavLink to="/tickets" className={TOP_LINK}>
                  <Ticket className="size-4" aria-hidden="true" />
                  <span className="whitespace-nowrap">My tickets</span>
                </NavLink>
              </nav>
            </>
          )}
          <div className={cn("flex items-center gap-1 md:gap-2", isAgency && "ml-auto")}>
            <ThemeToggle />
            {person && <AccountMenu name={person.name} />}
            {signedOut && (
              <>
                <Button variant="ghost" className="hidden md:inline-flex" asChild>
                  <Link to="/login">Log in</Link>
                </Button>
                <Button className="hidden md:inline-flex" asChild>
                  <Link to="/register">Sign up</Link>
                </Button>
              </>
            )}
          </div>
        </div>
      </header>
      {/* The home page draws its banner from edge to edge. */}
      <main id="main" className={cn("min-h-[70vh]", pathname !== "/" && "page")} tabIndex={-1}>
        <Suspense fallback={<p className="loading" role="status">Loading</p>}>
          <Outlet />
        </Suspense>
      </main>
      {isAgency || inCheckout ? <div className="h-(--tabs-height)" /> : <Footer />}
      <nav
        aria-label="Tabs"
        className="fixed inset-x-0 bottom-0 z-40 flex h-(--tabs-height) border-t bg-background pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        {[...destinations, ...(signedOut ? [{ to: "/login", icon: LogIn, label: "Log in" }] : [])].map(
          ({ to, icon: Icon, label, end }: Destination) => (
            <NavLink key={to} to={to} end={end} className={BOTTOM_LINK}>
              <Icon className="size-5" aria-hidden="true" />
              {label}
            </NavLink>
          ),
        )}
      </nav>
    </>
  );
}

function AccountMenu({ name }: { name: string }) {
  const client = useQueryClient();
  const navigate = useNavigate();
  const announce = useAnnounce();
  const logOut = async () => {
    try {
      await post("/logout");
    } catch (problem) {
      announce(`Could not log out. ${(problem as Error).message}`);
      return;
    }
    navigate("/");
    client.clear();
    client.setQueryData(queries.session().queryKey, { user: null, agency: null });
  };
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" aria-label="Account">
          <User className="size-5!" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        <DropdownMenuLabel className="px-2 py-1.5 text-sm font-medium break-words">{name}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={logOut}>
          <LogOut aria-hidden="true" /> Log out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
